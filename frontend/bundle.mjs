import {readFileSync} from 'node:fs'

const read=name=>readFileSync(new URL(name,import.meta.url))
const source=name=>read(name).toString('utf8')
const uri=(name,type)=>'data:image/'+type+';base64,'+read('assets/'+name).toString('base64')

// Only repository assets go in this document. Account and incident data stay in the API.
export function bundle(config=source('config.js')){
 const modules=['icons.js','map.js','guides.js','drills.js','app.js'].map(name=>source(name)
  .replace(/^import \{[^}]+\} from '\.\/(?:icons|map|guides|drills)\.js'\s*$/gm,'')
  .replace(/^export (?=const |function )/gm,''))
 const seed=JSON.stringify(JSON.parse(source('sample.json'))).replaceAll('<','\\u003c')
 const code=[config,'window.APEX_SAMPLE='+seed,...modules].join('\n;\n')
  .replaceAll('assets/overview.svg',uri('overview.svg','svg+xml'))
 if(/<\/script/i.test(code))throw Error('Unexpected closing script in Apex source')
 return source('index.html')
  .replaceAll('assets/logo.svg',uri('logo.svg','svg+xml'))
  .replace('assets/city.webp',uri('city.webp','webp'))
  .replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+source('style.css')+'</style>')
  .replace('<script defer src="config.js"></script><script type="module" src="app.js"></script>',()=>'<script type="module">\n'+code+'\n</script>')
}
