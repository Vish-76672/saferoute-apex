import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Readable} from 'node:stream'
import {readFileSync} from 'node:fs'
import {existsSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
Object.assign(process.env,{DB_PATH:':memory:',APEX_TEST:'1',NODE_ENV:'test',RENDER:'',DEMO_ROLES:'on',FRONTEND_ORIGIN:'https://demo.example'})
const {handler,startServer}=await import('./server.mjs')
import {createServer} from 'node:net'
async function request(path,body,token='',status=200,origin='https://demo.example'){
 const req=Readable.from(body?[JSON.stringify(body)]:[])
 Object.assign(req,{url:'/api/'+path,method:body?'POST':'GET',headers:{authorization:'Bearer '+token,origin,'content-type':'application/json'},socket:{remoteAddress:'127.0.0.1'}})
 let out,code
 await handler(req,{setHeader(){},writeHead(n){code=n},end(raw){out=JSON.parse(raw)}})
 assert.equal(code,status,path+' '+JSON.stringify(out?.error))
 return out
}
test('Health, sample dataset and origin restriction',async()=>{
 assert.equal((await request('health')).ok,true)
 const data=await request('state')
 assert.deepEqual([data.alerts.length,data.zones.length,data.closures.length],[12,16,2])
 assert.equal(data.alerts.filter(a=>a.open).length,9)
 assert.equal(new Set(data.alerts.map(a=>a.id)).size,12)
 for(const level of ['High','Moderate','Advisory'])assert.equal(data.alerts.filter(a=>a.level===level&&a.open).length,3)
 await request('state',null,'',403,'https://unlisted.example')
})
test('Busy local port falls back and accepts the new browser origin',async t=>{
 const busy=createServer()
 await new Promise((resolve,reject)=>busy.once('error',reject).listen(0,'127.0.0.1',resolve))
 t.after(()=>busy.close())
 const initial=busy.address().port
 const {url,server}=await startServer(initial,async()=>false)
 t.after(()=>server.close())
 assert.notEqual(server.address().port,initial)
 assert.equal(url,'http://127.0.0.1:'+server.address().port)
 assert.ok((await request('health',null,'',200,url)).ok)
 await request('health',null,'',403,'http://127.0.0.1:'+initial)
})
test('Launching twice reuses an identified local server',async t=>{
 const running=await startServer(0)
 t.after(()=>running.server.close())
 const previous=globalThis.fetch
 t.after(()=>{globalThis.fetch=previous})
 const health=await request('health')
 assert.ok(health.apexInstance)
 globalThis.fetch=async url=>Response.json(url===running.url+'/api/health'?health:{})
 const second=await startServer(running.server.address().port)
 if(second.server)t.after(()=>second.server.close())
 assert.equal(second.url,running.url)
 assert.equal(second.server,null)
})
test('New accounts are residents. Sign-out expires their session.',async()=>{
 const data={email:'tester@example.com',password:'new-test-only',role:'admin'}
 const {token}=await request('register',data)
 assert.equal((await request('state',null,token)).user.role,'resident')
 await request('manage',{},token,403)
 await request('register',data,'',409)
 await request('logout',{},token)
 assert.equal((await request('state',null,token)).user,null)
 await request('login',{...data,password:'wrong-test'},'',401)
 assert.ok((await request('login',data)).token)
})
test('SOS workflow and privacy for visitors',async()=>{
 const {token:staff}=await request('demo',{role:'responder'})
 const {token:admin}=await request('demo',{role:'admin'})
 const {token:resident}=await request('demo',{role:'resident'})
 const {id}=await request('sos',{name:'Fire',location:'Drill hall',detail:'practice',lat:12,lon:77},resident)
 assert.equal((await request('state')).incidents.length,0)
 assert.equal((await request('state',null,resident)).incidents[0].id,id)
 await request('incident',{id},resident,403)
 await request('incident',{id,assigned:'responder@apex.local',status:'Assigned',notes:''},admin)
 await request('incident',{id,status:'Resolved',notes:'Practice finished'},staff)
 const tracked=await request('track',{id})
 assert.equal(tracked.status,'Resolved')
 assert.equal(tracked.location,undefined)
 await request('available',{available:false},staff)
 assert.equal((await request('state',null,staff)).user.available,0)
 await request('sos',{name:'x',location:'x',detail:'',lat:91,lon:0},'',400)
})
test('Only admins can publish or retire a drill notice',async()=>{
 const {token:staff}=await request('demo',{role:'responder'})
 const {token}=await request('demo',{role:'admin'})
 const data={kind:'alerts',name:'Practice',area:'Park',level:'High',detail:'Demo',lat:12,lon:77,radius:100,open:true}
 await request('manage',data,staff,403)
 await request('manage',data,token)
 const item=(await request('state')).alerts[0]
 assert.equal(item.name,'Practice')
 await request('manage',{...data,id:item.id,open:false},token)
 assert.equal((await request('state')).alerts[0].open,false)
})
test('Production rejects one-click demo sign-in',async()=>{
 process.env.NODE_ENV='production'
 const {handler:prod}=await import('./server.mjs?prod')
 const req=Readable.from(['{"role":"admin"}'])
 Object.assign(req,{url:'/api/demo',method:'POST',headers:{'content-type':'application/json'},socket:{remoteAddress:'127.0.0.1'}})
 let code
 await prod(req,{setHeader(){},writeHead(n){code=n},end(){}})
 assert.equal(code,403)
})
if(existsSync(new URL('../frontend/map.js',import.meta.url))){
 test('Smart Routes keeps other open points by default, filters and preserves hazards',async()=>{
  const {base,routePoints,lineDistance}=await import('../frontend/map.js')
  const sample=JSON.parse(readFileSync(new URL('../frontend/sample.json',import.meta.url)))
  const end=sample.zones.find(p=>p.id==='z5')
  sample.zones[0].open=false
  const all=routePoints(sample,base,end,false,false)
  assert.equal(all.others.length,14)
  assert.equal(all.items.filter(p=>p.id===end.id).length,1)
  assert.equal(all.items.at(-1),end)
  assert.ok(!all.items.includes(sample.zones[0]))
  const focused=routePoints(sample,base,end,false,true)
  assert.deepEqual(focused.items,[...sample.closures,...sample.alerts.filter(p=>p.open),end])
  assert.deepEqual(focused.others,all.others)
  const stepFree=routePoints(sample,base,end,true,false)
  assert.ok(stepFree.others.every(p=>p.accessible))
  const start=sample.zones[3]
  assert.ok(!routePoints(sample,start,end,false,false).items.includes(start))
  assert.ok(lineDistance([[77,12],[77.02,12]],{lat:12.001,lon:77.01})<112)
  assert.ok(lineDistance([[77,12],[77.02,12]],{lat:12,lon:77.03})>1000)
 })
 test('Cursor zoom holds the same geographic point under the mouse and reverses',async()=>{
  const {base,distance,zoomAround}=await import('../frontend/map.js')
  const a=zoomAround(base,14,15,180,-90)
  assert.ok(a.lon>base.lon&&a.lat>base.lat)
  assert.ok(Math.abs(a.lon-base.lon-90*360/(256*2**14))<1e-9)
  assert.ok(distance(base,zoomAround(a,15,14,180,-90))<0.001)
  assert.ok(distance(base,zoomAround(base,14,15,0,0))<0.001)
 })
 test('All six offline guides include steps, precautions, helper actions, gear and sources',async()=>{
  const {guides,offlineGuide}=await import('../frontend/guides.js')
  const text=offlineGuide()
  assert.equal(new Set(guides.map(g=>g.id)).size,6)
  for(const g of guides){
   assert.ok(text.includes(g.title.toUpperCase()))
   for(const list of [g.steps,g.do,g.avoid,g.help,g.gear,g.sources]){
    assert.ok(list.length>=2)
    for(const value of list.flat())assert.ok(text.includes(value))
   }
   assert.ok(g.sources.every(([,url])=>new URL(url).protocol==='https:'))
  }
  assert.equal(text.match(/\[ \]/g).length,18)
 })
 test('One compressed, revalidatable response contains the entire homepage',async()=>{
  let code,headers,body
  const res={setHeader(){},writeHead(n,h){code=n;headers=h},end(data){body=data}}
  await handler({url:'/',method:'GET',headers:{'accept-encoding':'gzip, deflate, br'}},res)
  assert.equal(code,200)
  assert.equal(headers['Content-Encoding'],'gzip')
  assert.equal(headers['Content-Length'],body.length)
  const html=gunzipSync(body).toString()
  assert.ok(html.includes('data:image/webp;base64,'))
  assert.ok(html.includes('window.APEX_SAMPLE='))
  assert.ok(html.includes('Page load timings'))
  assert.doesNotMatch(html,/<(?:script|link|img)\b[^>]*\b(?:src|href)="(?!data:)/)
  assert.ok(!html.includes('fonts.googleapis.com'))
  console.log('Compressed page bytes',body.length)
  await handler({url:'/',method:'GET',headers:{'if-none-match':headers.ETag}},res)
  assert.equal(code,304)
  assert.equal(body,undefined)
 })
 test('Segment crossing and distance checks',async()=>{
  const {intersects,distance}=await import('../frontend/map.js')
  const p={lat:12,lon:77,radius:25}
  assert.ok(intersects([[76.99,12],[77.01,12]],p))
  assert.ok(!intersects([[76.99,12.001],[77.01,12.001]],p))
  assert.ok(distance(p,{lat:12.001,lon:77})>110)
 })
 test('All local client assets can be served and the seed files agree',async()=>{
  for(const url of ['/','/config.js','/style.css','/app.js','/icons.js','/map.js','/guides.js','/assets/city.webp','/assets/overview.svg','/assets/logo.svg','/sample.json']){
   let code,body
   await handler({url,headers:{},method:'GET'},{setHeader(){},writeHead(n){code=n},end(buf){body=buf}})
   assert.equal(code,200,url);assert.ok(body.length)
  }
  assert.deepEqual(JSON.parse(readFileSync(new URL('../frontend/sample.json',import.meta.url))),JSON.parse(readFileSync(new URL('./sample.json',import.meta.url))))
 })
}
