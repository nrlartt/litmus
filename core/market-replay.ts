import type {MarketData,Hour} from './market'
import {HOUR} from './market'

export type ReplayHour=Hour&{change:number;volumeRatio:number|null;relativeVolume:number}
export function marketReplay(data:MarketData){
  const end=Math.floor(data.asOf/HOUR)*HOUR,start=end-24*HOUR
  const map=new Map(data.hourly.filter(r=>[r.at,r.open,r.close,r.volume].every(Number.isFinite)&&r.at>=start&&r.at<end&&r.at%HOUR===0&&r.open>0&&r.close>0&&r.volume>=0).map(r=>[r.at,r]))
  const sorted=[...map.values()].sort((a,b)=>a.at-b.at),volumes=sorted.map(r=>r.volume).sort((a,b)=>a-b)
  const median=volumes.length?(volumes[Math.floor((volumes.length-1)/2)]+volumes[Math.floor(volumes.length/2)])/2:0,maxVolume=Math.max(0,...volumes)
  const slots=Array.from({length:24},(_,i)=>{const row=map.get(start+i*HOUR);return row?{...row,change:(row.close/row.open-1)*100,volumeRatio:median>0?row.volume/median:null,relativeVolume:maxVolume?row.volume/maxVolume:0}:null})
  const rows=slots.filter((r):r is ReplayHour=>!!r)
  const best=(compare:(a:ReplayHour,b:ReplayHour)=>number,filter:(r:ReplayHour)=>boolean=()=>true)=>[...rows].filter(filter).sort(compare)[0]??null
  return {start,end,slots,rows,median,volume:rows.reduce((sum,r)=>sum+r.volume,0),move:rows.length?(rows.at(-1)!.close/rows[0].open-1)*100:null,
    rise:best((a,b)=>b.change-a.change,r=>r.change>0),fall:best((a,b)=>a.change-b.change,r=>r.change<0),busiest:best((a,b)=>b.volume-a.volume),largest:best((a,b)=>Math.abs(b.change)-Math.abs(a.change))}
}
export type MarketReplay=ReturnType<typeof marketReplay>
export function replayCsv(replay:MarketReplay){
  return ['hour_start_utc,observed,open_usd,close_usd,return_pct,volume_usd,volume_vs_observed_median',...replay.slots.map((r,i)=>[new Date((replay.start+i*HOUR)*1000).toISOString(),!!r,r?.open??'',r?.close??'',r?.change??'',r?.volume??'',r?.volumeRatio??''].join(','))].join('\r\n')
}
