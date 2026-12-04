import {build} from 'esbuild'
import {readdir,readFile,mkdir,copyFile} from 'node:fs/promises'
import path from 'node:path'
const assets={}
const base=path.resolve('dist/client')
const types={'.css':'text/css','.html':'text/html','.js':'application/javascript','.woff2':'font/woff2','.svg':'image/svg+xml','.json':'application/json','.png':'image/png','.webp':'image/webp'}
async function walk(dir){
  for(const entry of await readdir(dir,{withFileTypes:true})){
    const file=path.join(dir,entry.name)
    if(entry.isDirectory()){await walk(file);continue}
    const mime=types[path.extname(file)]
    if(mime)assets['/'+path.relative(base,file).split(path.sep).join('/')]=[mime,(await readFile(file)).toString('base64')]
  }
}
await walk(base)
await mkdir('dist/server',{recursive:true})
await mkdir('dist/.openai',{recursive:true})
await copyFile('.openai/hosting.json','dist/.openai/hosting.json')
await build({stdin:{contents:`import {api} from './server/api';const assets=${JSON.stringify(assets)};
export default {async fetch(req,env){const p=new URL(req.url).pathname;if(p.startsWith('/api/'))return api(req,env,req.headers.get('cf-connecting-ip')||'shared');
const a=assets[['/','/forest','/weather','/sound','/music'].includes(p.replace(/\\/$/,'')||'/')?'/index.html':p];if(!a)return new Response('Not found',{status:404});
const bytes=Uint8Array.from(atob(a[1]),c=>c.charCodeAt(0));return new Response(req.method==='HEAD'?null:bytes,{headers:{'content-type':a[0],'cache-control':p.startsWith('/assets/')?'public,max-age=31536000,immutable':'no-cache','x-content-type-options':'nosniff'}})}}`,resolveDir:process.cwd(),loader:'js'},bundle:true,format:'esm',target:'es2022',outfile:'dist/server/index.js',minify:true})
