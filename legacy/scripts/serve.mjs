import http from 'node:http'
import {Readable} from 'node:stream'
import {pipeline} from 'node:stream/promises'
import worker from '../dist/server/index.js'
const port=Number(process.env.PORT??4000)
const server=http.createServer(async(req,res)=>{
  try{
    const ip=process.env.RAILWAY_ENVIRONMENT_ID?String(req.headers['x-real-ip']??'unknown'):req.socket.remoteAddress
    const request=new Request(new URL(req.url,'http://localhost'),{method:req.method,headers:{accept:req.headers.accept??'*/*','cf-connecting-ip':ip}})
    const response=await worker.fetch(request,{COINGECKO_API_KEY:process.env.COINGECKO_API_KEY?.trim(),HELIUS_API_KEY:process.env.HELIUS_API_KEY?.trim()})
    res.writeHead(response.status,Object.fromEntries(response.headers))
    if(response.body)await pipeline(Readable.fromWeb(response.body),res)
    else res.end()
  }catch{if(!res.headersSent)res.writeHead(502);res.end()}
})
server.listen(port,process.env.RAILWAY_ENVIRONMENT_ID?'0.0.0.0':'127.0.0.1',()=>console.log('Wallet Portrait listening on port '+port))
