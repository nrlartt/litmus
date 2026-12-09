import { POLICY } from './config'
import type { Insight, Num, WalletProfile } from './types'
export function num(x:unknown):Num {
  if(typeof x !== 'number' && (typeof x !== 'string' || !x.trim())) return null
  const n=Number(x)
  return Number.isFinite(n)?n:null
}
export function status(liquidity:Num,price:Num,peak:Num){
  if((liquidity!==null && liquidity<POLICY.deadLiquidity)||(price!==null && peak!==null && peak>0 && (peak-price)/peak>POLICY.deadDrawdown)) return 'dead'
  if(liquidity===null) return 'unknown'
  return liquidity<POLICY.thinLiquidity?'thin':'alive'
}
export const usd=(n:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:n===0||Math.abs(n)>=100?0:2}).format(n)
const line=(value:Insight['value'],en:string,tr:string,source:string):Insight=>({value,en,tr,source})
export function insights(p:WalletProfile){
  const venue=p.sample?'Sample ledger':p.source
  const market=p.sample?venue:'CoinGecko API'
  const holdings=p.holdings.slice(0,POLICY.maxTokens).map(h=>({...h,value:h.price!==null && h.amount!==null?h.amount*h.price:null,status:status(h.liquidity,h.price,h.peak)}))
  const priced=holdings.filter(h=>h.value!==null)
  const total=priced.reduce((s,h)=>s+h.value!,0)
  const mix=total>0 && p.ranked ? 100*priced.reduce((s,h)=>s+(h.blue?h.value!:0),0)/total:null
  const ageDays=p.firstActivityAt===null?null:Math.max(0,Math.floor((p.asOf-p.firstActivityAt)/86400))
  const date=p.firstActivityAt===null?'':new Date(p.firstActivityAt*1000).toISOString().slice(0,10)
  const gain=(t:typeof p.trades[number])=>(t.exitPrice-t.entryPrice)*t.amount
  const trades=p.trades.filter(t=>t.entryPrice>0 && t.amount>0 && t.exitAt>=t.entryAt)
  const best=trades.filter(t=>gain(t)>0).sort((a,b)=>gain(b)-gain(a))[0]??null
  const days=trades.map(t=>(t.exitAt-t.entryAt)/86400).sort((a,b)=>a-b)
  const mid=Math.floor(days.length/2)
  const median=days.length?(days.length%2?days[mid]:(days[mid-1]+days[mid])/2):null
  const after=trades.filter(t=>t.laterHigh!==null)
  const early=after.length?100*after.filter(t=>t.laterHigh!>2*t.exitPrice).length/after.length:null
  const distressed=p.losses.filter(h=>['thin','dead'].includes(status(h.liquidity,h.price,h.peak)))
  const losers=distressed.filter(h=>h.pnl!==null && h.pnl<0).sort((a,b)=>a.pnl!-b.pnl!)
  const loss=losers.length?losers.reduce((s,h)=>s-h.pnl!,0):null
  const canCompare=p.capitalComplete && p.solPrice!==null && p.cashflows.length>0 && p.cashflows.every(f=>f.solPrice>0) && priced.length===holdings.length && p.holdingsComplete!==false
  const benchmark=canCompare?p.cashflows.reduce((s,f)=>s+f.usd/f.solPrice,0)*p.solPrice!:null
  const delta=benchmark!==null && benchmark>0?total-benchmark:null
  const launch=trades.filter(t=>t.poolCreatedAt!==null && t.entryAt>=t.poolCreatedAt)
  const firstDay=launch.filter(t=>t.entryAt-t.poolCreatedAt!<=86400).length
  let type='Unclassified',nameTR='Sınıflandırılmadı',trigger='More trading history is needed.',trTrigger='Daha fazla işlem geçmişi gerekiyor.'
  if(losers.length>=3){type='Graveyard Keeper';nameTR='Mezarlık Bekçisi';trigger=losers.length+' distressed tokens have recorded losses.';trTrigger=losers.length+' düşük likiditeli tokenda kayıp var.'}
  else if(launch.length>=3 && firstDay/launch.length>=.6){type='Early Bird';nameTR='Erkenci';trigger=firstDay+' of '+launch.length+' entries landed within a day of pool creation.';trTrigger=launch.length+' girişin '+firstDay+' tanesi havuzun ilk gününde gerçekleşti.'}
  else if(mix!==null && mix>80){type='Blue-chip Monk';nameTR='Mavi Çip Keşişi';trigger=mix.toFixed(0)+'% of priced holdings are blue-chip.';trTrigger='Fiyatlanan portföyün %'+mix.toFixed(0)+' kadarı mavi çip.'}
  else if(median!==null && median>=30 && days.length<=10){type='Diamond Hands';nameTR='Elmas Eller';trigger='Median hold was '+median.toFixed(1)+' days across '+days.length+' exits.';trTrigger=days.length+' çıkışta medyan tutma süresi '+median.toFixed(1)+' gün.'}
  else if(median!==null && median<7 && days.length>=3){type='Rotator';nameTR='Gezgin';trigger=days.length+' exits had a median hold of '+median.toFixed(1)+' days.';trTrigger=days.length+' çıkışta medyan tutma süresi '+median.toFixed(1)+' gün.'}
  else if(mix!==null && mix<50 && priced.filter(h=>!h.blue && h.value!>0).length>=2){type='Degen Explorer';nameTR='Kuyruk Kâşifi';trigger=(100-mix).toFixed(0)+'% of priced value spans at least two long-tail assets.';trTrigger='Fiyatlanan değerin %'+(100-mix).toFixed(0)+' kadarı en az iki uzun kuyruk varlığında.'}
  const age=line(ageDays,date?(p.firstVerified?'First transaction':'Earliest observed transaction')+' on '+date+'.':'No dated transaction was available.',date?(p.firstVerified?'İlk işlem':'Gözlenen en eski işlem')+' '+date+' tarihinde.':'Tarihli işlem bulunamadı.',p.sample?venue:(p.firstSource??'Solana finalized signatures'))
  const portfolio=line(mix,mix===null?'The priced portfolio mix is unavailable.':mix.toFixed(1)+'% blue-chip and '+(100-mix).toFixed(1)+'% long tail by priced value.',mix===null?'Portföy dağılımı hesaplanamadı.':'Fiyatlanan değerin %'+mix.toFixed(1)+' kadarı mavi çip, %'+(100-mix).toFixed(1)+' kadarı uzun kuyruk.',market)
  const moment=line(best?gain(best):null,best?best.symbol+' gained '+usd(gain(best))+' over '+((best.exitAt-best.entryAt)/86400).toFixed(1)+' days before fees.':'No profitable exit with a verified entry was available.',best?best.symbol+' işleminde '+((best.exitAt-best.entryAt)/86400).toFixed(1)+' günde ücretler öncesi '+usd(gain(best))+' kazanıldı.':'Girişi doğrulanmış kârlı çıkış bulunamadı.',venue)
  const grave=line(loss,loss===null?'No quantified losses on distressed tokens were available.':losers.length+' distressed tokens lost '+usd(loss)+' in total. '+losers[0].symbol+' lost the most.',loss===null?'Sorunlu tokenlarda ölçülebilir zarar bulunamadı.':losers.length+' sorunlu token toplam '+usd(loss)+' kaybettirdi. En büyük kayıp '+losers[0].symbol+'.',market)
  const paths=line(delta,delta===null?'Capital flows are incomplete for a SOL comparison.':'The portfolio finished '+usd(Math.abs(delta))+(delta>=0?' ahead of':' behind')+' holding SOL ('+(100*delta/benchmark!).toFixed(1)+'%).',delta===null?'SOL kıyası için sermaye hareketleri eksik.':'Portföy, SOL tutmaya göre '+usd(Math.abs(delta))+(delta>=0?' önde':' geride')+' (%'+(100*delta/benchmark!).toFixed(1)+').',venue)
  const behavior=line(median,median===null?'Holding time is unknown.':'Median holding time was '+median.toFixed(1)+' days.',median===null?'Tutma süresi bilinmiyor.':'Medyan tutma süresi '+median.toFixed(1)+' gündü.',venue)
  const timing=line(early,early===null?'No complete post-exit price window was available.':early.toFixed(0)+'% of '+after.length+' observed exits later rose above twice the exit price.',early===null?'Çıkış sonrası fiyat aralığı eksik.':after.length+' çıkışın %'+early.toFixed(0)+' kadarında sonraki fiyat iki katı aştı.',market)
  const identity=line(type,trigger,trTrigger,venue)
  return {holdings,total,priced:priced.length,mix,best,bestMultiple:best?best.exitPrice/best.entryPrice:null,loss,benchmark,ageDays,type,nameTR,distressed:distressed.length,age,portfolio,moment,grave,paths,behavior,timing,identity}
}
