import test from 'node:test'
import assert from 'node:assert/strict'
import {marketConditions,liquidityCohort} from '../core/market-conditions'
import type {MarketData,Tree} from '../core/market'
const start=1_800_000_000
const fixture=():MarketData=>({asOf:start+86400,trees:[],pool:'test',newPools24h:null,coverage:'',hourly:Array.from({length:24},(_,i)=>({at:start+i*3600,open:100,close:i>=18?102:101,volume:i>=18?200:100}))})
test('equal-window comparisons use correct volume totals, returns and percentage-point volatility differences',()=>{
  const data=fixture(),r=marketConditions(data,6)
  assert.equal(r.start,start+18*3600);assert.equal(r.previousStart,start+12*3600)
  assert.equal(r.current.volume,1200);assert.equal(r.previous.volume,600);assert.equal(r.volumeChange,100)
  assert(Math.abs(r.current.move!-2)<1e-10);assert(Math.abs(r.previous.move!-1)<1e-10)
  assert(r.current.volatility!<1e-12);assert(r.previous.volatility!<1e-12)
  const twelve=marketConditions(data,12);assert.equal(twelve.current.volume,1800);assert.equal(twelve.previous.volume,1200);assert.equal(twelve.volumeChange,50)
})
test('missing observations invalidate comparisons; zero baseline volume is not a percentage',()=>{
  const data=fixture();data.hourly=data.hourly.filter((_,i)=>i!==20)
  const r=marketConditions(data,6);assert.equal(r.current.observed,5);assert.equal(r.current.volume,null);assert.equal(r.current.move,null);assert.equal(r.current.volatility,null);assert.equal(r.volumeChange,null)
  const zero=fixture();zero.hourly.forEach(row=>row.volume=0);const z=marketConditions(zero,6);assert.equal(z.current.volume,0);assert.equal(z.volumeChange,null)
  const empty=marketConditions({...fixture(),hourly:[]},12);assert.equal(empty.current.observed,0);assert.equal(empty.volatilityChange,null)
})
test('liquidity breadth uses measured reserves only and exact boundary classifications',()=>{
  const data=fixture(),tree=(mint:string,liquidity:number|null,created=data.asOf-86400):Tree=>({mint,symbol:mint,venue:'Launchpad',liquidity,created,weeks:[],day7:null})
  data.trees=[tree('zero',0),tree('thin',1000),tree('liquid',25000),tree('missing',null),tree('nan',NaN),tree('old',0,data.asOf-31*86400),tree('future',0,data.asOf+3600),tree('liquid',25000)]
  const c=liquidityCohort(data);assert.equal(c.total,5);assert.equal(c.known,3);assert.equal(c.unknown,2);assert.equal(c.low,1);assert.equal(c.thin,1);assert.equal(c.liquid,1);assert.equal(c.lowShare,100/3);assert.equal(c.median,1000);assert.equal(c.venues[0].total,5)
  assert.equal(liquidityCohort({...data,trees:[tree('missing',null)]}).lowShare,null)
})
