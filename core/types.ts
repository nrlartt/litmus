export type Num = number | null
export interface Holding {
  mint:string; symbol:string; coinId:string|null; amount:Num; price:Num; liquidity:Num; peak:Num; blue:boolean
}
export interface Trade {
  mint:string; symbol:string; amount:number; entryAt:number; exitAt:number; entryPrice:number; exitPrice:number;
  laterHigh:Num; poolCreatedAt:Num; signature:string
}
export interface Loss { mint:string; symbol:string; pnl:Num; liquidity:Num; price:Num; peak:Num }
export interface WalletProfile {
  sample:boolean; address:string; asOf:number; firstActivityAt:Num; firstVerified:boolean; txCount:Num; txCapped:boolean;
  holdings:Holding[]; trades:Trade[]; losses:Loss[]; cashflows:{at:number;usd:number;solPrice:number}[];
  solPrice:Num; capitalComplete:boolean; realizedPnL:Num; unrealizedPnL:Num; ranked:boolean;
  source:string; coverage:string[]; tradeCount:Num; holdingsComplete?:boolean; firstSource?:string
}
export interface Insight { value:Num|string; en:string; tr:string; source:string }
export type Language = 'en'|'tr'
