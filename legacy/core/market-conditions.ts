import {marketReplay,type ReplayHour} from './market-replay'
import type {MarketData,Tree} from './market'
import {POLICY} from './config'

export function periodStats(slots:(ReplayHour|null)[]){
  const rows=slots.filter((r):r is ReplayHour=>!!r),complete=rows.length===slots.length&&rows.length>0
  const mean=rows.length?rows.reduce((s,r)=>s+r.change,0)/rows.length:null
  const volatility=complete&&rows.length>1?Math.sqrt(rows.reduce((s,r)=>s+(r.change-mean!)**2,0)/(rows.length-1)):null
  return {observed:rows.length,expected:slots.length,complete,
    move:complete?(rows.at(-1)!.close/rows[0].open-1)*100:null,
    volume:complete?rows.reduce((s,r)=>s+r.volume,0):null,volatility,
    largest:complete?rows.reduce((best,r)=>Math.abs(r.change)>Math.abs(best.change)?r:best,rows[0]):null}
}
export function marketConditions(market:MarketData,hours:6|12){
  const replay=marketReplay(market),current=periodStats(replay.slots.slice(-hours)),previous=periodStats(replay.slots.slice(-2*hours,-hours))
  const volumeChange=current.volume!==null&&previous.volume!==null&&previous.volume>0?(current.volume/previous.volume-1)*100:null
  const volatilityChange=current.volatility!==null&&previous.volatility!==null?current.volatility-previous.volatility:null
  return {replay,hours,current,previous,volumeChange,volatilityChange,start:replay.end-hours*3600,previousStart:replay.end-hours*7200,end:replay.end}
}
const measured=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)&&n>=0
export function liquidityCohort(market:MarketData){
  const tokens=new Map<string,Tree>()
  for(const t of market.trees)if(Number.isFinite(t.created)&&t.created<=market.asOf&&t.created>=market.asOf-30*86400)tokens.set(t.mint,t)
  const rows=[...tokens.values()]
  const count=(trees:Tree[])=>{
    const values=trees.map(t=>t.liquidity).filter(measured).sort((a,b)=>a-b),known=values.length
    const low=values.filter(v=>v<POLICY.deadLiquidity).length,thin=values.filter(v=>v>=POLICY.deadLiquidity&&v<POLICY.thinLiquidity).length
    return {total:trees.length,known,unknown:trees.length-known,low,thin,liquid:known-low-thin,
      lowShare:known?100*low/known:null,median:known?(values[Math.floor((known-1)/2)]+values[Math.floor(known/2)])/2:null}
  }
  return {...count(rows),venues:[...new Set(rows.map(t=>t.venue))].map(venue=>({venue,...count(rows.filter(t=>t.venue===venue))})).sort((a,b)=>b.total-a.total)}
}
