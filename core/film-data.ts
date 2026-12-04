import type { WalletProfile } from './types'

/** The last 35 UTC dates ending at the latest observed exit; no invented activity. */
export function exitCalendar(profile: WalletProfile) {
  const trades=profile.trades.filter(t=>Number.isFinite(t.exitAt)&&t.exitAt<=profile.asOf)
  const latest=Math.max(0,...trades.map(t=>t.exitAt))
  const last=Math.floor((latest||profile.asOf)/86400)*86400
  return {latest,last,cells:Array.from({length:35},(_,index)=>{
    const at=last-(34-index)*86400,rows=trades.filter(t=>t.exitAt>=at&&t.exitAt<at+86400)
    return {at,rows,pnl:rows.reduce((sum,t)=>sum+(t.exitPrice-t.entryPrice)*t.amount,0)}
  })}
}
