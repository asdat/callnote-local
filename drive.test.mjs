import test from 'node:test'
import assert from 'node:assert/strict'
import {upload, nextRange, saved} from './extension/drive.mjs'

const block = 256*1024
const cache = new Map()
globalThis.localStorage = {getItem:k=>cache.get(k),setItem:(k,v)=>cache.set(k,v),removeItem:k=>cache.delete(k)}
globalThis.chrome = {
  runtime:{getManifest:()=>({oauth2:{client_id:'test'}})},
  identity:{getAuthToken:async()=>({token:'test'})}
}
const location = 'https://www.googleapis.com/upload/drive/v3/files?upload_id=test'
const source = {name:'test.webm',size:48*block,complete:true,read:(a,b)=>new Uint8Array(b-a)}
const run = () => upload(source,true,()=>{},new AbortController().signal)
test('hold back the tail for a final request',()=>{
  assert.equal(nextRange(0,block,false),null)
  assert.equal(nextRange(0,block+1,false).header,'bytes 0-262143/*')
  assert.equal(nextRange(0,block*2,false).end,block)
  assert.equal(nextRange(block,2*block,true).header,'bytes 262144-524287/524288')
})
test('resume an interrupted 12 MiB transfer at the confirmed offset',async()=>{
  let step=0
  globalThis.fetch=async (url,options)=>{
    const range=options.headers['Content-Range']
    if (step++===0) return new Response(null,{headers:{location}})
    assert.equal(url,location)
    if (step===2) {
      assert.equal(options.body.length,8*1024*1024)
      return new Response(null,{status:403})
    }
    if (step===3) {
      assert.equal(range,'bytes */12582912')
      return new Response(null,{status:308,headers:{Range:'bytes=0-4194303'}})
    }
    assert.equal(range,'bytes 4194304-12582911/12582912')
    return Response.json({id:'complete'})
  }
  await assert.rejects(run,/403/)
  assert.equal(saved(source.name).uri,location)
  assert.equal(await run(),'complete')
  assert.deepEqual(saved(source.name),{id:'complete'})
  assert.equal(await run(),'complete')
  assert.equal(step,4)
})
test('reject untrusted session addresses before sending bytes',async()=>{
  cache.clear()
  let calls=0
  globalThis.fetch=async()=>{
    calls++
    return new Response(null,{headers:{location:'https://example.org/upload?upload_id=test'}})
  }
  await assert.rejects(run,/адрес/)
  assert.equal(calls,1)
})
