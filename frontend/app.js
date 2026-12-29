import {icon} from './icons.js'
import {map,base,distance,intersects,routePoints,lineDistance} from './map.js'
import {guides,offlineGuide} from './guides.js'
import {browserDrills,drillStages} from './drills.js'
const $=s=>document.querySelector(s)
const $$=s=>Array.from(document.querySelectorAll(s))
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const active=a=>a.filter(i=>i.open)
const coord=p=>p.lat.toFixed(5)+', '+p.lon.toFixed(5)
const km=(p,q)=> (distance(p,q)/1000).toFixed(2)+' km'
const options=(list,selected)=>list.map(x=>'<option '+(x===selected?'selected':'')+'>'+esc(x)+'</option>').join('')
const types=['Exit','Assembly point','Shelter','Hospital','First aid','Fire station','Police station']
const pages={map:['map','Live Map'],routes:['route','Smart Routes'],alerts:['bell','Alerts'],zones:['shield','Safe Zones'],guide:['book','Preparedness']}
const modal=$('#modal'),work=$('#workspace')
let state={zones:[],closures:[],alerts:[],incidents:[]},online=false,view,focusPoint,destination,origin=base,checkTimer,latest=0
let token=sessionStorage.apexToken||''
const page=()=>location.hash.slice(1)||'home'
let firstSync,controlsReady
function loadInfo(){
 const nav=performance.getEntriesByType('navigation')[0]
 const paint=performance.getEntriesByName('first-contentful-paint')[0]
 const ms=n=>n==null?'Pending':Math.round(n)+' ms'
 const timings=[['First server byte',nav?.responseStart],['First visible content',paint?.startTime],['Controls ready',controlsReady],['First data sync',firstSync]]
 return '<details><summary>Page load timings</summary><p class="sub">Time from navigation in this browser</p>'+timings.map(([label,t])=>'<p>'+label+' · <b>'+ms(t)+'</b></p>').join('')+'</details>'
}
function toast(msg){
 const dest=modal.open?$('#message'):$('#toast')
 dest.textContent=msg;dest.hidden=false
 clearTimeout(checkTimer);checkTimer=setTimeout(()=>dest.hidden=true,4800)
}
function popup(title,body){
 modal.innerHTML='<div class="dialoghead"><h2 id="dialogTitle">'+esc(title)+'</h2><button class="bare" aria-label="Close" data-do="close">'+icon('x')+'</button></div><div class="stack">'+body+'<p role="alert" id="message" class="error" hidden></p></div>'
 if(!modal.open)modal.showModal()
}
function action(key,label,cls='outline',ic=''){
 return '<button type="button" data-do="'+key+'" class="btn '+cls+'">'+(ic?icon(ic):'')+label+'</button>'
}
function link(key,label,cls='primary'){return '<a href="#'+key+'" class="btn '+cls+'">'+label+'</a>'}
function bind(form,fn){
 $(form).onsubmit=async e=>{
  e.preventDefault()
  const f=e.currentTarget,btn=f.querySelector('[type=submit]')
  if(btn?.disabled)return
  if(btn)btn.disabled=true
  try{await fn(Object.fromEntries(new FormData(f)),f)}catch(err){toast(err.message)}
  finally{if(btn)btn.disabled=false}
 }
}
async function api(path,data){
 if(window.APEX_API===null)throw Error('Server accounts are unavailable in this browser demo.')
 const headers=data?{'Content-Type':'application/json'}:{}
 if(token)headers.Authorization='Bearer '+token
 let r
 try{
  r=await fetch(window.APEX_API+'/api/'+path,{headers,method:data?'POST':'GET',body:data?JSON.stringify(data):undefined,signal:AbortSignal.timeout(10000)})
 }catch{throw Error('Backend unavailable. Check your connection and try again.')}
 const result=await r.json().catch(()=>({error:'Check the API address in config.js.'}))
 if(result.error||!r.ok)throw Object.assign(Error(result.error||'Request failed.'),{rejected:r.status>=400&&r.status<500})
 return result
}
function chrome(){
 const short={map:'Map',routes:'Routes',alerts:'Alerts',zones:'Safe zones',guide:'Guide'}
 $('#nav').innerHTML=Object.entries(pages).map(([k,[ic,label]])=>'<a href="./#'+k+'" '+(page()===k?'aria-current="page" class="active"':'')+'>'+icon(ic,18)+'<span class="wide-label">'+label+'</span><span class="phone-label">'+short[k]+'</span>'+(k==='alerts'?'<small>'+active(state.alerts).length+'</small>':'')+'</a>').join('')
 $('#account').innerHTML=icon('user',18)+(state.user?({admin:'Control room',resident:'My reports',responder:'Responder'})[state.user.role]:'Sign in')
 $('#connection').textContent=(online?'Demo connected':'Browser demo')+' · No emergency dispatch'
}
async function sync(force=false){
 const stamp=++latest
 try{
  const next=await api('state')
  if(stamp!==latest)return
  const changed=JSON.stringify(state)!==JSON.stringify(next)
  const dataChanged=JSON.stringify([state.zones,state.closures,state.alerts])!==JSON.stringify([next.zones,next.closures,next.alerts])
  state=next;online=true
  firstSync??=performance.now()
  chrome()
  if(!force&&changed&&page()==='home'&&view)home()
  else if(force||changed&&['home','alerts','account'].includes(page()))render(false)
  else if(changed&&page()==='map'&&$('#filters'))$('#filters').dispatchEvent(new Event('input'))
  else if(dataChanged&&['routes','zones'].includes(page()))render(false)
 }catch(e){online=false;chrome();if(force)toast(e.message)}
}
function theme(){
 document.documentElement.classList.toggle('night',localStorage.apexTheme==='dark')
 $('#theme').innerHTML=icon(localStorage.apexTheme==='dark'?'sun':'moon',21)
}
$('#theme').onclick=()=>{localStorage.apexTheme=localStorage.apexTheme==='dark'?'light':'dark';theme()}
theme()
$$('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon))
let drawing=false
function animate(){
 if(drawing||page()!=='home'||matchMedia('(prefers-reduced-motion: reduce)').matches)return
 drawing=true
 const ink=$('#ink'),pen=$('#pen'),art=$('.city'),halo=$('.halo'),marker=$('.marker'),len=ink.getTotalLength()
 const svg=$('.trail'),ns='http://www.w3.org/2000/svg'
 const mask=document.createElementNS(ns,'mask'),path=ink.cloneNode()
 mask.id='draw';path.removeAttribute('id');path.setAttribute('stroke','white');path.setAttribute('stroke-width','16');path.setAttribute('fill','none')
 path.style.strokeDasharray=len;path.style.strokeDashoffset=len;mask.append(path);svg.append(mask)
 for(const el of [ink,halo])el.setAttribute('mask','url(#draw)')
 // The entire scene is visible from the first frame. Only the route draws in.
 art.animate([{opacity:.86},{opacity:1}],{duration:220,easing:'ease-out'})
 const start=performance.now()
 marker.style.opacity=0
 function stroke(t){
  const u=Math.min(1,Math.max(0,(t-start)/1320)),s=u*u*(3-2*u),p=ink.getPointAtLength(len*s)
  pen.setAttribute('transform','translate('+p.x+' '+p.y+') rotate('+Math.sin(u*24)*4+')')
  pen.style.opacity=Math.min(1,u*10,(1-u)*12)
  marker.style.opacity=Math.max(0,(u-.84)/.16)
  path.style.strokeDashoffset=len*(1-s)
  if(u<1)requestAnimationFrame(stroke)
  else{
   for(const el of [ink,halo])el.removeAttribute('mask')
   mask.remove()
   drawing=false
  }
 }
 requestAnimationFrame(stroke)
}
if($('.city').complete)animate()
else $('.city').addEventListener('load',animate,{once:true})
$('.brand').addEventListener('click',()=>requestAnimationFrame(animate))
function elapsed(a){
 const min=Math.floor((Date.now()-a.time)/60000)
 if(!a.time)return 'Sample'
 return min<1?'Just now':min<60?min+' min ago':min<1440?Math.floor(min/60)+' hr ago':Math.floor(min/1440)+' d ago'
}
function alertRow(a){
 return '<button class="item" data-do="info:'+a.id+'"><span class="symbol '+a.level+'">'+icon(a.icon,24)+'</span><span class="copy"><b>'+esc(a.name)+'</b><span>'+esc(a.area)+'</span></span><span class="stamp"><span class="tag '+a.level+'">'+(a.open?a.level:'Closed')+'</span><span class="sub">'+elapsed(a)+'</span></span></button>'
}
const empty='<p class="sub panel">No matching records.</p>'
let feedPage=0
function home(){
 const current=active(state.alerts)
 const total=Math.ceil(current.length/3)
 feedPage=Math.min(feedPage,Math.max(0,total-1))
 $('#count').textContent=current.length
 $('#feed').innerHTML=(current.slice(3*feedPage,3*feedPage+3).map(alertRow).join('')||empty)+(total>1?'<div class="pager"><button id="prevAlerts" aria-label="Previous alerts">'+icon('back',16)+'</button><span class="sub" aria-live="polite">'+(3*feedPage+1)+'–'+Math.min(current.length,3*feedPage+3)+' of '+current.length+' alerts</span><button id="nextAlerts" aria-label="Next alerts">'+icon('right',16)+'</button></div>':'')
 if(total>1){
  const advance=n=>{feedPage=(feedPage+total+n)%total;home()}
  $('#prevAlerts').onclick=()=>advance(-1)
  $('#nextAlerts').onclick=()=>advance(1)
 }
 const items=[...active(state.zones).filter(p=>!['Fire station','Police station'].includes(p.type)),...active(state.closures)]
 if(view)view.update(items)
 else view=map($('#preview'),{items,select:details})
}
function heading(title,description=''){
 work.innerHTML='<div class="pagehead"><div><div class="row"><a class="link" href="#home">'+icon('back',16)+'Home</a><span class="demo">Demo mode</span></div><h1>'+esc(title)+'</h1><p class="sub">'+esc(description)+'</p></div>'+action('sos','SOS','sos','siren')+'</div>'
}
function render(scroll=true){
 view?.destroy();view=null
 const key=page()
 chrome()
 $('#home').hidden=key!=='home';work.hidden=key==='home'
 if(scroll){modal.close();window.scrollTo(0,0)}
 ;({home,map:fullMap,routes:planner,alerts:alertsPage,zones:directory,guide,account}[key]||(()=>location.hash='home'))()
}
function go(key){
 modal.close()
 if(page()===key)render()
 else location.hash=key
}
window.onhashchange=()=>render()
const records=()=>[...state.zones,...state.alerts,...state.closures,...state.incidents]
function details(p){
 if(p.status)return report(p)
 popup(p.name,'<div class="row"><span class="demo">Demo only</span><span class="tag '+(p.open?'open':'closed')+'">'+esc(p.open?p.level||p.type||'Road closure':'Inactive')+'</span></div>'+
 (p.type?'<p>'+[p.accessible?'Step-free entrance listed':'Access unconfirmed',p.capacity?'Sample capacity '+p.capacity:'Service point',km(origin,p)+' from '+esc(origin.name)+' in a straight line'].join(' · ')+'</p>':'<p>'+esc(p.area||p.name)+' · '+p.radius+' m radius</p><p>'+esc(p.detail||'Road unavailable for this drill.')+'</p>')+
 '<p class="sub">'+coord(p)+' · Unverified sample location</p>'+action('focus:'+p.id,'Show on map','outline','map')+(p.type&&p.open?action('route:'+p.id,'Plan route','primary','route'):''))
}
function locate(onLocation){
 if(!navigator.geolocation)return toast('Location unavailable. Choose a point on the map.')
 navigator.geolocation.getCurrentPosition(({coords})=>onLocation({lat:coords.latitude,lon:coords.longitude,name:'My GPS location'}),()=>toast('Location unavailable. Use a manual location instead.'),{timeout:9000})
}
function directory(){
 heading('Safe zones','Sample facilities in Bengaluru. Distances are straight-line estimates.')
 work.insertAdjacentHTML('beforeend','<div class="row card panel" id="directory"><label>Search<input id="q" placeholder="Name or area"></label><label>Type<select id="type">'+options(['All types',...types])+'</select></label><label><input type="checkbox" id="access">Step-free entrance</label><label><input type="checkbox" id="open" checked>Open only</label>'+action('gps','Locate me','outline','locate')+'</div><p class="panel sub" id="zoneCount"></p><div class="grid" id="matches"></div>')
 function filter(){
  const arr=state.zones.filter(p=>(!$('#access').checked||p.accessible)&&(!$('#open').checked||p.open)&&($('#type').value==='All types'||p.type===$('#type').value)&&p.name.toLowerCase().includes($('#q').value.toLowerCase())).sort((a,b)=>distance(origin,a)-distance(origin,b))
  $('#zoneCount').textContent=arr.length+' locations · Nearest to '+origin.name
  $('#matches').innerHTML=arr.map(p=>'<section class="card stack panel"><div class="row"><span class="tag '+(p.open?'open':'closed')+'">'+esc(p.type)+'</span><span class="sub">'+km(origin,p)+'</span></div><h3>'+esc(p.name)+'</h3><span class="sub">'+(p.accessible?'Step-free entrance':'Access unconfirmed')+(p.capacity?' · Capacity '+p.capacity:'')+'</span><div class="row">'+action('info:'+p.id,'Details')+(p.open?action('route:'+p.id,'Plan route','primary'):'Closed')+'</div></section>').join('')||empty
 }
 $('#directory').oninput=filter;filter()
 $('[data-do="gps"]').onclick=()=>locate(p=>{origin=p;filter()})
}
let alertQuery=''
function alertsPage(){
 heading('Alert centre','Demo advisories and road closures. The dashboard checks for updates every 15 seconds.')
 work.insertAdjacentHTML('beforeend','<div class="grid alert-layout"><section class="stack card panel"><h2>'+icon('bell')+'Alerts</h2><div id="alerts"></div></section><section class="stack card panel"><h2>'+icon('cone')+'Road closures</h2><div>'+ (active(state.closures).map(p=>'<button class="item" data-do="info:'+p.id+'">'+icon('cone')+esc(p.name)+icon('next')+'</button>').join('')||empty)+'</div>'+link('map','Open live map','outline')+'</section></div>')
 $('#alerts').insertAdjacentHTML('beforebegin','<input type="search" id="alertFind" aria-label="Search alerts by name or area" placeholder="Search by alert or area"><div id="alertTabs" class="alert-tabs" role="group" aria-label="Filter alerts"></div>')
 const search=$('#alertFind')
 search.value=alertQuery
 const levels=['Active','High','Moderate','Advisory','History']
 const matches=(a,v)=>v==='History'?!a.open:a.open&&(v==='Active'||a.level===v)
 const filter=()=>{
  const v=sessionStorage.filter||'Active'
  $('#alertTabs').innerHTML=levels.map(l=>'<button type="button" data-level="'+l+'" aria-pressed="'+(l===v)+'">'+l+' <small>'+state.alerts.filter(a=>matches(a,l)).length+'</small></button>').join('')
  const query=alertQuery.trim().toLowerCase()
  const rows=state.alerts.filter(a=>matches(a,v)&&(a.name+' '+a.area).toLowerCase().includes(query))
  $('#alerts').innerHTML=rows.map(alertRow).join('')||'<div class="panel sub">No alerts match. Try another area or filter.</div>'
 }
 $('#alertTabs').onclick=e=>{const b=e.target.closest('[data-level]');if(b){sessionStorage.filter=b.dataset.level;filter()}}
 search.oninput=()=>{alertQuery=search.value;filter()}
 filter()
}
function fullMap(){
 heading('Live map','Explore sample facilities and hazards. The blue dot marks the route start.')
 work.insertAdjacentHTML('beforeend','<div class="split"><aside class="card panel stack live-tools"><div id="filters" class="stack"><label>Search Bengaluru<input id="q" placeholder="Place or coordinates"></label><select id="type" aria-label="Facility type">'+options(['All facilities',...types])+'</select><div class="row"><label><input id="fac" type="checkbox" checked>Facilities</label><label><input id="warn" type="checkbox" checked>Alerts</label><label><input id="block" type="checkbox" checked>Closures</label></div></div><div class="row">'+action('gps','Locate me','outline','locate')+action('search','Search online','outline')+'</div><p class="sub">Online search sends your query to OpenStreetMap Nominatim.</p><div id="places" class="list"></div></aside><div class="stack"><div id="canvas" class="card"></div><div class="row">'+link('routes','Plan evacuation')+'<span class="sub">Tap an empty spot to set a route start.</span></div></div></div>')
 const point=focusPoint;focusPoint=null
 $('#places').insertAdjacentHTML('beforebegin','<button type="button" class="phone-label link" id="nearbyToggle" aria-expanded="false">Show nearby results</button>')
 $('#nearbyToggle').onclick=e=>{
  const btn=e.currentTarget,expanded=btn.getAttribute('aria-expanded')!=='true'
  btn.setAttribute('aria-expanded',expanded)
  btn.textContent=(expanded?'Hide':'Show')+' nearby results'
 }
 view=map($('#canvas'),{items:[],select:details,origin,center:point||origin,zoom:point?16:14,pick:p=>popup('Use as starting point?',coord(p)+action('set','Start here','primary'))||($('[data-do=set]').onclick=()=>{origin={...p,name:'Map point'};go('routes')})})
 function filter(){
  const q=$('#q').value.toLowerCase().trim(),type=$('#type').value
  const items=[...($('#fac').checked?active(state.zones).filter(p=>type==='All facilities'||p.type===type):[]),...($('#warn').checked?active(state.alerts):[]),...($('#block').checked?active(state.closures):[]),...state.incidents.filter(p=>p.lat!=null&&p.status!=='Resolved')].filter(p=>(p.name+' '+(p.area||'')).toLowerCase().includes(q))
  view.update(items)
  const list=items.sort((a,b)=>distance(point||origin,a)-distance(point||origin,b)).slice(0,5)
  $('#places').innerHTML='<h3>Nearby results</h3>'+(list.map(p=>'<button class="item" data-do="info:'+p.id+'">'+icon('pin',17)+esc(p.name)+'</button>').join('')||empty)
  if(q&&list.length)view.go(list[0],15)
 }
 $('#filters').oninput=filter;filter()
 $('[data-do=gps]').onclick=()=>locate(p=>{origin=focusPoint=p;go('map')})
 $('[data-do=search]').onclick=async e=>{
  const q=$('#q').value.trim()
  if(!q)return toast('Enter a location first.')
  const btn=e.currentTarget
  if(/^[-+.\d]+,\s*[-+.\d]+$/.test(q)){
   const [lat,lon]=q.split(',').map(Number)
   if(Math.abs(lat)<=85&&Math.abs(lon)<=180){view.go({lat,lon},15);return}
  }
  btn.disabled=true
  try{
   const results=await (await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=4&q='+encodeURIComponent(q),{signal:AbortSignal.timeout(8500)})).json()
   if(!results.length)throw Error()
   popup('Search results',results.map((p,i)=>action('search'+i,esc(p.display_name),'result')).join('')+'<span class="sub">© OpenStreetMap contributors</span>')
   results.forEach((p,i)=>$('[data-do=search'+i+']').onclick=()=>{modal.close();view.go({lat:+p.lat,lon:+p.lon},15)})
  }catch{toast('No online result. Try a listed place or coordinates.')}
  finally{setTimeout(()=>btn.disabled=false,1100)}
 }
}
// Two fictional drill traces for the default route. Never use these as road directions.
function trainingRoutes(end,mode){
 const traces=[
  [[77.6066,12.9756],[77.6033,12.9763],[77.6035,12.9800],[77.6054,12.9832],[77.6044,12.986]],
  [[77.6066,12.9756],[77.6101,12.9741],[77.6110,12.9805],[77.6090,12.9830],[77.6044,12.986]]
 ]
 if(distance(origin,base)>1||end.id!=='z5'||distance(end,{lat:12.986,lon:77.6044})>1)return []
 return traces.map(coordinates=>{
  const points=coordinates.map(([lon,lat])=>({lat,lon}))
  const length=points.slice(1).reduce((n,p,i)=>n+distance(points[i],p),0)
  return {distance:length,duration:length/(mode==='foot'?1.2:4.2),geometry:{coordinates}}
 })
}
function planner(){
 heading('Smart routes','Drill only. Routes and sample hazards are unverified. Follow official directions in an emergency.')
 work.insertAdjacentHTML('beforeend','<div class="split"><form id="routing" class="card panel"><label>Starting point<select id="from"></select></label><p class="sub" id="coords"></p><div class="row">'+action('gps','Use GPS','outline','locate')+link('map','Pick on map','outline')+'</div><label>Destination<select id="to" required></select></label><label><input id="access" type="checkbox">Only step-free destinations</label><label>Travel mode<select id="mode"><option value="foot">Walking</option><option value="car">Driving</option></select></label><button type="submit" class="btn primary">'+icon('route')+'Calculate routes</button><p class="sub">Sends both points to routing.openstreetmap.de. Access along the route is unverified.</p></form><section class="stack"><div id="results" class="stack" aria-live="polite"></div><div id="canvas" class="card"></div></section></div>')
 const from=$('#from'),to=$('#to'),results=$('#results')
 const canvas=$('#canvas')
 canvas.insertAdjacentHTML('beforebegin','<div class="route-bar"><div class="switches" role="group" aria-label="Map display"><button id="allPoints" type="button" aria-pressed="true">'+icon('layers',17)+'All safe points</button><button id="justEnd" type="button" aria-pressed="false">'+icon('flag',17)+'Destination only</button></div><button id="fitRoute" type="button" class="link">'+icon('expand',16)+'Fit route</button></div>')
 canvas.insertAdjacentHTML('afterend','<div class="route-key sub"><span><i></i>Start</span><span>'+icon('flag',16)+'Destination</span><span>'+icon('alert',16)+'Alerts and closures</span><span><span class="wide-label">Scroll over the map to zoom</span><span class="phone-label">Pinch to zoom</span></span></div>')
 $('#routing').insertAdjacentHTML('beforeend','<details id="alternatives"><summary id="otherCount">Other safe points</summary><p class="sub" id="otherNote"></p><div id="otherPlaces" class="list"></div></details>')
 let focus=false,chosenLine=null,available=[]
 function showNearby(){
  const ranked=available.map(p=>({p,metres:chosenLine?lineDistance(chosenLine,p):distance(origin,p)})).sort((a,b)=>a.metres-b.metres)
  $('#otherCount').textContent='Other safe points ('+ranked.length+')'
  $('#otherNote').textContent=chosenLine?'Straight-line distance from the route. Actual access may differ.':'Straight-line distance from your start.'
  $('#otherPlaces').innerHTML=ranked.map(({p,metres})=>'<button type="button" class="item" data-do="info:'+p.id+'"><span class="copy"><b>'+esc(p.name)+'</b><span>'+esc(p.type)+' · '+(metres<1000?Math.round(metres)+' m':(metres/1000).toFixed(1)+' km')+'</span></span>'+icon('next',16)+'</button>').join('')||empty
 }
 function displayedPoints(){
  const end=state.zones.find(p=>p.id===to.value)
  const {items,others}=routePoints(state,origin,end,$('#access').checked,focus)
  available=others
  $('#allPoints').setAttribute('aria-pressed',String(!focus))
  $('#justEnd').setAttribute('aria-pressed',String(focus))
  $('#justEnd').disabled=!end
  $('#fitRoute').disabled=!end
  return items
 }
 $('#allPoints').onclick=()=>{focus=false;view.update(displayedPoints())}
 $('#justEnd').onclick=()=>{focus=true;view.update(displayedPoints());fitRoute()}
 function fitRoute(){
  const end=state.zones.find(p=>p.id===to.value)
  if(end)view.fit([[origin.lon,origin.lat],...(chosenLine||[]),[end.lon,end.lat]])
 }
 $('#fitRoute').onclick=fitRoute
 const starts=[base,...active(state.zones)]
 if(!starts.find(p=>p.name===origin.name))starts.unshift(origin)
 from.innerHTML=options(starts.map(p=>p.name),origin.name)
 function destinations(){
  to.innerHTML=active(state.zones).filter(p=>distance(origin,p)>5&&(!$('#access').checked||p.accessible)).map(p=>'<option value="'+p.id+'" '+(p.id===(destination||'z5')?'selected':'')+'>'+esc(p.name)+' · '+p.type+'</option>').join('')
 }
 function reset(){
  view?.destroy()
  chosenLine=null
  results.replaceChildren()
  const end=state.zones.find(p=>p.id===to.value)
  if(!end)focus=false
  $('#coords').textContent=coord(origin)+(end?' · '+km(origin,end)+' direct':'')
  view=map(canvas,{origin,center:origin,items:displayedPoints(),destination:end?.id,select:details,pick:p=>{origin={...p,name:'Map point'};render(false)}})
  if(end&&distance(origin,end)>800)fitRoute()
  showNearby()
 }
 from.onchange=()=>{origin=starts[from.selectedIndex];destinations();reset()}
 $('#access').onchange=()=>{destinations();reset()}
 to.onchange=()=>{destination=to.value;reset()}
 $('#mode').onchange=reset
 $('[data-do=gps]').onclick=()=>locate(p=>{origin=p;render(false)})
 destinations();reset()
 bind('#routing',async()=>{
  const current=view,end=state.zones.find(p=>p.id===to.value),mode=$('#mode').value
  if(!end)return
  destination=end.id
  results.innerHTML='<p class="hint">Checking available routes…</p>'
  try{
   const url='https://routing.openstreetmap.de/routed-'+mode+'/route/v1/driving/'+origin.lon+','+origin.lat+';'+end.lon+','+end.lat+'?overview=full&geometries=geojson&alternatives=true'
   let r,practice=false
   try{
    r=await (await fetch(url,{signal:AbortSignal.timeout(8000)})).json()
    if(!r.routes?.length)throw Error()
   }catch{
    if(current!==view)return
    practice=true
    r={routes:trainingRoutes(end,mode)}
    if(!r.routes.length)throw Error()
   }
   if(current!==view)return
   const routes=r.routes.map(item=>{
    const line=item.geometry.coordinates
    const hits=[...active(state.closures),...active(state.alerts)].filter(p=>intersects(line,p))
    return {line,hits,item}
   }).sort((a,b)=>a.hits.length-b.hits.length||a.item.duration-b.item.duration)
   results.innerHTML=routes.map(({hits,item},i)=>'<button class="result"><b>Option '+(i+1)+' · '+(item.distance/1000).toFixed(2)+' km · ~'+Math.ceil(item.duration/60)+' min</b><br>'+(hits.length?'<span class="error">Crosses demo zones · '+hits.map(p=>esc(p.name)).join(', ')+'</span>':'No intersections detected with listed drill zones.')+'</button>').join('')+'<p class="sub">OSRM · © OpenStreetMap contributors. Conditions can change.</p>'
   if(practice){
    results.insertAdjacentHTML('afterbegin','<p class="hint closed">Online routing unavailable. These are fictional drill paths with example timings. Do not follow them.</p>')
    results.querySelector('.sub').textContent='Practice only · No road directions'
   }
   const buttons=$$('#results .result')
   buttons.forEach((btn,i)=>btn.onclick=()=>{buttons.forEach(b=>b.classList.toggle('selected',btn===b));chosenLine=routes[i].line;view.line(chosenLine,origin);showNearby()})
   buttons[0].click()
  }catch{
   if(current!==view)return
   results.innerHTML='<div class="hint">No road route available. '+km(origin,end)+' straight-line distance only. This is not a walking or driving path. Retry online or compare other destinations.</div>'+link('zones','Compare nearby places','outline')
  }
  if(innerWidth<940)results.scrollIntoView({block:'center'})
 })
}
const drills=browserDrills(localStorage)
let lastDrill=localStorage.lastDrill||drills.latest()||''
function rememberDrill(id){
 lastDrill=id
 try{localStorage.lastDrill=id}catch{}
}
function saveBrowserDrill(name){
 const {report,persisted}=drills.create(name)
 rememberDrill(report.id)
 popup('Demo report saved','<p>Report <b>'+report.id+'</b> · Open</p><p class="hint">'+
  (persisted?'Saved only in this browser.':'Temporary only. Reloading will clear this report.')+
  ' No emergency services were contacted.</p>'+action('track','Track report','primary'))
}
function sos(){
 // Keep the choice shown at form open even if the server reconnects while typing.
 const browserOnly=!online
 const message=browserOnly?'This drill runs in this browser only. Location and notes are discarded.':'This drill saves a sample report for the demo team.'
 popup('SOS simulation','<p class="hint closed">'+message+' It never calls emergency services.</p><a class="btn danger" href="tel:112">'+icon('siren')+'Call 112 in India · Real emergency</a><form id="sosForm"><label>Incident type<select name="name">'+options(['Medical','Fire','Flooding','Trapped','Other'])+'</select></label><label>Location<input name="location" id="location" required maxlength="150" placeholder="Building or landmark"></label>'+action('gps','Include GPS coordinates','outline','locate')+'<label>Notes (optional)<textarea name="detail" maxlength="400" placeholder="Use fictional details for the drill"></textarea></label><label><input type="checkbox" required>I understand this is a simulation.</label><button type="submit" class="btn primary">Submit demo SOS</button></form>'+action('track','Track a report','link'))
 const field=$('#location')
 let pos=null
 $('#sosForm [data-do=gps]').onclick=()=>locate(p=>{
  if(field.isConnected&&modal.open){pos={lat:p.lat,lon:p.lon};field.value=coord(p)}
 })
 field.oninput=()=>pos=null
 bind('#sosForm',async (data,form)=>{
  if(!data.location.trim())throw Error('Enter a building or landmark.')
  if(browserOnly)return saveBrowserDrill(data.name)
  let result
  try{
   result=await api('sos',{...pos,...data})
   if(!/^SOS-[A-F0-9]{10}$/.test(result.id))throw Error('Missing report ID.')
  }catch(err){
   if(err.rejected)throw err
   if(!form.isConnected||!modal.open)return
   popup('Server save unconfirmed','<p>We could not confirm a server report. You can run a separate simulation in this browser. Only the incident type, ID, time and status will be kept.</p>'+action('localDrill','Save browser demo','primary'))
   $('[data-do=localDrill]').onclick=()=>saveBrowserDrill(data.name)
   return
  }
  rememberDrill(result.id)
  if(form.isConnected&&modal.open)popup('Demo report saved','<p>Report <b>'+esc(result.id)+'</b> is in the drill log. No emergency call was placed.</p>'+action('track','Track report','primary'))
  sync()
 })
}
function track(){
 popup('Track demo report','<form id="track"><label>Report ID<input required name="id" maxlength="30" value="'+esc(lastDrill)+'"></label><button class="btn primary" type="submit">Check status</button></form><p id="status" aria-live="polite"></p><div id="progress"></div>')
 const status=$('#status'),progress=$('#progress'),field=$('#track input')
 const clear=()=>{status.textContent='';progress.replaceChildren()}
 field.oninput=clear
 function show(r,local,persisted=true){
  clear()
  status.textContent=r.name+' · '+r.status+' · '+new Date(r.time).toLocaleString()
  if(!local)return
  const next=drillStages[drillStages.indexOf(r.status)+1]
  progress.innerHTML='<p class="sub">Browser simulation only. No responder is involved.'+
   (persisted?'':' This change will be lost on reload.')+'</p>'+
   (next?action('advanceDrill','Simulate next status · '+next,'outline'):'<p>Drill complete.</p>')
  if(next)progress.querySelector('button').onclick=()=>{
   const updated=drills.advance(r.id)
   show(updated.report,true,updated.persisted)
  }
 }
 bind('#track',async data=>{
  clear()
  const id=data.id.trim().toUpperCase()
  if(id.startsWith('DEMO-')){
   const report=drills.find(id)
   if(!report)throw Error('No matching demo in this browser. Use the browser where you saved it.')
   return show(report,true)
  }
  if(!/^SOS-[A-F0-9]{10}$/.test(id))throw Error('Enter a valid demo report ID.')
  if(!online)throw Error('This ID belongs to the server. Check again when the demo reconnects.')
  const r=await api('track',{id})
  if(field.value.trim().toUpperCase()===id)show(r,false)
 })
}
function login(register=false){
 if(!online){
  popup('Browser demo','<p>You can submit and track a demo SOS without signing in. Accounts require a connected server.</p>'+action('sos','SOS simulation','primary')+action('track','Track a report')+(window.APEX_API===null?'':action('retryLogin','Retry connection','link')))
  return
 }
 popup(register?'Create resident account':'Sign in','<form id="login"><label>Email<input name="email" required type="email" autocomplete="email"></label><label>Password<input name="password" required type="password" minlength="8" maxlength="128" autocomplete="'+(register?'new':'current')+'-password"></label><button type="submit" class="btn primary">'+(register?'Create account':'Sign in')+'</button></form>'+action(register?'login':'register',register?'Already registered? Sign in':'Create a resident account','link')+(state.demo?'<p class="sub">Try a local demo role</p><div class="row">'+['resident','responder','admin'].map(role=>action('demo:'+role,role,'outline')).join('')+'</div>':'')+'<p class="sub">Demo only. Use a unique test password.</p>')
 bind('#login',data=>auth(register?'register':'login',data))
}
async function auth(path,data){
 const r=await api(path,data)
 sessionStorage.apexToken=token=r.token
 await sync()
 go('account')
}
$('#account').onclick=()=>state.user?go('account'):login()
function report(p){
 const staff=['admin','responder'].includes(state.user?.role)
 popup(p.name+' · '+p.status,'<p>'+esc(p.location)+'<br>'+esc(p.detail)+'</p><span class="sub">'+esc(p.id)+' · '+new Date(p.time).toLocaleString()+'</span>'+(p.lat!=null?action('focus:'+p.id,'View location'):'')+(staff?'<form id="incident">'+(state.user.role==='admin'?'<label>Responder<select name="assigned"><option value="">Unassigned</option>'+options(state.responders.map(r=>r.email),p.assigned)+'</select></label>':'')+'<label>Status<select name="status">'+options(['Open','Assigned','En route','Resolved'],p.status)+'</select></label><label>Field notes<textarea name="notes" maxlength="400">'+esc(p.notes)+'</textarea></label><button class="btn primary" type="submit">Save progress</button></form>':''))
 if(staff)bind('#incident',async b=>{await api('incident',{...b,id:p.id});modal.close();await sync(true)})
}
function account(){
 const u=state.user
 if(!u){heading('Account');work.insertAdjacentHTML('beforeend',action('login','Sign in','primary'));return}
 const admin=u.role==='admin',resp=u.role==='responder'
 heading(admin?'Control room':resp?'Responder workspace':'My reports',u.email+' · Simulation only')
 const incidents=state.incidents
 work.insertAdjacentHTML('beforeend','<div class="row panel">'+action('refresh','Refresh')+action('track','Track SOS')+(resp?action('availability',u.available?'Available · go off duty':'Off duty · go available','primary'):'')+(admin?action('csv','Export CSV','outline','download'):'')+action('logout','Sign out')+'</div><div class="grid"><section class="card panel stack"><h2>Incidents</h2><p class="sub">'+incidents.length+' reports · '+incidents.filter(i=>i.status!=='Resolved').length+' unresolved</p><div>'+(incidents.map(i=>'<button class="item" data-do="info:'+i.id+'"><span class="copy"><b>'+esc(i.name)+' · '+i.status+'</b><span>'+esc(i.location)+' · '+esc(i.assigned||'Unassigned')+'</span></span>'+icon('next')+'</button>').join('')||empty)+'</div></section>'+(admin?'<section class="card panel stack"><h2>Manage drill data</h2><p class="sub">Responders on duty · '+esc(state.responders.filter(r=>r.available).map(r=>r.email).join(', ')||'None')+'</p>'+['alerts','zones','closures'].map(key=>'<details><summary>'+({alerts:'Alerts',zones:'Facilities',closures:'Road closures'})[key]+' ('+state[key].length+')</summary><div class="list panel">'+action('edit:'+key,'Add new','primary')+state[key].map(item=>action('edit:'+key+':'+item.id,esc(item.name)+' · '+(item.open?'Active':'Inactive'),'result')).join('')+'</div></details>').join('')+'</section>':'')+'</div>')
}
function edit(kind,id){
 const p=state[kind].find(p=>p.id===id)||{open:true,...base,name:''}
 function field(k,label,type='text',attrs=''){return '<label>'+label+'<input type="'+type+'" name="'+k+'" value="'+esc(p[k])+'" required '+attrs+'></label>'}
 popup(id?'Edit record':'New record','<form id="edit">'+field('name','Title','text','maxlength="100"')+'<div class="row">'+field('lat','Latitude','number','step="any"')+field('lon','Longitude','number','step="any"')+'</div>'+(kind==='zones'?'<label>Facility<select name="type">'+options(types,p.type)+'</select></label>'+field('capacity','Capacity','number','min="0"')+'<label><input type="checkbox" name="accessible" '+(p.accessible?'checked':'')+'>Step-free entrance</label>':field('radius','Radius in metres','number','min="10" max="10000"'))+(kind==='alerts'?field('area','Area')+'<label>Severity<select name="level">'+options(['High','Moderate','Advisory'],p.level)+'</select></label>'+field('detail','Details','text','maxlength="400"'):'')+'<label><input type="checkbox" name="open" '+(p.open?'checked':'')+'>Active</label><button class="btn primary" type="submit">Save record</button></form>')
 bind('#edit',async b=>{
  for(const k of ['lat','lon','radius','capacity'])if(k in b)b[k]=+b[k]
  await api('manage',{kind,id,...b});modal.close();await sync(true)
 })
}
function download(name,body){
 const url=URL.createObjectURL(new Blob([body],{type:'text/plain;charset=utf-8'})),a=document.createElement('a')
 a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000)
}
function csv(){
 const fields=['id','name','time','status','assigned']
 const safe=v=>'"'+String(v).replace(/^([\s]*[+=@-])/,"'$1").replaceAll('"','""')+'"'
 download('apex-drill.csv',[fields.join(','),...state.incidents.map(i=>fields.map(k=>safe(k==='time'?new Date(i.time).toISOString():i[k])).join(','))].join('\r\n'))
}
function guide(){
 heading('Preparedness','Choose a situation for practical steps. Follow local authorities and emergency dispatchers.')
 const choices=guides.map(g=>'<button type="button" data-guide="'+g.id+'" aria-controls="article">'+icon(g.icon)+'<span>'+esc(g.title)+'</span>'+icon('next',16)+'</button>').join('')
 work.insertAdjacentHTML('beforeend','<div class="split guide-layout"><aside class="stack"><div class="card guide-menu" role="group" aria-label="Emergency guides">'+choices+'</div><div class="guide-actions stack">'+action('download','Download all six guides','primary','download')+'<a href="tel:112" class="btn outline">Call 112 in India · Real emergency</a></div></aside><article id="article" class="stack" aria-labelledby="guide-title"></article></div>')
 function section(label,ic,entries,kind){
  return '<section class="card panel advice '+kind+'"><h3>'+icon(ic,21)+label+'</h3><ul>'+entries.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ul></section>'
 }
 function showGuide(g){
  sessionStorage.openGuide=g.id
  $$('[data-guide]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.guide===g.id)))
  const steps=[g.first,...g.steps].map(s=>'<li>'+esc(s)+'</li>').join('')
  const gear=g.gear.map(([title,why],i)=>{
   const key='apex-kit-'+g.id+'-'+i
   return '<label><input type="checkbox" data-kit="'+key+'" '+(localStorage.getItem(key)==='1'?'checked':'')+'><span><b>'+esc(title)+'</b><span class="sub">'+esc(why)+'</span></span></label>'
  }).join('')
  const refs=g.sources.map(([label,url])=>'<a class="link" target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+esc(label)+icon('expand',14)+'</a>').join('')
  $('#article').innerHTML='<section class="card panel guide-steps"><h2 id="guide-title">'+icon(g.icon,25)+esc(g.title)+'</h2><ol>'+steps+'</ol></section>'+
   '<div class="do-grid">'+section('Do','check',g.do,'yes')+section('Don’t','x',g.avoid,'no')+'</div>'+
   section('How to help others','users',g.help,'others')+
   '<section class="card panel kit"><div class="row"><h3>'+icon('kit',21)+'Useful equipment</h3><span class="tag open" id="kitCount" role="status"></span></div><p class="sub">Check off supplies you have ready. Never delay leaving to collect equipment.</p>'+gear+'</section>'+
   '<section class="card panel guide-sources"><h3>Sources</h3><div class="row">'+refs+'</div></section>'
  const boxes=$$('[data-kit]')
  function count(){$('#kitCount').textContent=boxes.filter(box=>box.checked).length+' of '+g.gear.length+' ready'}
  boxes.forEach(box=>box.onchange=()=>{localStorage.setItem(box.dataset.kit,box.checked?'1':'0');count()})
  count()
 }
 $$('[data-guide]').forEach(b=>b.onclick=()=>showGuide(guides.find(g=>g.id===b.dataset.guide)))
 showGuide(guides.find(g=>g.id===sessionStorage.openGuide)||guides[0])
}
document.addEventListener('click',async e=>{
 const btn=e.target.closest('[data-do]')
 if(!btn)return
 const [cmd,id,key]=btn.dataset.do.split(':')
 const p=records().find(i=>i.id===id)
 try{
  switch(cmd){
   case 'sos':sos();break
   case 'info':if(p)details(p);break
   case 'track':track();break
   case 'edit':edit(id,key);break
   case 'login':login();break
   case 'retryLogin':await sync();if(online&&modal.open)login();else if(!online)toast('Still in browser mode. You can continue the SOS drill.');break
   case 'register':login(true);break
   case 'demo':await auth('demo',{role:id});break
   case 'close':modal.close();break
   case 'focus':focusPoint=p;go('map');break
   case 'route':
    if(page()==='routes'&&$('#to')&&Array.from($('#to').options).some(o=>o.value===id)){
     modal.close()
     if($('#to').value!==id){
      $('#to').value=id;$('#to').onchange()
      toast('Destination updated. Calculate routes to compare paths.')
     }
     $('#routing').scrollIntoView({block:'nearest'})
    }else{destination=id;go('routes')}
    break
   case 'logout':await api('logout',{});token='';sessionStorage.removeItem('apexToken');await sync();go('home');break
   case 'availability':await api('available',{available:!state.user.available});await sync(true);break
   case 'refresh':await sync(true);break
   case 'csv':csv();break
   case 'help':popup('Help & privacy',loadInfo()+'<p>Apex is a drill simulator for Bengaluru. All locations, capacities, closures and alerts are examples. The blue marker starts at MG Road unless you choose another point.</p><p>GPS is optional. Map tiles use OpenStreetMap. Searches and route requests go to external providers. Browser demo mode keeps the last 20 report IDs, types, times and simulated statuses here. It discards locations and notes and never uploads these reports. Connected reports go to the demo server and are visible to demo staff. Use fictional information only.</p><p>For real emergencies in India, call 112.</p>'+action('track','Track a demo report')+link('guide','Preparedness guide'));break
   case 'download':download('Apex-guide.txt',offlineGuide());break
  }
 }catch(err){toast(err.message)}
})
async function boot(){
 try{Object.assign(state,window.APEX_SAMPLE || await (await fetch('sample.json')).json())}catch{}
 render(false)
 controlsReady=performance.now()
 if(window.APEX_API===null)return
 void sync()
 setInterval(()=>{if(!document.hidden)sync()},15000)
}
boot()
