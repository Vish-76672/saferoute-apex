import {icon} from './icons.js'
export const base={lat:12.9756,lon:77.6066,name:'MG Road Metro Plaza'}
const center={lat:12.977,lon:77.602}
const rad=Math.PI/180
const size=z=>256*2**z
function project(p,z){
 const k=size(z)
 return [(p.lon+180)/360*k,(1-Math.asinh(Math.tan(p.lat*rad))/Math.PI)/2*k]
}
function invert(x,y,z){
 const k=size(z)
 return {lon:Math.max(-180,Math.min(180,x/k*360-180)),lat:Math.atan(Math.sinh(Math.PI*(1-2*y/k)))/rad}
}
export function distance(a,b){
 const x=(a.lon-b.lon)*Math.cos((a.lat+b.lat)/2*rad),y=a.lat-b.lat
 return Math.hypot(x,y)*111200
}
export function lineDistance(line,point){
 let closest=Infinity
 const k=111200*Math.cos(point.lat*rad)
 const xy=([lon,lat])=>[(lon-point.lon)*k,(lat-point.lat)*111200]
 for(let i=1;i<line.length;i++){
  const [x,y]=xy(line[i-1]),[u,v]=xy(line[i]),a=u-x,b=v-y
  const t=Math.max(0,Math.min(1,-(x*a+y*b)/(a*a+b*b||1)))
  closest=Math.min(closest,Math.hypot(x+t*a,y+t*b))
 }
 return closest
}
export function intersects(line,point){
 return lineDistance(line,point)<=point.radius
}
export function routePoints(data,start,end,accessible,focus){
 const others=data.zones.filter(p=>p.open&&p.id!==end?.id&&distance(start,p)>5&&(!accessible||p.accessible))
 const warnings=[...data.closures,...data.alerts].filter(p=>p.open)
 return {others,items:[...(focus?[]:others),...warnings,...(end?.open?[end]:[])]}
}
// dx and dy measure the pointer offset from the viewport centre in CSS pixels.
export function zoomAround(pos,from,to,dx,dy){
 const [x,y]=project(pos,from),scale=2**(to-from)
 return invert((x+dx)*scale-dx,(y+dy)*scale-dy,to)
}
export function map(el,opts){
 const compact=el.id==='preview'
 const root=document.createElement('div')
 root.className='map'; if(!compact)root.id='bigmap'
 el.replaceChildren(root)
 root.innerHTML='<div class="layer"></div><div class="tiles"></div><svg class="geometry" width="100%" height="100%"></svg><div class="markers"></div><div class="maptools"><button title="Zoom in">'+icon('plus')+'</button><button title="Zoom out">'+icon('minus')+'</button><button title="Recenter">'+icon('locate')+'</button></div><div class="mapnote"></div>'
 const [layer,tiles,geo,markers,tools,note]=root.children
 const sketch=new Image()
 sketch.alt=''
 sketch.src='assets/overview.svg'
 layer.append(sketch)
 let pos=opts.center||center,z=opts.zoom||14,drag=null,frame=0,items=opts.items,route=opts.route,origin=opts.origin||base
 let lastWidth=0,lastHeight=0
 const observer=new ResizeObserver(()=>{
  if(root.clientWidth!==lastWidth||root.clientHeight!==lastHeight)draw()
 });observer.observe(root)
 const xy=p=>{const [a,b]=project(p,z),[x,y]=project(pos,z);return [Math.round(a-x+root.clientWidth/2),Math.round(b-y+root.clientHeight/2)]}
 function draw(){
  const w=root.clientWidth,h=root.clientHeight
  if(!w)return
  lastWidth=w;lastHeight=h
  const [px,py]=project(pos,z),left=px-w/2,top=py-h/2
  const [cx,cy]=xy(center),scale=2**(z-14)
  sketch.style.cssText='left:'+(cx-700*scale)+'px;top:'+(cy-450*scale)+'px;width:'+1400*scale+'px'
  if(!compact){
   const old=new Map([...tiles.children].map(t=>[t.dataset.key,t]))
   const status=()=>{
    const missing=[...tiles.children].some(t=>!t.naturalWidth)
    note.innerHTML=(missing?'Demo sketch · ':'')+'© <a target="_blank" rel="noopener" href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> · <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener">Fix the map</a>'
   }
   for(let i=Math.floor(left/256);i<Math.ceil((left+w)/256);i++)
    for(let j=Math.floor(top/256);j<Math.ceil((top+h)/256);j++){
     if(i<0||j<0||i>=2**z||j>=2**z)continue
     const key=z+'/'+i+'/'+j
     let img=old.get(key)
     if(!img){
      img=new Image(256,256);img.alt='';img.dataset.key=key
      img.onload=status;img.onerror=()=>{img.hidden=true;status()}
      img.src='https://tile.openstreetmap.org/'+key+'.png';tiles.append(img)
     }
     old.delete(key);img.style.left=Math.round(i*256-left)+'px';img.style.top=Math.round(j*256-top)+'px'
    }
   old.forEach(t=>t.remove());status()
  }else note.textContent='Illustrative map · Demo'
  geo.innerHTML='';markers.replaceChildren()
  for(const p of items){
   const [x,y]=xy(p)
   if(p.radius){
    const radius=p.radius*size(z)/(40075000*Math.cos(rad*p.lat))
    geo.innerHTML+='<circle cx="'+x+'" cy="'+y+'" r="'+radius+'" fill="#ff704a26" stroke="#ea5b40" stroke-dasharray="5 4"/>'
   }
   if(x<0||x>w||y<0||y>h+34)continue
   const medical=['Hospital','First aid'].includes(p.type)
   const symbol=p.icon||(p.radius?'cone':p.status?'siren':medical?'cross':p.type==='Exit'?'exit':p.type==='Assembly point'?'users':'shield')
   const color=p.radius?'#ed752c':p.status||medical?'#eb454a':p.type==='Exit'?'#1674d1':'#008775'
   const btn=document.createElement('button')
   const chosen=opts.destination===p.id
   btn.className='pin'+(chosen?' destination-pin':opts.destination&&p.type?' other-pin':'')
   btn.title=(chosen?'Destination · ':'')+p.name
   btn.setAttribute('aria-label',btn.title)
   btn.style.cssText='left:'+x+'px;top:'+y+'px;--color:'+color
   btn.innerHTML=icon(chosen?'flag':symbol,chosen?22:18);btn.onclick=()=>opts.select(p)
   markers.append(btn)
  }
  if(route?.length){
   const points=route.map(([lon,lat])=>xy({lat,lon}).join(',')).join(' ')
   geo.innerHTML+='<polyline points="'+points+'" fill="none" stroke="white" stroke-width="10"/><polyline points="'+points+'" fill="none" stroke="#007566" stroke-linejoin="round" stroke-width="6"/>'
  }
  const [x,y]=xy(origin)
  const dot=document.createElement('div');dot.className='you';dot.style.cssText='left:'+x+'px;top:'+y+'px';markers.append(dot)
 }
 const cap=level=>Math.max(compact?13:3,Math.min(compact?16:18,level))
 function go(p,zoom=z){pos=p;z=cap(zoom);draw()}
 let delta=0,lastWheel=-Infinity,lastStep=-Infinity
 function wheel(e){
  // Leave browser accessibility zoom and horizontal scroll gestures alone.
  if(e.ctrlKey||e.metaKey||!e.deltaY||Math.abs(e.deltaX)>Math.abs(e.deltaY)||drag)return
  const next=cap(z-Math.sign(e.deltaY))
  if(next===z)return
  e.preventDefault()
  const now=performance.now()
  if(now-lastWheel>180||Math.sign(delta)!==Math.sign(e.deltaY))delta=0
  lastWheel=now
  delta+=e.deltaY*(e.deltaMode===1?32:e.deltaMode===2?root.clientHeight:1)
  if(Math.abs(delta)<36||now-lastStep<80)return
  lastStep=now;delta=0
  const r=root.getBoundingClientRect()
  go(zoomAround(pos,z,next,e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2),next)
 }
 root.addEventListener('wheel',wheel,{passive:false})
 tools.children[0].onclick=()=>go(pos,z+1)
 tools.children[1].onclick=()=>go(pos,z-1)
 tools.children[2].onclick=()=>go(origin,15)
 const touches=new Map()
 let pinch=null
 const gap=()=>{const [a,b]=touches.values();return Math.hypot(a.x-b.x,a.y-b.y)}
 root.onpointerdown=e=>{
  if(e.target.closest('button,a'))return
  root.setPointerCapture(e.pointerId)
  if(e.pointerType==='touch'){
   touches.set(e.pointerId,{x:e.clientX,y:e.clientY})
   if(touches.size>=2){pinch=gap();drag=null;return}
  }
  drag={x:e.clientX,y:e.clientY,at:project(pos,z)}
 }
 root.onpointermove=e=>{
  if(touches.has(e.pointerId))touches.set(e.pointerId,{x:e.clientX,y:e.clientY})
  if(pinch&&touches.size>=2){
   const d=gap()
   if(d>pinch*1.38||d<pinch*.72){
    const [a,b]=touches.values(),r=root.getBoundingClientRect(),next=cap(z+(d>pinch?1:-1))
    go(zoomAround(pos,z,next,(a.x+b.x-r.width)/2-r.left,(a.y+b.y-r.height)/2-r.top),next)
    pinch=d
   }
   return
  }
  if(!drag)return
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y
  if(Math.abs(dx)+Math.abs(dy)<5)return
  drag.moved=true
  if(compact)return
  pos=invert(drag.at[0]-dx,drag.at[1]-dy,z)
  cancelAnimationFrame(frame);frame=requestAnimationFrame(draw)
 }
 root.onpointercancel=e=>{touches.delete(e.pointerId);drag=null;pinch=null}
 root.onpointerup=e=>{
  touches.delete(e.pointerId)
  if(pinch!==null){if(touches.size<2)pinch=null;drag=null;return}
  if(compact&&drag&&!drag.moved)location.hash='map'
  if(drag&&!drag.moved&&opts.pick){
   const r=root.getBoundingClientRect()
   opts.pick(invert(drag.at[0]+e.clientX-r.left-r.width/2,drag.at[1]+e.clientY-r.top-r.height/2,z))
  }
  drag=null
 }
 draw()
 function fit(points){
  const xs=points.map(q=>q[0]),ys=points.map(q=>q[1])
  const mid={lon:(Math.max(...xs)+Math.min(...xs))/2,lat:(Math.max(...ys)+Math.min(...ys))/2}
  let zoom=17
  while(zoom>3){
   const [x,y]=project(mid,zoom)
   if(points.every(([lon,lat])=>{const [a,b]=project({lon,lat},zoom);return Math.abs(a-x)<root.clientWidth*.39&&Math.abs(b-y)<Math.min(root.clientHeight*.38,root.clientHeight/2-55)}))break
   zoom--
  }
  go(mid,zoom)
 }
 return {go,fit,update(a){items=a;draw()},line(points,p){
  route=points;origin=p
  fit([...points,[p.lon,p.lat],...items.filter(i=>i.id===opts.destination).map(i=>[i.lon,i.lat])])
 },destroy(){observer.disconnect();cancelAnimationFrame(frame);root.removeEventListener('wheel',wheel)}}
}
