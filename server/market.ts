import {DAY, HOUR, completedHours, observedRings, reserve, type MarketData, type Tree} from '../core/market'
import {WSOL} from '../core/config'
import {isAddress} from '../core/address'
import {ApiError, type Env} from './wallet'

const base = 'https://pro-api.coingecko.com/api/v3'
const usdc = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
// These are launch-curve venue IDs from Solana /dexes. Post-graduation DEXes
// such as PumpSwap, Raydium AMM or Orca cannot identify the original issuer.
const pads: Record<string, string> = {
  'pump-fun': 'Pump.fun', 'raydium-launchlab': 'Raydium LaunchLab', 'letsbonk-fun': 'LetsBonk.fun',
  'bags-fm': 'Bags.fm', moonit: 'Moonit', moonshot: 'Moonshot', 'boop-fun': 'Boop.fun',
}
interface Entity {
  id: string
  attributes: {
    address?: string
    symbol?: string
    name?: string
    pool_created_at?: string
    total_reserve_in_usd?: string | number | null
    reserve_in_usd?: string
    volume_usd?: {h24?: string}
    ohlcv_list?: unknown[]
  }
  relationships?: Record<string, {data?: {id: string}}>
}
interface List {data: Entity[]; included?: Entity[]}
type Get = <T>(path: string) => Promise<T>
type Candidate = Pick<Tree, 'mint' | 'symbol' | 'venue' | 'created'>
const weekly = new Map<string, {created: number; rings: (number | null)[]}>()
const dex = (p: Entity) => p.relationships?.dex?.data?.id ?? ''
const token = (p: Entity, side: 'base' | 'quote') => p.relationships?.[side + '_token']?.data?.id?.replace(/^solana_/, '') ?? ''

function pools(start: number, end: number, dexes?: string[]) {
  const params = new URLSearchParams({
    networks: 'solana', include: 'base_token,dex', sort: 'pool_created_at_desc', page: '1',
    pool_created_hour_min: String(start), pool_created_hour_max: String(end),
  })
  if (dexes) params.set('dexes', dexes.join(','))
  return '/onchain/pools/megafilter?' + params
}

function candidates(pages: List[], asOf: number) {
  const mints = new Map<string, Candidate>()
  for (const page of pages) {
    const symbols = new Map(page.included?.map(e => [e.id, e.attributes.symbol]) ?? [])
    for (const pool of page.data) {
      const mint = token(pool, 'base'), venue = pads[dex(pool)]
      const created = Date.parse(pool.attributes.pool_created_at ?? '') / 1000
      if (!venue || !isAddress(mint) || !Number.isFinite(created) || created > asOf || asOf - created > 30 * DAY) continue
      const prior = mints.get(mint)
      if (prior && prior.created <= created) continue
      const symbol = symbols.get('solana_' + mint) ?? mint.slice(0, 5) + '…'
      mints.set(mint, {mint, symbol, venue, created})
    }
  }
  return [...mints.values()].sort((a, b) => b.created - a.created)
}

async function forest(get: Get, asOf: number) {
  const venues = Object.keys(pads)
  const queries = [0, 168, 336, 504, 672].map(start => pools(start, start ? start + 1 : 24, venues))
  // Include a second day-seven page restricted to the less frequent launch venues.
  queries.push(pools(168, 169, venues.filter(id => id !== 'pump-fun')))
  const results = await Promise.allSettled(queries.map(path => get<List>(path)))
  const pages = results.flatMap(r => r.status === 'fulfilled' && Array.isArray(r.value.data) ? [r.value] : [])
  if (!pages.length) throw new ApiError('upstream', 502)
  const group = candidates(pages, asOf)
  const tasks: Promise<List>[] = []
  for (let i = 0; i < group.length; i += 50) {
    const batch = group.slice(i, i + 50).map(c => c.mint)
    tasks.push(get('/onchain/networks/solana/tokens/multi/' + batch.join(',')))
  }
  const tokens = await Promise.allSettled(tasks)
  const liquidities = new Map<string, number | null>()
  for (const result of tokens) if (result.status === 'fulfilled') {
    for (const e of result.value.data ?? []) if (e.attributes.address) {
      liquidities.set(e.attributes.address, reserve(e.attributes.total_reserve_in_usd))
    }
  }
  // Store only genuine anniversary observations. This is opportunistic history
  // scoped to the running instance; a cold start leaves unavailable rings empty.
  for (const [mint, obs] of weekly) if (asOf - obs.created > 30 * DAY) weekly.delete(mint)
  const trees: Tree[] = group.map(c => {
    const liquidity = liquidities.get(c.mint) ?? null
    const previous = weekly.get(c.mint)
    const weeks = observedRings(c.created, asOf, liquidity, previous?.created === c.created ? previous.rings : undefined)
    if (weeks.some(n => n !== null)) {
      weekly.set(c.mint, {created: c.created, rings: weeks})
      if (weekly.size > 30_000) weekly.delete(weekly.keys().next().value!)
    }
    return {...c, liquidity, weeks, day7: weeks[0]}
  })
  return {trees, pageCount: pages.length}
}

async function prices(get: Get, asOf: number) {
  const pools = await get<List>('/onchain/networks/solana/tokens/' + WSOL + '/pools')
  const spot = pools.data.filter(p => {
    const pair = [token(p, 'base'), token(p, 'quote')]
    return pair.includes(WSOL) && pair.includes(usdc) && isAddress(p.attributes.address ?? '')
  }).sort((a, b) => (reserve(b.attributes.volume_usd?.h24) ?? 0) - (reserve(a.attributes.volume_usd?.h24) ?? 0))[0]
  if (!spot) throw new ApiError('upstream', 502)
  const pool = spot.attributes.address!
  const end = Math.floor(asOf / HOUR) * HOUR
  const response = await get<{data: Entity}>('/onchain/networks/solana/pools/' + pool +
    '/ohlcv/hour?aggregate=1&currency=usd&token=' + WSOL + '&limit=24&before_timestamp=' + (end - 1))
  return {pool, hourly: completedHours(response.data.attributes.ohlcv_list ?? [], asOf)}
}

async function newPools(get: Get, asOf: number) {
  const data = await get<List>(pools(0,24))
  const addresses = data.data.filter(p => {
    const time = Date.parse(p.attributes.pool_created_at ?? '') / 1000
    return time <= asOf && time >= asOf - DAY && isAddress(p.attributes.address ?? '')
  }).map(p => p.attributes.address)
  return new Set(addresses).size
}

async function refresh(key: string): Promise<MarketData> {
  const asOf = Math.floor(Date.now() / 1000)
  const deadline = Date.now() + 14000
  const get: Get = async <T>(path: string) => {
    const time = Math.max(1, Math.min(6500, deadline - Date.now()))
    const res = await fetch(base + path, {headers: {'x-cg-pro-api-key': key}, signal: AbortSignal.timeout(time)})
    if (!res.ok) throw new ApiError(res.status === 429 ? 'rate' : 'upstream', res.status === 429 ? 429 : 502)
    return await res.json() as T
  }
  const [trees, bars, count] = await Promise.allSettled([forest(get,asOf), prices(get,asOf), newPools(get,asOf)])
  if (trees.status === 'rejected' && bars.status === 'rejected') throw new ApiError('upstream', 502)
  const result = trees.status === 'fulfilled' ? trees.value : {trees: [], pageCount: 0}
  const series = bars.status === 'fulfilled' ? bars.value : {pool: '', hourly: []}
  return {
    asOf, trees: result.trees, ...series, newPools24h: count.status === 'fulfilled' ? count.value : null,
    coverage: 'Observed launch pools only: up to 20 rows per page, ' + result.pageCount +
      '/6 cohort pages. Current reserves are token-side USD across indexed pools. Rings are first observations within one hour after each weekly anniversary. ' +
      'Hourly USD candles and volume represent one WSOL/USDC pool over the last 24 completed UTC hours. New pools is a separate single-page count (up to 20).',
  }
}

let cached: {expires: number; value: MarketData} | undefined
let pending: Promise<MarketData> | undefined
export async function market(env: Env): Promise<MarketData> {
  if (!env.COINGECKO_API_KEY?.trim()) throw new ApiError('key', 503)
  if (cached && Date.now() < cached.expires) return cached.value
  if (!pending) {
    pending = refresh(env.COINGECKO_API_KEY.trim()).then(value => {
      const complete = value.trees.length && value.hourly.length && value.newPools24h !== null
      cached = {expires: Date.now() + (complete ? 15 * 60_000 : 60_000), value}
      return value
    }).finally(() => {pending = undefined})
  }
  return pending
}
