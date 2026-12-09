import {defineConfig,loadEnv} from 'vite'
import {api} from './server/api'
export default defineConfig(({mode})=>({
  build:{outDir:'dist/client',target:'es2022'},
  plugins:[{name:'local-wallet-api',configureServer(server){
    const env=loadEnv(mode,process.cwd(),'')
    server.middlewares.use(async(req,res,next)=>{
      if(!req.url?.startsWith('/api/'))return next()
      try{
        const response=await api(new Request(new URL(req.url,'http://localhost'),{method:req.method,headers:{Accept:req.headers.accept??'application/json'}}),env,req.socket.remoteAddress??'local')
        res.writeHead(response.status,Object.fromEntries(response.headers))
        if(response.body){const reader=response.body.getReader();for(;;){const {done,value}=await reader.read();if(done)break;res.write(value)}}
        res.end()
      }catch{res.statusCode=502;res.end('{"error":"upstream"}')}
    })
  }}]
}))
