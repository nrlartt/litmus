import test from 'node:test'
import assert from 'node:assert/strict'
import {composeScore,scoreWav,SAMPLE_RATE} from '../src/market-score'

test('market arrangements export bounded stereo loops with an exact PCM header',async()=>{
  const rows=[{pitch:220,strength:.6,change:1},{pitch:330,strength:1,change:-1}]
  const orbit=composeScore(rows,'Orbit'),drift=composeScore(rows,'Drift'),pulse=composeScore(rows,'Pulse')
  assert(drift.duration>orbit.duration&&orbit.duration>pulse.duration)
  assert(orbit.left.some((v,i)=>Math.abs(v-orbit.right[i])>.01),'stereo field should contain different left/right signals')
  for(const channel of [orbit.left,orbit.right,drift.left,pulse.left])assert(channel.every(v=>Number.isFinite(v)&&Math.abs(v)<=.801))
  assert(orbit.left.some(v=>Math.abs(v)>.1),'score must be audible')
  const wav=await scoreWav(orbit).arrayBuffer(),view=new DataView(wav)
  assert.equal(new TextDecoder().decode(wav.slice(0,4)),'RIFF')
  assert.equal(view.getUint16(22,true),2)
  assert.equal(view.getUint32(24,true),SAMPLE_RATE)
  assert.equal(view.getUint32(40,true),orbit.left.length*4)
  assert.equal(wav.byteLength,44+orbit.left.length*4)
  assert.equal(composeScore([],'Orbit').left.length,0)
})
