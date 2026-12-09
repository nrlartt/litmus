import {insights} from '../core/insights'
import {isAddress} from '../core/address'
import {POLICY} from '../core/config'
import {ApiError,randomActive,wallet,type Env} from './wallet'
import {market} from './market'
const cache=new Map<string,{until:number;value:Awaited<ReturnType<typeof wallet>>}>()
const limits=new Map<string,{until:number;count:number}>()
function allowed(ip:string){
  const now=Date.now()
  let bucket=limits.get(ip)
  if(!bucket||bucket.until<=now){
    for(const [id,b] of limits)if(b.until<=now)limits.delete(id)
    if(limits.size>=5000)return false
    limits.set(ip,bucket={count:0,until:now+60_000})
  }
  return ++bucket.count<=POLICY.perMinute
}
const error=(e:unknown)=>e instanceof ApiError?e:new ApiError('upstream',502)
export async function api(request:Request,env:Env,ip:string){
  const url=new URL(request.url)
  if(request.method!=='GET')return Response.json({error:'method'},{status:405,headers:{Allow:'GET'}})
  if(!['/api/wallet','/api/active','/api/market'].includes(url.pathname))return Response.json({error:'missing'},{status:404})
  if(!allowed(ip))return Response.json({error:'rate'},{status:429,headers:{'Retry-After':'60'}})
  try{
    if(url.pathname==='/api/market')return Response.json(await market(env),{headers:{'Cache-Control':'public, max-age=60, s-maxage=600'}})
    if(url.pathname==='/api/active')return Response.json({address:await randomActive(env)})
    const address=(url.searchParams.get('address')??'').trim()
    if(!isAddress(address))throw new ApiError('address',400)
    const run=async(progress:(s:string)=>void)=>{
      const saved=cache.get(address)
      if(saved&&saved.until>Date.now())return {profile:saved.value,insights:insights(saved.value),cached:true}
      const profile=await wallet(address,env,progress)
      if(cache.size>=100)cache.delete(cache.keys().next().value!)
      cache.set(address,{value:profile,until:Date.now()+POLICY.cacheMs})
      return {profile,insights:insights(profile),cached:false}
    }
    const headers={'Cache-Control':'no-store'}
    if(!request.headers.get('accept')?.includes('application/x-ndjson'))return Response.json(await run(()=>{}),{headers})
    const encoder=new TextEncoder()
    return new Response(new ReadableStream({async start(controller){
      const send=(msg:unknown)=>controller.enqueue(encoder.encode(JSON.stringify(msg)+'\n'))
      try{send({phase:'reading'});const result=await run(phase=>send({phase}));send({phase:'building'});send(result)}
      catch(e){send({error:error(e).code})}finally{controller.close()}
    }}),{headers:{...headers,'Content-Type':'application/x-ndjson'}})
  }catch(e){const failure=error(e);return Response.json({error:failure.code},{status:failure.http})}
}
