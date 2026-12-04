import {FIXED_IDS,POLICY,WSOL} from '../core/config'
import {num,status} from '../core/insights'
import {isAddress} from '../core/address'
import type {WalletProfile,Trade,Holding,Loss} from '../core/types'
export interface Env { COINGECKO_API_KEY?:string; HELIUS_API_KEY?:string }
type Row=Record<string,any>
export class ApiError extends Error { constructor(public code:string,public http:number){super(code)} }
async function json(url:string,options:RequestInit={},deadline=Date.now()+8000){
  for(let attempt=0;attempt<2;attempt++){
    const remaining=deadline-Date.now()
    if(remaining<=0) break
    try{
      const r=await fetch(url,{...options,signal:AbortSignal.timeout(Math.min(5000,remaining))})
      if(r.ok) return await r.json()
      if(r.status===429) throw new ApiError('rate',429)
      if(r.status===401||r.status===403) throw new ApiError('key',503)
      if(r.status<500) throw new ApiError('upstream',502)
    }catch(e){if(e instanceof ApiError) throw e}
    if(!attempt) await new Promise(r=>setTimeout(r,180))
  }
  throw new ApiError('upstream',502)
}
function client(env:Env,deadline:number){
  if(!env.COINGECKO_API_KEY) throw new ApiError('key',503)
  return (path:string)=>json('https://pro-api.coingecko.com/api/v3'+path,{headers:{'x-cg-pro-api-key':env.COINGECKO_API_KEY!}},deadline)
}
let ranks:{until:number;ids:Set<string>}|undefined
async function ranking(cg:ReturnType<typeof client>){
  if(ranks && ranks.until>Date.now()) return ranks.ids
  const rows=await cg('/coins/markets?vs_currency=usd&order=market_cap_desc&page=1&per_page='+POLICY.rankedCount)
  const ids=new Set<string>(rows.map((r:Row)=>r.id))
  ranks={until:Date.now()+POLICY.cacheMs,ids}
  return ids
}
let active:{until:number;addresses:string[]}|undefined
export async function randomActive(env:Env){
  if(!active||active.until<Date.now()){
    const cg=client(env,Date.now()+12000)
    const pools=await cg('/onchain/networks/solana/tokens/'+WSOL+'/pools')
    const pool=pools.data[0]?.attributes.address
    if(!pool) throw new ApiError('upstream',502)
    const rows=await cg('/onchain/networks/solana/pools/'+pool+'/trades')
    const addresses=Array.from(new Set<string>(rows.data.map((r:Row)=>r.attributes.tx_from_address).filter((a:string)=>a&&isAddress(a))))
    if(!addresses.length) throw new ApiError('upstream',502)
    active={until:Date.now()+POLICY.cacheMs,addresses}
  }
  return active.addresses[Math.floor(Math.random()*active.addresses.length)]
}
function rpc(env:Env,method:string,params:unknown[],deadline:number){
  const url=env.HELIUS_API_KEY?'https://mainnet.helius-rpc.com/?api-key='+encodeURIComponent(env.HELIUS_API_KEY):'https://api.mainnet-beta.solana.com'
  return json(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})},deadline).then(x=>{if(x.error) throw new ApiError('rpc',502);return x.result})
}
const quantityNear=(a:number,b:number)=>Math.abs(a-b)<=Math.max(1e-12,1e-7*Math.max(a,b))
// Qualify only simple single-entry round trips whose entire size and realized USD reconcile
// with the provider's lifetime mint stats. Never infer an opening lot from an incoming transfer.
function matchedTrades(rows:Row[],stats:Row[],mints:Map<string,string>,transfers:Row[]):Trade[]{
  const txs=new Map<string,number>()
  for(const {attributes:a} of rows)txs.set(a.tx_hash,(txs.get(a.tx_hash)??0)+1)
  const trades:Trade[]=[]
  for(const s of stats){
    if(s.total_buy_count!==1||s.total_sell_count!==1) continue
    const mint=s.address
    const buy=rows.find(r=>r.attributes.to_token_address===mint)?.attributes
    const sell=rows.find(r=>r.attributes.from_token_address===mint)?.attributes
    if(!buy||!sell||buy.is_anomalous||sell.is_anomalous||txs.get(buy.tx_hash)!==1||txs.get(sell.tx_hash)!==1) continue
    const entryAt=Date.parse(buy.block_timestamp)/1000,exitAt=Date.parse(sell.block_timestamp)/1000
    const amount=num(sell.from_token_amount),bought=num(buy.to_token_amount),entryPrice=num(buy.price_to_in_usd),exitPrice=num(sell.price_from_in_usd),reported=num(s.realized_pnl_usd)
    if(amount===null||bought===null||entryPrice===null||exitPrice===null||reported===null||amount<=0||entryPrice<=0||exitAt<=entryAt||!quantityNear(amount,bought))continue
    if(transfers.some(({attributes:a})=>a.token_address===mint && a.tx_hash!==buy.tx_hash && a.tx_hash!==sell.tx_hash && Date.parse(a.block_timestamp)/1000>=entryAt && Date.parse(a.block_timestamp)/1000<=exitAt))continue
    if(Math.abs((exitPrice-entryPrice)*amount-reported)>Math.max(.01,Math.abs(reported)*.015))continue
    trades.push({mint,symbol:mints.get(mint)??s.symbol,amount,entryAt,exitAt,entryPrice,exitPrice,laterHigh:null,poolCreatedAt:null,signature:sell.tx_hash})
  }
  return trades
}
export async function wallet(address:string,env:Env,progress:(phase:string)=>void=()=>{}):Promise<WalletProfile>{
  const deadline=Date.now()+17500,cg=client(env,deadline),asOf=Math.floor(Date.now()/1000)
  const coverage:string[]=[]
  const optional=async <T>(promise:Promise<T>,warning:string)=>{try{return await promise}catch{coverage.push(warning);return null}}
  const walletPath='/onchain/wallets/'+address
  const activity='/onchain/networks/solana/wallets/'+address
  const window='?from='+(asOf-POLICY.historyDays*86400+1)+'&to='+asOf+'&per_page=300'
  const [balance,pnl,history,transfers,signatures,ids]=await Promise.all([
    cg(walletPath+'/balances?networks=solana&per_page=100'),
    optional(cg(walletPath+'/pnl?networks=solana&per_page=200'),'pnl'),
    optional(cg(activity+'/trades'+window),'trades'),
    optional(cg(activity+'/transfers'+window),'transfers'),
    optional(rpc(env,'getSignaturesForAddress',[address,{limit:POLICY.signatureLimit,commitment:'finalized'}],deadline),'signatures'),
    optional(ranking(cg),'ranking')
  ])
  progress('pricing')
  const balances=balance.data.attributes
  const raw:Row[]=[...balances.balances]
  if(balances.total_holdings>raw.length){
    const more=await optional(cg(walletPath+'/balances?networks=solana&per_page=100&page=2'),'holdingsCap')
    if(more)raw.push(...more.data.attributes.balances)
  }
  const holdings:Holding[]=raw.slice(0,POLICY.maxTokens).map(h=>({mint:h.address,symbol:h.symbol??h.address.slice(0,5),coinId:h.coingecko_coin_id??null,amount:num(h.balance)??(h.balance_raw!=null&&Number.isInteger(h.decimals)?Number(h.balance_raw)/10**h.decimals:null),price:num(h.price_usd),liquidity:num(h.total_reserve_in_usd),peak:null,blue:h.token_type==='native'||FIXED_IDS.has(h.coingecko_coin_id)||!!ids?.has(h.coingecko_coin_id)}))
  if(balances.total_holdings>holdings.length)coverage.push('holdingsCap')
  if(holdings.some(h=>h.price===null))coverage.push('unpriced')
  if(history?.meta.next_cursor||transfers?.meta.next_cursor)coverage.push('activityCap')
  const stats:Row[]=pnl?.data.attributes.token_stats??[]
  if(pnl?.data.attributes.total_tokens>stats.length)coverage.push('pnlCap')
  const hMap=new Map(holdings.map(h=>[h.mint,h]))
  const mints=new Map(holdings.map(h=>[h.mint,h.symbol]))
  const missing=stats.filter(s=>!hMap.has(s.address) && ((num(s.realized_pnl_usd)??0)<0||(num(s.unrealized_pnl_usd)??0)<0)).slice(0,100)
  const quotes=missing.length?await optional(cg('/onchain/simple/networks/solana/token_price/'+missing.map(s=>s.address).join(',')+'?include_total_reserve_in_usd=true'),'liquidity'):null
  const q=quotes?.data.attributes
  const losses:Loss[]=stats.map(s=>{
    const h=hMap.get(s.address),rp=num(s.realized_pnl_usd),up=num(s.unrealized_pnl_usd)
    const closed=!h&&balances.total_holdings===holdings.length
    return {mint:s.address,symbol:s.symbol,pnl:rp!==null&&(up!==null||closed)?rp+(up??0):null,price:h?.price??num(q?.token_prices?.[s.address]),liquidity:h?.liquidity??num(q?.total_reserve_in_usd?.[s.address]),peak:null}
  })
  for(const h of holdings)if(!losses.some(l=>l.mint===h.mint)&&['thin','dead'].includes(status(h.liquidity,h.price,h.peak)))losses.push({...h,pnl:null})
  const trades=history&&transfers&&!transfers.meta.next_cursor?matchedTrades(history.data,stats,mints,transfers.data):[]
  const fills:Row[]=history?.data??[]
  await Promise.all(trades.slice(0,4).map(async t=>{
    const pool=fills.find(r=>r.attributes.tx_hash===t.signature)?.attributes.pool_address
    const entryPool=fills.find(r=>r.attributes.to_token_address===t.mint)?.attributes.pool_address
    if(!pool||!entryPool)return
    const [bars,info]=await Promise.all([optional(cg('/onchain/networks/solana/pools/'+pool+'/ohlcv/hour?token='+t.mint+'&currency=usd&limit=1000'),'candles'),optional(cg('/onchain/networks/solana/pools/'+entryPool),'pool')])
    const candles:number[][]=bars?.data.attributes.ohlcv_list??[]
    const firstHour=Math.ceil(t.exitAt/3600)*3600
    if(candles.some(b=>b[0]<=firstHour)&&candles.some(b=>b[0]>=firstHour+23*3600)&&asOf>=firstHour+86400){
      const after=candles.filter(b=>b[0]>=firstHour&&b[0]<firstHour+86400)
      if(after.length)t.laterHigh=Math.max(...after.map(b=>b[2]))
    }
    const launch=Date.parse(info?.data.attributes.pool_created_at)
    if(Number.isFinite(launch))t.poolCreatedAt=launch/1000
  }))
  const dates=(signatures??[]).map((s:Row)=>num(s.blockTime)).filter((n:unknown)=>typeof n==='number')
  const cashflows:WalletProfile['cashflows']=[]
  // For a native-only wallet check every available finalized transaction back to zero opening balance.
  // Counting only plain system transfers rules out swaps, token accounts, staking and hidden fee flows.
  let capitalComplete=false
  if(signatures?.length>0&&signatures.length<=6&&holdings.length===1&&raw[0].token_type==='native'&&history?.data.length===0){
    const txs=await Promise.all(signatures.map((s:Row)=>optional(rpc(env,'getTransaction',[s.signature,{encoding:'jsonParsed',maxSupportedTransactionVersion:0,commitment:'finalized'}],deadline),'capital')))
    if(txs.every(t=>t && t.meta && !t.meta.err && t.blockTime && !t.meta.preTokenBalances?.length && !t.meta.postTokenBalances?.length && !t.meta.innerInstructions?.length && t.transaction.message.instructions.every((i:Row)=>i.program==='system'&&i.parsed?.type==='transfer'))){
      const chronological=txs.reverse();let previous=0
      capitalComplete=chronological.every(t=>{const i=t.transaction.message.accountKeys.findIndex((k:Row)=>k.pubkey===address);if(i<0||t.meta.preBalances[i]!==previous)return false;previous=t.meta.postBalances[i];return true}) && quantityNear(previous/1e9,holdings[0].amount??-1)
      if(capitalComplete){
        const market=await optional(cg('/coins/solana/market_chart/range?vs_currency=usd&from='+(chronological[0].blockTime-86400)+'&to='+asOf),'capital')
        for(const t of chronological){
          const quote=market?.prices?.filter((v:number[])=>v[0]<=t.blockTime*1000).at(-1)?.[1]
          if(!(quote>0)){capitalComplete=false;break}
          const i=t.transaction.message.accountKeys.findIndex((k:Row)=>k.pubkey===address)
          const flow=(t.meta.postBalances[i]-t.meta.preBalances[i]+(i===0?t.meta.fee:0))/1e9
          cashflows.push({at:t.blockTime,usd:flow*quote,solPrice:quote})
        }
      }
    }
  }
  const txCount=signatures?.length??null
  const firstSource=dates.length?'Solana finalized signatures':'CoinGecko wallet activity'
  if(!dates.length){
    for(const {attributes:a} of [...fills,...(transfers?.data??[])]){
      const ts=Date.parse(a.block_timestamp)/1000
      if(Number.isFinite(ts))dates.push(ts)
    }
  }
  if(txCount===0 && balances.total_holdings===0 && history?.data.length===0 && (pnl?.data.attributes.total_tokens??0)===0) throw new ApiError('empty',404)
  coverage.push('scope')
  if(!capitalComplete)coverage.push('capital')
  return {address,sample:false,asOf,firstSource,firstActivityAt:dates.length?Math.min(...dates):null,firstVerified:false,txCount,txCapped:txCount===POLICY.signatureLimit,holdings,trades,losses,cashflows,solPrice:holdings.find(h=>h.coinId==='solana')?.price??null,capitalComplete,realizedPnL:num(pnl?.data.attributes.total_realized_pnl_usd),unrealizedPnL:num(pnl?.data.attributes.total_unrealized_pnl_usd),ranked:!!ids,source:'CoinGecko wallet data · Solana RPC',coverage:[...new Set(coverage)],tradeCount:history?fills.length:null,holdingsComplete:balances.total_holdings===holdings.length}
}
