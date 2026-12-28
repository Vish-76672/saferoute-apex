import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { gzipSync } from 'node:zlib'

const env = process.env, preferredPort = Number(env.PORT || 4173)
let port = preferredPort
const local = !env.RENDER && env.NODE_ENV !== 'production'
const host = local ? '127.0.0.1' : '0.0.0.0'
const instance = createHash('sha256').update(import.meta.url+'|'+(env.DB_PATH||'default')).digest('hex')
const origins = (env.FRONTEND_ORIGIN || '').split(',').map(s=>s.trim()).filter(Boolean)
const demo = local && env.DEMO_ROLES !== 'off'
let homepage
if(local){
 const {bundle}=await import('../frontend/bundle.mjs')
 const raw=Buffer.from(bundle())
 homepage={raw,gzip:gzipSync(raw,{level:3}),etag:'W/"'+createHash('sha256').update(raw).digest('hex')+'"'}
}
const db = new DatabaseSync(env.DB_PATH || new URL('apex.sqlite', import.meta.url))
const random = () => randomBytes(24).toString('hex')
const hash = promisify(scrypt)
db.exec(`PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS documents (kind TEXT, id TEXT PRIMARY KEY, body TEXT);
 CREATE TABLE IF NOT EXISTS users (email TEXT PRIMARY KEY, salt TEXT, digest BLOB, role TEXT, available INTEGER DEFAULT 1);
 CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, email TEXT, expires INTEGER);`)
const run=(q,...args)=>db.prepare(q).run(...args)
const one=(q,...args)=>db.prepare(q).get(...args)
const all=(q,...args)=>db.prepare(q).all(...args)
const save=(kind,item)=>run('INSERT OR REPLACE INTO documents VALUES(?,?,?)',kind,item.id,JSON.stringify(item))
const list=kind=>all('SELECT body FROM documents WHERE kind=? ORDER BY rowid DESC',kind).map(row=>JSON.parse(row.body))
// Upgrade older local databases once. Keep edited, closed and user-created records.
if(one('PRAGMA user_version').user_version<1){
 const data=JSON.parse(readFileSync(new URL('sample.json',import.meta.url)))
 db.exec('BEGIN')
 try{
  for(const [kind,items] of Object.entries(data)) for(const item of items.reverse()){
   if(!one('SELECT id FROM documents WHERE id=?',item.id))save(kind,{...item,time:Date.now()-(item.minutes||0)*60000})
  }
  db.exec('PRAGMA user_version=1; COMMIT')
 }catch(e){db.exec('ROLLBACK');throw e}
}
async function newUser(email,password,role){
 const salt=random(), digest=await hash(password,salt,64)
 return run('INSERT OR IGNORE INTO users(email,salt,digest,role) VALUES(?,?,?,?)',email,salt,digest,role).changes
}
for(const role of ['admin','responder','resident']){
 const email=env[role.toUpperCase()+'_EMAIL']?.trim().toLowerCase(), pass=env[role.toUpperCase()+'_PASSWORD']
 if(email && pass?.length>=12 && !one('SELECT 1 FROM users WHERE email=?',email))await newUser(email,pass,role)
 // Demo-only accounts have no password login. The login API rejects @apex.local.
 if(demo)run('INSERT OR IGNORE INTO users(email,salt,digest,role) VALUES(?,?,?,?)',role+'@apex.local',random(),randomBytes(64),role)
}
const rates=new Map()
setInterval(()=>{rates.clear();run('DELETE FROM sessions WHERE expires<?',Date.now())},60000).unref()
function requireThat(value,message='Check your input.',status=400){
 if(!value) throw Object.assign(new Error(message),{status})
}
const str=(v,max=100,min=1)=>{requireThat(typeof v==='string' && v.trim().length>=min && v.length<=max);return v.trim()}
const num=(v,min,max)=>{requireThat(typeof v==='number' && Number.isFinite(v)&&v>=min&&v<=max);return v}
const choice=(v,options)=>{requireThat(options.includes(v));return v}
const point=b=>({lat:num(b.lat,-85,85),lon:num(b.lon,-180,180)})
const mime={html:'text/html',css:'text/css',js:'text/javascript',json:'application/json',svg:'image/svg+xml',webp:'image/webp',woff2:'font/woff2'}
export async function handler(req,res){
 const send=(body,status=200)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(body))}
 try{
  const path=new URL(req.url,'http://localhost').pathname
  const origin=req.headers.origin
  res.setHeader('X-Content-Type-Options','nosniff')
  if(!path.startsWith('/api/')){
   requireThat(local && (path==='/' || /^\/(assets\/)?[\w.-]+$/.test(path)) && !path.includes('..'),'Not found',404)
   const file=path==='/'?'/index.html':path
   if(file==='/index.html'){
    const headers={'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-cache',ETag:homepage.etag,Vary:'Accept-Encoding'}
    if(req.headers['if-none-match']===homepage.etag){
     res.writeHead(304,headers)
     return res.end()
    }
    const compressed=/(?:^|,\s*)gzip(?:,|$)/i.test(req.headers['accept-encoding']||'')
    const body=compressed?homepage.gzip:homepage.raw
    if(compressed)headers['Content-Encoding']='gzip'
    headers['Content-Length']=body.length
    res.writeHead(200,headers)
    return res.end(body)
   }
   const type=mime[file.split('.').pop()]
   requireThat(type,'Not found',404)
   const buf=await readFile(new URL('../frontend'+file,import.meta.url)).catch(()=>null)
   requireThat(buf,'Not found',404)
   res.writeHead(200,{'Content-Type':type,'Cache-Control':file.endsWith('.webp')?'public, max-age=3600':'no-cache'})
   return res.end(buf)
  }
  if(origin){
   requireThat(origins.includes(origin)||local&&['http://127.0.0.1:'+port,'http://localhost:'+port].includes(origin),'Origin not configured.',403)
   res.setHeader('Access-Control-Allow-Origin',origin)
   res.setHeader('Vary','Origin')
   res.setHeader('Access-Control-Allow-Headers','Content-Type, Authorization')
   res.setHeader('Access-Control-Allow-Methods','GET, POST, OPTIONS')
  }
  if(req.method==='OPTIONS'){res.writeHead(204);return res.end()}
  if(path==='/api/health')return send(local?{ok:true,apexInstance:instance}:{ok:true})
  const token=req.headers.authorization?.replace(/^Bearer /,'')||''
  const user=one('SELECT u.email,role,available FROM users u JOIN sessions s ON u.email=s.email WHERE s.token=? AND expires>?',token,Date.now())
  const staff=['responder','admin'].includes(user?.role)
  if(path==='/api/state'){
   const incidents=staff?list('incidents'):user?list('incidents').filter(i=>i.owner===user.email):[]
   return send({zones:list('zones'),alerts:list('alerts').sort((a,b)=>b.time-a.time),closures:list('closures'),incidents,user:user||null,demo,
    responders:staff?all("SELECT email,available FROM users WHERE role='responder'"):[]})
  }
  requireThat(req.method==='POST' && req.headers['content-type']?.startsWith('application/json'),'Expected JSON',415)
  const key=(req.headers['x-forwarded-for']?.split(',').at(-1)||req.socket.remoteAddress)+path
  rates.set(key,(rates.get(key)||0)+1)
  requireThat(rates.get(key)<=30,'Too many attempts. Try again in a minute.',429)
  let raw=''
  for await(const chunk of req){raw+=chunk;requireThat(raw.length<12000,'Request too large',413)}
  const b=JSON.parse(raw)
  requireThat(b&&typeof b==='object')
  if(['/api/login','/api/register','/api/demo'].includes(path)){
   let email
   if(path==='/api/demo'){
    requireThat(demo,'Local demo only',403)
    email=choice(b.role,['resident','responder','admin'])+'@apex.local'
   }else{
    email=str(b.email,150).toLowerCase()
    requireThat(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&!email.endsWith('@apex.local'),'Check your email.')
    requireThat(typeof b.password==='string'&&b.password.length>=8&&b.password.length<=128,'Use 8–128 characters.')
    if(path==='/api/register')requireThat(await newUser(email,b.password,'resident'),'Address already registered.',409)
    else{
     const u=one('SELECT * FROM users WHERE email=?',email), digest=await hash(b.password,u?.salt||random(),64)
     requireThat(u && timingSafeEqual(u.digest,digest),'Email or password incorrect.',401)
    }
   }
   const token=random()
   run('INSERT INTO sessions VALUES(?,?,?)',token,email,Date.now()+8*3600000)
   return send({token})
  }
  if(path==='/api/logout'){run('DELETE FROM sessions WHERE token=?',token);return send({ok:true})}
  if(path==='/api/sos'){
   const item={id:'SOS-'+random().slice(0,10).toUpperCase(),owner:user?.email||null,time:Date.now(),
    name:str(b.name,60),detail:str(b.detail,400,0),location:str(b.location,150),status:'Open',notes:'',assigned:'',...(b.lat!=null?point(b):{})}
   save('incidents',item)
   return send({id:item.id})
  }
  if(path==='/api/track'){
   const row=one("SELECT body FROM documents WHERE kind='incidents' AND id=?",str(b.id,30))
   requireThat(row,'No matching drill report.',404)
   const {id,status,time,name}=JSON.parse(row.body)
   return send({id,status,time,name})
  }
  requireThat(staff,'Staff access required.',403)
  if(path==='/api/available'){
   run('UPDATE users SET available=? WHERE email=?',b.available?1:0,user.email)
   return send({ok:true})
  }
  if(path==='/api/incident'){
   const item=list('incidents').find(i=>i.id===b.id)
   requireThat(item,'Report not found.',404)
   requireThat(user.role==='admin'||!item.assigned||item.assigned===user.email,'Already assigned.',403)
   item.assigned=user.role==='admin'?str(b.assigned,150,0):user.email
   requireThat(!item.assigned || one("SELECT email FROM users WHERE role='responder' AND email=?",item.assigned))
   item.status=choice(b.status,['Open','Assigned','En route','Resolved'])
   item.notes=str(b.notes,400,0)
   save('incidents',item)
   return send({ok:true})
  }
  requireThat(user.role==='admin','Admin access required.',403)
  if(path==='/api/manage'){
   const kind=choice(b.kind,['zones','alerts','closures'])
   const old=list(kind).find(i=>i.id===b.id)
   requireThat(!b.id||old)
   const item={id:old?.id||random(),name:str(b.name),time:Date.now(),open:!!b.open,...point(b)}
   if(kind==='zones')Object.assign(item,{capacity:num(b.capacity,0,100000),type:choice(b.type,['Exit','Shelter','Assembly point','Hospital','First aid','Fire station','Police station']),accessible:!!b.accessible})
   else item.radius=num(b.radius,10,10000)
   if(kind==='alerts')Object.assign(item,{area:str(b.area),detail:str(b.detail,400),level:choice(b.level,['High','Moderate','Advisory']),icon:old?.icon||'alert'})
   save(kind,item)
   return send({ok:true})
  }
  send({error:'Unknown endpoint'},404)
 }catch(e){const code=e.status||(e instanceof SyntaxError?400:500);if(code===500)console.error(e.message);send({error:e.status?e.message:'Could not process this request.'},code)}
}
async function sameApp(url){
 try{
  const response=await fetch(url+'/api/health',{redirect:'error',signal:AbortSignal.timeout(600)})
  return response.ok && (await response.json()).apexInstance===instance
 }catch{return false}
}

export async function startServer(first=preferredPort,probe=sameApp){
 const server=createServer(handler)
 let candidate=first
 for(let attempt=0;;attempt++){
  try{
   await new Promise((resolve,reject)=>{
    const fail=err=>{server.off('listening',ready);reject(err)}
    const ready=()=>{server.off('error',fail);resolve()}
    server.once('error',fail)
    server.once('listening',ready)
    server.listen(candidate,host)
   })
   port=server.address().port
   return {url:'http://'+host+':'+port,server}
  }catch(err){
   if(!local||!candidate||!['EADDRINUSE','EACCES'].includes(err.code))throw err
   const url='http://'+host+':'+candidate
   if(err.code==='EADDRINUSE'&&await probe(url))return {url,server:null}
   // After a few adjacent ports, let the OS allocate an available one.
   candidate=attempt<4 && candidate<65535 ? candidate+1 : 0
  }
 }
}
if(!env.APEX_TEST){
 try{
  const {url,server}=await startServer()
  console.log(server?'Apex is running. Keep this window open.':'Apex is already running.')
  console.log('Simulation only · '+url)
  if(local&&process.argv.includes('--open')&&process.platform==='win32')execFile('explorer.exe',[url])
 }catch(err){console.error('Unable to start Apex:',err.message);process.exitCode=1}
}
