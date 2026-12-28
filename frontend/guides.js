// Both the on-screen guide and the offline copy use the same reviewed text.
const redCross='https://www.redcross.org/get-help/how-to-prepare-for-emergencies/'
const hazards=redCross+'types-of-emergencies/'
const supplies=['Emergency supplies',redCross+'survival-kit-supplies.html']
const aidKit=['First aid kit',redCross+'anatomy-of-a-first-aid-kit.html']
const callIndia=['India emergency numbers','https://www.india.gov.in/directory/helpline']
const evacuationKit=['Evacuation supplies','https://www.redcross.org/about-us/news-and-events/news/2025/do-you-know-how-to-get-ready-in-case-you-have-to-evacuate.html']
export const guides=[
 {
  id:'flood',title:'Flooding',icon:'rain',
  first:'Move to higher ground while a dry route is still open.',
  steps:['Follow evacuation orders and check local warnings before leaving.','If water covers the road, turn back. If trapped, call 112 and give your exact location.'],
  do:['Use a battery torch during a power cut.','Wait for the authorities to confirm that you can return.'],
  avoid:['Never wade, swim or drive through floodwater, even if it looks shallow.','Stay away from fallen power lines and wet electrical equipment.'],
  help:['Warn neighbours about rising water from a dry place. Keep children away from flooded drains.','If someone is stranded, give rescuers their location and a landmark. Stay out of the water.'],
  gear:[['Battery radio','Receive local warnings during power cuts.'],['Torch and spare batteries','Light a dry exit without an open flame.'],['Sealed drinking water','Keep a clean supply if water sources are contaminated.']],
  sources:[['Flood safety',hazards+'flood.html'],supplies,callIndia]
 },
 {
  id:'fire',title:'Building fire',icon:'fire',
  first:'Warn people as you leave. Stay outside and call 112 from safety.',
  steps:['Take a clear stairway. If smoke blocks your route or a door feels hot, use another exit. Stay low under smoke if you must pass through it.','If every exit is blocked, close the door, call 112 with your floor and room, and signal from a window.'],
  do:['Close doors behind you if you can do so safely.','Meet outside at your agreed assembly point.'],
  avoid:['Avoid lifts and never open a hot door.','Do not stop for belongings or go back inside for anyone.'],
  help:['Shout a warning as you leave. Once outside, check who is missing.','Tell firefighters the last known location of anyone still inside, including people who need help moving.'],
  gear:[['Smoke alarms','Give early warning. Test them regularly.'],['Torch or bright cloth','Signal your location from a window if trapped.'],['Printed escape plan','Practise two ways out of each room where possible.']],
  sources:[['Fire escape',hazards+'fire/if-a-fire-starts.html'],['Smoke alarms','https://www.redcross.org/sound-the-alarm.html'],callIndia]
 },
 {
  id:'quake',title:'Earthquake',icon:'quake',
  first:'Drop, cover your head and neck, and hold on until the shaking stops.',
  steps:['Indoors, take cover under a sturdy table nearby. If there is no cover, protect your head and neck with your arms away from glass.','Outdoors, stay outside in an open area away from buildings and power lines. Be ready to take cover again during aftershocks.'],
  do:['If using a wheelchair, lock the wheels and protect your head and neck.','If trapped, tap a solid surface or use a whistle to signal.'],
  avoid:['Do not run outside while the building is shaking.','Stay away from windows and furniture that could fall.'],
  help:['Call out instructions so others can take cover without crossing the room.','After shaking stops, check for injuries if the area is safe. Report anyone trapped to 112.'],
  gear:[['Sturdy shoes','Protect feet from broken glass after shaking stops.'],['Whistle','Signal if trapped under debris.'],['Furniture straps','Secure tall furniture before an earthquake.']],
  sources:[['CDC earthquake guidance','https://www.cdc.gov/earthquakes/safety/stay-safe-during-an-earthquake.html'],['Earthquake supplies',hazards+'earthquake.html'],callIndia]
 },
 {
  id:'evacuation',title:'Evacuation planning',icon:'route',
  first:'Agree on two meeting places and practise how to reach them.',
  steps:['Choose one meeting place near home and another outside your neighbourhood. Agree on a contact outside the affected area.','Practise a backup route. During an evacuation, follow official directions and bring your ready bag only if it is safe to do so.'],
  do:['Keep essential medicines and a contact list accessible.','Plan transport, accessible exits and help for pets ahead of time.'],
  avoid:['Do not delay departure to gather supplies.','Never treat a demo pin or a suggested route as official clearance.'],
  help:['Ask each person what help they need. Arrange a backup helper and accessible transport in advance.','At the meeting point, account for everyone. Tell responders who is missing and where they were last seen.'],
  gear:[['Lightweight go bag','Pack drinking water, ready-to-eat food and essentials.'],['Power bank and chargers','Keep phones and necessary devices powered.'],['Document pouch','Carry contact details, copies of IDs and your medicine list.']],
  sources:[['Household plan',redCross+'make-a-plan.html'],evacuationKit,supplies]
 },
 {
  id:'medical',title:'Medical emergency',icon:'cross',
  first:'Check for danger before approaching. Call 112 for a life-threatening emergency.',
  steps:['Check whether the person responds and is breathing normally. Look for severe bleeding. Tell the dispatcher exactly what you see.','If the person is unresponsive and not breathing normally or only gasping, start CPR promptly. Follow dispatcher instructions and use an AED as soon as one is available.'],
  do:['Ask for consent if the person is alert. Use gloves if available.','Keep checking breathing and responsiveness until help arrives.'],
  avoid:['Do not delay the emergency call while looking for equipment.','Avoid moving anyone with a suspected spinal injury unless there is immediate danger or lifesaving care requires it.'],
  help:['Ask one person to call 112 on speaker and another to bring an automated external defibrillator (AED).','Send someone to meet the ambulance. Share any changes in breathing or responsiveness with the dispatcher.'],
  gear:[['Disposable non-latex gloves','Reduce contact with blood or body fluids.'],['AED','For suspected cardiac arrest, switch it on and follow its prompts.'],['First aid kit','Keep clean dressings and gauze available for bleeding.']],
  sources:[['First aid steps','https://www.redcross.org/take-a-class/first-aid/performing-first-aid/first-aid-steps'],['Using an AED','https://shop.redcross.org/take-a-class/resources/articles/who-can-use-aeds'],aidKit,callIndia]
 },
 {
  id:'crash',title:'Road accident',icon:'car',
  first:'Stay out of moving traffic. Call 112 from a protected location.',
  steps:['Report the road, direction of travel, nearest landmark and number of vehicles involved.','Tell the dispatcher about anyone trapped, unresponsive, bleeding heavily or struggling to breathe. Mention fire or leaking fuel.'],
  do:['Use your vehicle’s hazard lights if safe.','Watch for approaching traffic, broken glass and fuel spills.'],
  avoid:['Do not move injured people unless there is immediate danger or lifesaving care requires it.','Leave helmets in place unless removal is essential for lifesaving care. Never give injured people food or drink.'],
  help:['Ask bystanders to stay clear and keep emergency access open.','If safe to approach, reassure injured people and keep them warm. Follow dispatcher instructions.'],
  gear:[['Hazard lights','Warn approaching drivers from your vehicle.'],['Emergency blanket','Keep an injured person warm without moving them.'],['Disposable gloves','Reduce exposure to blood during first aid.']],
  sources:[['Roadside first aid','https://www.gov.uk/guidance/the-highway-code/annex-7-first-aid-on-the-road'],aidKit,callIndia]
 }
]
export function offlineGuide(){
 const header='APEX  /  PREPAREDNESS\nIndia emergency number 112\nFollow local authorities and emergency dispatchers. Demo maps and SOS reports cannot dispatch help.\nPrepare supplies in advance. Never delay evacuation to collect equipment.'
 const bullets=items=>items.map(s=>'- '+s).join('\n')
 return [header,...guides.map(g=>[
  g.title.toUpperCase(),[g.first,...g.steps].map((s,i)=>(i+1)+'. '+s).join('\n'),
  'DO\n'+bullets(g.do),'DON’T\n'+bullets(g.avoid),'HELP OTHERS\n'+bullets(g.help),
  'USEFUL EQUIPMENT\n'+g.gear.map(([name,use])=>'[ ] '+name+' — '+use).join('\n'),
  'SOURCES\n'+g.sources.map(([name,url])=>name+'  '+url).join('\n')
 ].join('\n\n'))].join('\n\n----------------------------------------\n\n')
}
