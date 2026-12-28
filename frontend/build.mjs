import {cpSync, mkdirSync, writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {bundle} from './bundle.mjs'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const url=process.env.API_URL?.trim()
if (url){
 const target=new URL(url)
 if(target.protocol!=='https:'||target.origin!==url.replace(/\/$/,''))throw Error('API_URL must be an HTTPS origin without a path')
}
if(process.env.VERCEL && !url)throw Error('Set API_URL to the Render HTTPS origin, then rebuild.')
mkdirSync('dist',{recursive:true})
for(const item of ['index.html','style.css','map.js','guides.js','app.js','icons.js','assets','sample.json','config.js']){
 cpSync(item,'dist/'+item,{recursive:true})
}
if(url)writeFileSync('dist/config.js','window.APEX_API = '+JSON.stringify(new URL(url).origin)+';\n')
writeFileSync('dist/index.html',bundle(url?'window.APEX_API = '+JSON.stringify(new URL(url).origin)+';':undefined))
console.log('Apex static files ready in frontend/dist')
