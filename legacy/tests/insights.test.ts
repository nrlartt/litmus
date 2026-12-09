import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {insights,status} from '../core/insights'
import {isAddress} from '../core/address'
import {api} from '../server/api'
import type {WalletProfile} from '../core/types'
const sample:WalletProfile=JSON.parse(readFileSync('public/sample.json','utf8'))
const empty:WalletProfile={...sample,holdings:[],trades:[],losses:[],cashflows:[],capitalComplete:false,txCount:0,firstActivityAt:null}
test('empty wallet has unknown mix and age',()=>{const i=insights(empty);assert.equal(i.mix,null);assert.equal(i.ageDays,null);assert.equal(i.best,null)})
test('only SOL has a fully blue-chip mix',()=>{assert.equal(insights({...empty,holdings:sample.holdings.filter(h=>h.symbol==='SOL')}).mix,100)})
test('sample ledger reconciles',()=>{const i=insights(sample);assert.equal(i.total,14000);assert.equal(i.bestMultiple,8);assert.equal(i.loss,1400);assert.equal(i.benchmark,12500);assert.equal(i.paths.value,1500);assert.equal(i.type,'Rotator')})
test('one closed trade has its own median holding time',()=>{const t=sample.trades[0];const i=insights({...empty,trades:[t]});assert.equal(i.behavior.value,(t.exitAt-t.entryAt)/86400)})
test('large wallet caps and unknown flows',()=>{const i=insights({...empty,holdings:Array(250).fill(sample.holdings[0])});assert.equal(i.holdings.length,200);assert.equal(i.paths.value,null)})
test('liquidity and drawdown boundaries',()=>{assert.equal(status(1000,null,null),'thin');assert.equal(status(25000,null,null),'alive');assert.equal(status(null,5,100),'unknown');assert.equal(status(null,4.9,100),'dead')})
test('canonical base58 byte length',()=>{assert.ok(isAddress(sample.address));assert.ok(isAddress('1'.repeat(32)));assert.equal(isAddress('1'.repeat(33)),false);assert.equal(isAddress('o0'.repeat(20)),false)})
test('invalid keyless wallet request is useful',async()=>{const response=await api(new Request('https://example.org/api/wallet?address=abc'),{},'test');assert.equal(response.status,400);assert.deepEqual(await response.json(),{error:'address'})})
