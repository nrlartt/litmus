import test from 'node:test'
import assert from 'node:assert/strict'
import {forestCohort,forestLayout,forestCSV,reserveBand,sortForest,treeHeight} from '../core/forest-map'
import type {Tree} from '../core/market'
const asOf=1_800_000_000
const tree=(mint:string,liquidity:number|null,venue='Launchpad',created=asOf-86400):Tree=>({mint,symbol:mint,venue,created,liquidity,weeks:[null,0,null,1250],day7:null})
test('reserve bands preserve zero and missing data; height scale stays fixed and monotonic',()=>{
  assert.equal(reserveBand(0),'low');assert.equal(reserveBand(999.99),'low');assert.equal(reserveBand(1000),'thin');assert.equal(reserveBand(25000),'deep')
  for(const value of [null,undefined,NaN,Infinity,-1])assert.equal(reserveBand(value),'unknown')
  const values=[0,999,1000,25000,1e6,1e7].map(treeHeight);assert(values.every((v,i)=>i===0||v>values[i-1]));assert.equal(treeHeight(1e7),treeHeight(1e9))
})
test('cohort deduplicates mints and excludes future and older-than-30-day pools',()=>{
  const trees=[tree('a',0),tree('a',12),tree('b',null),tree('old',12,'A',asOf-31*86400),tree('future',0,'A',asOf+1),tree('boundary',0,'A',asOf-30*86400)]
  assert.deepEqual(forestCohort(trees,asOf).map(t=>t.mint).sort(),['a','b','boundary'])
})
test('3D layout is deterministic and plots fit on non-overlapping islands',()=>{
  const trees=Array.from({length:100},(_,i)=>tree('mint'+i,i*900,['A','B','C'][i%3],asOf-i*3600))
  const a=forestLayout(trees),b=forestLayout([...trees].reverse());assert.deepEqual(a,b)
  for(const plot of a.plots){const island=a.islands.find(i=>i.venue===plot.tree.venue)!;assert(Math.hypot(plot.x-island.x,plot.z-island.z)+1<island.radius*.89)}
  for(let i=0;i<a.islands.length;i++)for(let j=i+1;j<a.islands.length;j++){const x=a.islands[i],y=a.islands[j];assert(Math.hypot(x.x-y.x,x.z-y.z)>x.radius+y.radius)}
  for(let i=0;i<a.plots.length;i++)for(let j=i+1;j<a.plots.length;j++)assert(Math.hypot(a.plots[i].x-a.plots[j].x,a.plots[i].z-a.plots[j].z)>2)
})
test('reserve ordering keeps unknowns last and CSV preserves missing observations without formula injection',()=>{
  const trees=[tree('missing',null),tree('zero',0),tree('high',25000)]
  assert.deepEqual(sortForest(trees,'highest').map(t=>t.mint),['high','zero','missing'])
  assert.deepEqual(sortForest(trees,'lowest').map(t=>t.mint),['zero','high','missing'])
  const dangerous=tree('address',null);dangerous.symbol='=HYPERLINK("evil")';dangerous.venue='\t+command'
  const csv=forestCSV([dangerous],asOf);assert(csv.includes('"\'=HYPERLINK(""evil"")"'));assert(csv.includes('"\'\t+command"'));assert(csv.endsWith('unknown,,0,,1250'));assert(!csv.includes('NaN'))
})
