import assert from 'node:assert/strict'
import test from 'node:test'
import {DAY, HOUR, WEEK, completedHours, observedRings, reserve} from '../core/market'
import {market} from '../server/market'

test('reserves distinguish a verified zero from an unpriced or nonsensical observation', () => {
  assert.equal(reserve('0.0'), 0)
  assert.equal(reserve('120.25'), 120.25)
  for (const value of [null, undefined, '', ' ', '-1', NaN, Infinity]) assert.equal(reserve(value), null)
})

test('anniversary rings retain only directly observed reserves measured within the stated hour', () => {
  const start = 100_000
  assert.deepEqual(observedRings(start, start + WEEK - 1, 44), [null, null, null, null])
  const week1 = observedRings(start, start + WEEK + 5, 0)
  assert.deepEqual(week1, [0, null, null, null])
  assert.deepEqual(observedRings(start, start + WEEK + 20, 1_000, week1), week1)
  assert.deepEqual(observedRings(start, start + 2 * WEEK + HOUR, 6_000, week1), week1)
  assert.deepEqual(observedRings(start, start + 3 * WEEK, 12_000, week1), [0, null, 12_000, null])
  assert.deepEqual(observedRings(start, start + 4 * WEEK, null, week1), week1)
  assert.deepEqual(week1, [0, null, null, null])
})

test('completed candles use a half-open 24h window with no invented trades or fill-forward bars', () => {
  const end = 100 * DAY
  const bar = (at: number, volume: unknown = 7) => [at, 98, 102, 94, 100, volume]
  const source = [bar(end), bar(end - HOUR), bar(end - DAY - HOUR), bar(end - DAY, 0),
    bar(end - DAY), bar(end - 2 * HOUR, null), bar(end - 2 * HOUR + 7), 'invalid']
  assert.deepEqual(completedHours(source,end + 123), [
    {at: end - DAY, open: 98, close: 100, volume: 7},
    {at: end - HOUR, open: 98, close: 100, volume: 7},
  ])
})

test('separate callers share one active market request and the completed cache', async () => {
  const original = globalThis.fetch
  const mint = 'So11111111111111111111111111111111111111112'
  const quote = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
  const pool = 'Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE'
  const now = Math.floor(Date.now()/1000), end = Math.floor(now/HOUR)*HOUR
  let count = 0
  globalThis.fetch = async (url, options) => {
    count++
    const p = new URL(String(url))
    assert.equal(p.hostname, 'pro-api.coingecko.com')
    assert.equal(new Headers(options?.headers).get('x-cg-pro-api-key'), 'fixture')
    const entity = {
      id:'test',attributes:{address:pool, pool_created_at:new Date((now-WEEK-30)*1000).toISOString()},
      relationships:{dex:{data:{id:'pump-fun'}},base_token:{data:{id:'solana_'+mint}},quote_token:{data:{id:'solana_'+quote}}},
    }
    if(p.pathname.includes('/ohlcv/')) return Response.json({data:{attributes:{ohlcv_list:[[end-HOUR,1,2,1,2,3]]}}})
    if(p.pathname.includes('/tokens/multi/')) return Response.json({data:[{id:'mint',attributes:{address:mint,total_reserve_in_usd:'0'}}]})
    return Response.json({data:[entity],included:[{id:'solana_'+mint,attributes:{symbol:'TEST'}}]})
  }
  try {
    const env = {COINGECKO_API_KEY:'fixture'}
    const [a,b] = await Promise.all([market(env),market(env)])
    assert.equal(a,b)
    assert.equal(a.trees.length,1)
    assert.equal(a.trees[0].day7,0)
    assert.equal(a.trees[0].venue,'Pump.fun')
    assert.equal(a.newPools24h,0)
    assert.equal(a.hourly.length,1)
    const finished = count
    assert.equal(await market(env),a)
    assert.equal(count,finished)
    await assert.rejects(market({}),/key/)
  } finally {globalThis.fetch = original}
})
