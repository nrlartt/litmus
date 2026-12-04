import test from 'node:test'
import assert from 'node:assert/strict'
import {marketReplay,replayCsv} from '../core/market-replay'
import {composeReplay,replayWav,REPLAY_RATE} from '../src/replay-audio'
import type {MarketData} from '../core/market'
const start=1_800_000_000,end=start+86400
const source:MarketData={asOf:end,trees:[],pool:'test',newPools24h:0,coverage:'',hourly:[{at:start,open:100,close:105,volume:100},{at:start+3600,open:105,close:99.75,volume:400},{at:start+10800,open:99.75,close:99.75,volume:0}]}
test('replay preserves missing hours and distinguishes a zero-volume observation',()=>{
  const r=marketReplay(source)
  assert.equal(r.slots.length,24);assert.equal(r.rows.length,3);assert.equal(r.slots[2],null);assert.equal(r.slots[3]?.volume,0)
  assert.equal(r.volume,500);assert.equal(r.median,100);assert.equal(r.busiest?.volumeRatio,4)
  assert.equal(r.rise?.at,start);assert.equal(r.fall?.at,start+3600);assert(Math.abs(r.move!+.25)<1e-8)
  assert.equal(replayCsv(r).split('\r\n').length,25);assert.match(replayCsv(r).split('\r\n')[3],/false,,,,,$/)
  const empty=marketReplay({...source,hourly:[]});assert.equal(empty.move,null);assert.equal(empty.busiest,null)
})
test('price audio encodes direction, volume audio encodes activity, and missing slots are silent',()=>{
  const score=composeReplay(marketReplay(source),1),crossings=(a:Float32Array,start:number,end:number)=>{let count=0;for(let i=start+1;i<end;i++)if(a[i-1]<=0&&a[i]>0)count++;return count}
  const pitch=score.layers.price
  assert(crossings(pitch,REPLAY_RATE*.5,REPLAY_RATE*.7)>crossings(pitch,REPLAY_RATE*.05,REPLAY_RATE*.25))
  assert(crossings(pitch,REPLAY_RATE*1.5,REPLAY_RATE*1.7)<crossings(pitch,REPLAY_RATE*1.05,REPLAY_RATE*1.25))
  const energy=(n:number)=>score.layers.volume.slice(n*REPLAY_RATE,(n+1)*REPLAY_RATE).reduce((sum,v)=>sum+v*v,0)
  assert(energy(1)>energy(0)*3.9);assert.equal(energy(3),0)
  for(const layer of Object.values(score.layers)){assert(layer.every(Number.isFinite));assert(layer.slice(REPLAY_RATE*2,REPLAY_RATE*3).every(v=>v===0))}
})
test('audio export respects disabled layers and replay duration',async()=>{
  const score=composeReplay(marketReplay(source),1),bytes=await replayWav(score,{price:false,volume:false,magnitude:false}).arrayBuffer(),view=new DataView(bytes)
  assert.equal(view.getUint32(24,true),REPLAY_RATE);assert.equal(view.getUint32(40,true),24*REPLAY_RATE*2)
  assert(new Uint8Array(bytes,44).every(v=>v===0))
})
