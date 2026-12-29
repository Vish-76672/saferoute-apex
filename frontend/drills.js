// Only a simulation receipt stays in this browser. Never queue an SOS for upload.
export const drillStages=['Open','Assigned','En route','Resolved']
export function browserDrills(storage){
 const key='apex.demo.receipts.v1'
 let rows=[]
 try{
  const saved=JSON.parse(storage.getItem(key))
  if(Array.isArray(saved))rows=saved.filter(r=>/^DEMO-[A-F0-9]{12}$/.test(r?.id)&&
   typeof r.name==='string'&&Number.isFinite(r.time)&&drillStages.includes(r.status)).slice(0,20)
 }catch{}
 function persist(){
  try{storage.setItem(key,JSON.stringify(rows));return true}
  catch{return false}
 }
 const find=id=>rows.find(r=>r.id===id)
 return {
  find,
  latest:()=>rows[0]?.id,
  create(name){
   const id='DEMO-'+crypto.randomUUID().replaceAll('-','').slice(0,12).toUpperCase()
   const report={id,name,time:Date.now(),status:drillStages[0]}
   rows=[report,...rows.slice(0,19)]
   return {report,persisted:persist()}
  },
  advance(id){
   const report=find(id)
   if(!report)throw Error('No matching demo in this browser.')
   const next=drillStages[drillStages.indexOf(report.status)+1]
   if(next)report.status=next
   return {report,persisted:persist()}
  }
 }
}
