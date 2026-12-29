import {cpSync, mkdirSync, writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {bundle} from './bundle.mjs'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const url=process.env.API_URL?.trim()
if (url){
 const target=new URL(url)
 if(target.protocol!=='https:'||target.origin!==url.replace(/\/$/,''))throw Error('API_URL must be an HTTPS origin without a path')
}
// A static deployment can run the browser-only drill without a Render service.
const config=url?'window.APEX_API = '+JSON.stringify(new URL(url).origin)+';':
 process.env.VERCEL?'window.APEX_API = null;':undefined
mkdirSync('dist',{recursive:true})
for(const item of ['index.html','style.css','map.js','guides.js','drills.js','app.js','icons.js','assets','sample.json','config.js']){
 cpSync(item,'dist/'+item,{recursive:true})
}
if(config)writeFileSync('dist/config.js',config+'\n')
writeFileSync('dist/index.html',bundle(config))
console.log('Apex static files ready in frontend/dist')
