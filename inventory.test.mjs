import {test} from 'node:test'
import assert from 'node:assert/strict'
import {collectInventory} from './inventory.mjs'
const tables={ias:{table:'ias',max:50000},blog:{table:'blog_posts',max:500}}
const row={id:1,updated_at:'2026-12-04T00:00:00Z'}
function setup(override){let calls=0;const seen=[];return {seen,get calls(){return calls},run:()=>collectInventory({tables,base:'https://example.invalid',headers:{},wait:async()=>{},onPage:x=>seen.push(x),request:async(url,options)=>{calls++;assert.equal(options.method,undefined);if(override){const value=override(calls,url);if(value!==undefined)return value}return Buffer.from(JSON.stringify(new URL(url).searchParams.get('id')==='gt.0'?[row]:[]))}})}}
test('all tables complete with stable ordering and metadata only',async()=>{const x=setup();assert.deepEqual(await x.run(),{ias:[row],blog:[row]});assert.equal(x.calls,4)})
test('replays a transient GET without losing the page cursor',async()=>{const x=setup(n=>{if(n===2)throw new TypeError('fetch failed')});assert.deepEqual(await x.run(),{ias:[row],blog:[row]});assert.equal(x.calls,5)})
test('two retries total, not two per table or page',async()=>{const x=setup(()=>{throw Error('HTTP_503')});await assert.rejects(x.run(),/HTTP_503/);assert.equal(x.calls,3)})
test('permanent denial is never retried',async()=>{const x=setup(()=>{throw Error('HTTP_403')});await assert.rejects(x.run(),/HTTP_403/);assert.equal(x.calls,1)})
test('malformed JSON fails closed without retry or provider text',async()=>{const x=setup(()=>Buffer.from('private provider response'));await assert.rejects(x.run(),/^Error: INVENTORY_INVALID_JSON$/);assert.equal(x.calls,1)})
test('byte and request guards are never retried',async()=>{for(const code of ['BYTE_BUDGET','REQUEST_BUDGET','RESPONSE_LIMIT']){const x=setup(()=>{throw Error(code)});await assert.rejects(x.run(),new RegExp(code));assert.equal(x.calls,1)}})
test('invalid ID and dates stay blocked with safe diagnostics',async()=>{for(const value of [{...row,id:0},{...row,updated_at:'infinity'}]){const x=setup((n,url)=>new URL(url).searchParams.get('id')==='gt.0'?Buffer.from(JSON.stringify([value])):undefined);await assert.rejects(x.run(),/INVENTORY_INVALID_/);assert.equal(x.seen[0].table,'ias')}})
test('duplicate/nonprogressing page stays blocked',async()=>{const x=setup(()=>Buffer.from(JSON.stringify([row])));await assert.rejects(x.run(),/INVENTORY_PROGRESS/);assert.equal(x.calls,2)})
