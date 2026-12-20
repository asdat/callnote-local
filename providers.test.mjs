import test from 'node:test'
import assert from 'node:assert/strict'
import {transfer,checkedUploadUrl,connect,state} from './extension/providers.mjs'
const store=new Map([['client:dropbox','app'],['client:onedrive','app']])
globalThis.localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}
globalThis.chrome={identity:{
  getRedirectURL:p=>'https://test.chromiumapp.org/'+p,
  async launchWebAuthFlow({url}){
    const params=new URL(url).searchParams
    assert.equal(params.get('code_challenge_method'),'S256')
    return params.get('redirect_uri')+'?code=ok&state='+params.get('state')
  }
}}
const auth=()=>Response.json({access_token:'test'})
const signal=new AbortController().signal
const source={name:'test.webm',size:10*1024*1024+15,complete:false,read:(a,b)=>new Uint8Array(b-a)}
test('Dropbox uploads while recording and finishes one file',async()=>{
  const src={...source}
  let bytes=0
  globalThis.fetch=async (url,options)=>{
    if(url.endsWith('/token')) return auth()
    if(url.endsWith('/start'))return Response.json({session_id:'test'})
    const args=JSON.parse(options.headers['Dropbox-API-Arg'])
    assert.equal(args.cursor.offset,bytes)
    bytes+=options.body.length
    if(url.endsWith('/finish'))return Response.json({id:'db',size:bytes})
    return new Response(null)
  }
  await transfer('dropbox',src,true,(n,size,phase)=>{
    if(phase==='buffer'){assert(n>0);src.complete=true}
  },signal)
  assert.equal(bytes,src.size)
  assert.equal(state('dropbox',src.name).id,'db')
})
test('OneDrive waits for exact size and sends no bearer to upload host',async()=>{
  const src={...source}
  let bytes=0
  globalThis.fetch=async (url,options)=>{
    if(url.endsWith('/token')) return auth()
    assert(src.complete)
    if(url.endsWith('/createUploadSession'))return Response.json({uploadUrl:'https://test.up.1drv.com/upload'})
    assert(!options.headers.Authorization)
    const end=bytes+options.body.length
    assert.equal(options.headers['Content-Range'],'bytes '+bytes+'-'+(end-1)+'/'+src.size)
    bytes=end
    if(bytes===src.size)return Response.json({id:'ms',size:bytes})
    assert.equal(bytes%327680,0)
    return Response.json({nextExpectedRanges:[bytes+'-']},{status:202})
  }
  await transfer('onedrive',src,true,(n,size,phase)=>{if(phase==='queued')src.complete=true},signal)
  assert.equal(bytes,src.size)
  assert.equal(state('onedrive',src.name).id,'ms')
  assert.throws(()=>checkedUploadUrl('https://test.up.1drv.com.example.net/'))
})
test('OneDrive personal upload host must match exactly over HTTPS',()=>{
  const host='my.microsoftpersonalcontent.com'
  const url='https://'+host+'/upload?session=test'
  assert.equal(checkedUploadUrl(url),url)
  for(const other of ['http://'+host,'https://'+host+'.example.org','https://sub.'+host,
    'https://'+host+':8080','https://user@'+host,'https://'+host+'@example.org'])
    assert.throws(()=>checkedUploadUrl(other))
})
test('reject mismatched authorization state',async()=>{
  store.set('client:onedrive','other')
  chrome.identity.launchWebAuthFlow=async()=> 'https://test.chromiumapp.org/onedrive?code=test&state=wrong'
  await assert.rejects(connect('onedrive',true),/не завершён/)
})
