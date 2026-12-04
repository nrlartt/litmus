import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {exitCalendar} from '../core/film-data'
import type {WalletProfile} from '../core/types'
import {continuousActTime,SCENE_COUNT,SCENE_SEC,DURATION_SEC,HALF_OVERLAP_SEC} from '../src/timeline'
const sample:WalletProfile=JSON.parse(readFileSync('public/sample.json','utf8'))

test('scene clocks advance continuously across both ends of every overlap',()=>{
  assert.equal(continuousActTime(0,0),0)
  assert.equal(continuousActTime(SCENE_COUNT-1,DURATION_SEC),1)
  for(let scene=0;scene<SCENE_COUNT;scene++){
    let previous=0
    for(let sec=0;sec<=DURATION_SEC;sec+=.05){const t=continuousActTime(scene,sec);assert.ok(t>=previous);previous=t}
    if(scene>0)assert.equal(continuousActTime(scene,scene*SCENE_SEC-HALF_OVERLAP_SEC),0)
    if(scene<SCENE_COUNT-1)assert.equal(continuousActTime(scene,(scene+1)*SCENE_SEC+HALF_OVERLAP_SEC),1)
  }
})
test('calendar assigns exits to their actual UTC date and excludes future observations',()=>{
  const day=Date.UTC(2026,8,14)/1000,t=sample.trades[0]
  const p={...sample,asOf:day+100,trades:[{...t,exitAt:day-1,amount:2,entryPrice:3,exitPrice:5},{...t,exitAt:day,amount:2,entryPrice:4,exitPrice:1},{...t,exitAt:day+101}]}
  const {cells,latest}=exitCalendar(p)
  assert.equal(latest,day);assert.equal(cells.length,35)
  assert.equal(cells[33].pnl,4);assert.equal(cells[34].pnl,-6)
  assert.equal(cells.reduce((n,c)=>n+c.rows.length,0),2)
})
test('missing trades produce an empty calendar, not synthetic transactions',()=>{
  const c=exitCalendar({...sample,trades:[]});assert.equal(c.latest,0)
  assert.ok(c.cells.every(day=>day.rows.length===0&&day.pnl===0))
})
