const {chromium} = require('playwright')
const path = require('node:path')
const assert = require('node:assert/strict')
require('node:fs').mkdirSync('output/playwright',{recursive:true})
const ext = path.resolve('extension')
const id = require('node:crypto').createHash('sha256').update(Buffer.from(require('./extension/manifest.json').key,'base64')).digest('hex').slice(0,32).replace(/./g,c=>String.fromCharCode(97+parseInt(c,16)))
;(async()=>{
 const context = await chromium.launchPersistentContext('', {
   ignoreDefaultArgs:['--mute-audio'],channel:'chromium',headless:true,executablePath:process.env.CHROME,
   args:['--disable-extensions-except='+ext,'--load-extension='+ext,'--allowlisted-extension-id='+id,'--use-fake-device-for-media-stream','--auto-accept-camera-and-microphone-capture','--autoplay-policy=no-user-gesture-required']
 })
 try {
  context.setDefaultTimeout(15000)
  await context.addInitScript(()=>{if(location.protocol==='chrome-extension:')localStorage.language='ru'})
  if(process.argv.includes('--cloud-check')){
   // Exercise the cloud check UI with synthetic identity and HTTP responses.
   const check = await context.newPage()
   await check.goto('chrome-extension://'+id+'/check.html')
   await check.evaluate(()=>{
     localStorage.removeItem('client:dropbox')
     chrome.identity.getAuthToken=async()=>({token:'test'})
     chrome.identity.launchWebAuthFlow=async({url})=>{
       const params=new URL(url).searchParams
       return params.get('redirect_uri')+'?code=test&state='+params.get('state')
     }
   })
   const copies={google:[],dropbox:[],onedrive:[]}
   const hash=(body,algo='sha256')=>require('node:crypto').createHash(algo).update(body).digest()
   await check.route('**/*',async route=>{
     const req=route.request(),url=new URL(req.url())
     const json=data=>route.fulfill({json:data})
     if(url.pathname.endsWith('/token')) return json({access_token:'test'})
     if(url.hostname==='www.googleapis.com' && req.method()==='POST')
       return route.fulfill({status:200,headers:{Location:url.origin+url.pathname+'?upload_id=test'}})
     if(url.pathname.endsWith('/start'))return json({session_id:'test'})
     if(url.pathname.endsWith('/createUploadSession'))return json({uploadUrl:'https://test.up.1drv.com/upload'})
     const provider={'www.googleapis.com':'google','content.dropboxapi.com':'dropbox','test.up.1drv.com':'onedrive'}[url.hostname]
     if(!provider)return route.abort()
     copies[provider].push(req.postDataBuffer())
     const body=Buffer.concat(copies[provider])
     if(provider==='google'&&req.headers()['content-range'].endsWith('/*'))
       return route.fulfill({status:308,headers:{Range:'bytes=0-'+(body.length-1)}})
     if(url.pathname.endsWith('/append_v2'))return route.fulfill({status:200})
     return json({id:'test',size:body.length,sha256Checksum:hash(body).toString('hex'),
       content_hash:hash(hash(body)).toString('hex'),file:{hashes:{sha1Hash:hash(body,'sha1').toString('hex')}}})
   })
   check.on('pageerror',console.error)
   await check.click('#record')
   await check.waitForFunction(()=>document.querySelectorAll('[data-uploaded]').length===3||!document.querySelector('#record').disabled,null,{timeout:60000})
   console.log(await check.innerText('main'))
   for(const provider of Object.keys(copies)){
     assert.match(await check.innerText('#'+provider),/Контрольная сумма совпала/)
     assert(Buffer.concat(copies[provider]).equals(Buffer.concat(copies.google)))
   }
   await check.close()
   console.log('Cloud check PASS (simulated services)')
   return
  }
  const tab = context.pages()[0]
  await tab.route('https://call.test/**',r=>r.fulfill({contentType:'text/html',body:'<title>Call</title>'}))
  await tab.goto('https://call.test/')
  await tab.evaluate(()=>{window.ctx=new AudioContext();const o=ctx.createOscillator();o.frequency.value=523;const gain=ctx.createGain();gain.gain.value=0.025;o.connect(gain).connect(ctx.destination);o.start()})
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker',{timeout:5000})
  const target = await worker.evaluate(async()=> (await chrome.tabs.query({active:true}))[0].id)
  const p = await context.newPage()
  await p.setViewportSize({width:430,height:570})
  p.on('pageerror',console.log)
  p.on('console',m=>console.log(m.text()))
  await p.goto('chrome-extension://'+id+'/recorder.html#'+target)
  try {
   await p.evaluate(() => {
     window.showDirectoryPicker = async ({id}) => (await navigator.storage.getDirectory()).getDirectoryHandle(id,{create:true})
   })
   await p.click('#local')
   await p.click('#cloud')
   await p.waitForFunction(()=>document.querySelector('#cloud').textContent==='cloud')
   await p.reload()
   await p.waitForFunction(()=>document.querySelector('#cloud').textContent==='cloud')
   const setup = await context.newPage()
   await setup.goto('chrome-extension://'+id+'/setup.html')
   await setup.fill('#client','123-test.apps.googleusercontent.com')
   const [config] = await Promise.all([setup.waitForEvent('download'),setup.click('#manifest')])
   const configured = JSON.parse(require('node:fs').readFileSync(await config.path()))
   assert.deepEqual(configured.oauth2.scopes,['https://www.googleapis.com/auth/drive.file'])
   assert.equal(await setup.innerText('#dbRedirect'),'https://'+id+'.chromiumapp.org/dropbox')
   assert.equal(await setup.innerText('#msRedirect'),'https://'+id+'.chromiumapp.org/onedrive')
   assert.match(await setup.inputValue('#dropbox'),/^[a-z0-9]{8,30}$/)
   const msId=await setup.inputValue('#onedrive')
   assert.match(msId,/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/)
   await setup.fill('#onedrive','')
   await setup.fill('#dropbox','')
   await setup.click('#saveCloud')
   await setup.reload()
   assert.equal(await setup.inputValue('#onedrive'),'')
   await setup.click('#reset-onedrive')
   await setup.click('#saveCloud')
   await setup.reload()
   assert.equal(await setup.inputValue('#onedrive'),msId)
   assert.equal(await setup.inputValue('#dropbox'),'')
   await setup.close()
   await p.selectOption('#provider','onedrive')
   assert.equal(await p.locator('#driveMode option[value=live]').isDisabled(),true)
   await p.selectOption('#provider','icloud')
   assert.equal(await p.isDisabled('#driveMode'),true)
   await p.selectOption('#provider','dropbox')
   assert.equal(await p.locator('#driveMode option[value=live]').isDisabled(),false)
   await p.selectOption('#driveMode','live')
   await p.waitForFunction(()=>document.querySelector('#driveMode').value==='manual')
   await p.selectOption('#provider','google')
   await p.selectOption('#delay','3')
   await p.click('#record')
   await p.waitForFunction(()=>document.querySelector('#record').textContent==='Отменить')
   await p.click('#record')
   await p.waitForSelector('#record:enabled')
   assert.equal(await p.locator('.live').count(),0)
   await p.selectOption('#delay','0')
   await p.check('#mic')
   await p.click('#record')
   await p.waitForSelector('.live')
   await p.waitForTimeout(3200)
   console.log(await p.locator('meter').evaluateAll(ms=>ms.map(m=>m.value)))
   await p.screenshot({path:'output/playwright/live.png'})
   await p.click('#pause')
   const frozen=await p.innerText('time')
   await p.waitForTimeout(1150)
   assert.equal(await p.innerText('time'),frozen)
   await p.keyboard.press('Alt+KeyP')
   assert.equal(await p.innerText('#pause'),'Пауза')
   await p.uncheck('#mic')
   await p.keyboard.down('Space')
   assert(await p.isVisible('#talk.speaking'))
   await p.keyboard.up('Space')
   assert(!await p.isVisible('#talk.speaking'))
   await p.waitForTimeout(1400)
   await p.click('#record')
   await p.waitForSelector('audio')
   const [download]=await Promise.all([p.waitForEvent('download'),p.click('a[download]')])
   await download.saveAs('output/playwright/test.webm')
   await p.reload()
   await p.click('summary')
   assert.equal(await p.locator('audio').count(),1)
   p.on('dialog',d=>d.accept())
   await p.click('.file .remove')
   await p.waitForSelector('audio',{state:'detached'})
   assert.equal(await p.isChecked('#mic'),false)
   await tab.setViewportSize({width:1600,height:900})
   await tab.evaluate(()=>{ document.body.innerHTML='<h1>Video capture</h1>';setInterval(()=>document.body.style.backgroundColor='hsl('+Date.now()%360+' 90% 50%)',80) })
   for(const height of [720,1080]) {
     await p.selectOption('#quality',String(height))
     await p.click('#record')
     await p.waitForSelector('.live')
     await p.waitForTimeout(2800)
     await p.waitForSelector('#preview video')
     const [snap]=await Promise.all([p.waitForEvent('download'),p.click('#snapshot')])
     const png=require('node:fs').readFileSync(await snap.path())
     assert.equal(png.readUInt32BE(20),height)
     await p.click('#record')
     await p.waitForSelector('.file video')
     console.log(await p.innerText('#result'))
     const info = await p.evaluate(async()=>{
       const root = await navigator.storage.getDirectory()
       const name = document.querySelector('a[download]').download
       const sizes = []
       for (const dir of [root,await root.getDirectoryHandle('local'),await root.getDirectoryHandle('cloud')]) {
         sizes.push((await (await dir.getFileHandle(name)).getFile()).size)
       }
       return sizes
     })
     assert(info[0]>1000 && new Set(info).size===1)
     const [d]=await Promise.all([p.waitForEvent('download'),p.click('a[download]')])
     const file='output/playwright/'+height+'.webm'
     await d.saveAs(file)
     const streams=JSON.parse(require('node:child_process').execFileSync('ffprobe',['-v','error','-show_entries','stream=codec_name,width,height','-of','json',file])).streams
     console.log(streams)
     assert(streams.some(s=>s.codec_name==='vp8' && s.height===height && s.width===height*16/9))
     assert(streams.some(s=>s.codec_name==='opus'))
     await p.click('.file .remove')
     await p.waitForSelector('.file video',{state:'detached'})
   }
   // Shorten the auto-stop interval for this test only.
   await p.evaluate(()=>document.querySelector('#limit').add(new Option('Test','0.04')))
   await p.selectOption('#limit','0.04')
   await p.click('#record')
   await p.waitForSelector('.live')
   await p.waitForSelector('.file video')
   assert.equal(await p.locator('.live').count(),0)
   await p.click('.file .remove')
   await p.waitForSelector('.file video',{state:'detached'})
   await p.selectOption('#limit','0')
   // Simulate only authorization and the Drive HTTP service. Use the actual
   // capture, disk worker, fetch, CSP and persisted upload state.
   assert.equal(await p.inputValue('#driveMode'),'manual')
   await p.evaluate(()=>{
     const manifest = chrome.runtime.getManifest()
     chrome.runtime.getManifest = () => ({...manifest,oauth2:{client_id:'test'}})
     chrome.identity.getAuthToken = async () => ({token:'test-only'})
   })
   let chunks=[], total=0, sessions=0, lost=false, probes=0
   await p.route('https://www.googleapis.com/**',async route=>{
     const req=route.request()
     const base='https://www.googleapis.com/upload/drive/v3/files?upload_id=test'
     if(req.method()==='POST'){
       sessions++
       return route.fulfill({status:200,headers:{Location:base}})
     }
     const header=req.headers()['content-range']
     if(header.startsWith('bytes */')) probes++
     else {
       const [,start,end,length]=header.match(/^bytes (\d+)-(\d+)\/(\d+|\*)$/)
       const body=req.postDataBuffer()
       assert.equal(Number(start),total)
       assert.equal(body.length,Number(end)+1-total)
       chunks.push(body)
       total+=body.length
       if(total===Number(length)) return route.fulfill({status:200,json:{id:'verified'}})
       assert.equal(total%262144,0)
       if(!lost){ lost=true; return route.abort() }
     }
     return route.fulfill({status:308,headers:{Range:'bytes=0-'+(total-1)}})
   })
   await tab.evaluate(()=>{
     document.body.innerHTML='<canvas width="1280" height="720"></canvas>'
     const c=document.querySelector('canvas').getContext('2d')
     setInterval(()=>{for(let i=0;i<500;i++){
       c.fillStyle='hsl('+Math.random()*360+' 98% 50%)'
       c.fillRect(Math.random()*1280,Math.random()*720,50,50)
     }},35)
   })
   await p.selectOption('#quality','720')
   for(const test of ['manual','after','live','midcall']){
     chunks=[]; total=0; sessions=0
     await p.selectOption('#driveMode',test==='midcall'?'manual':test)
     await p.click('#record')
     await p.waitForSelector('.live')
     await p.waitForTimeout(2600)
     if(test!=='live') assert.equal(sessions,0)
     if(test==='midcall') await p.click('#driveLive button')
     if(test==='live'||test==='midcall'){
       await p.waitForFunction(()=>document.querySelector('#driveLive span').textContent.includes('Передано') && !document.querySelector('#driveLive span').textContent.includes('Передано 0.0 '),null,{timeout:15000})
       assert(total>0)
       await p.click('#driveLive button')
       await p.waitForFunction(()=>document.querySelector('#driveLive button').textContent==='Продолжить')
       await p.click('#driveLive button')
     }
     await p.click('#record')
     await p.waitForSelector('.file video')
     if(test==='manual'){
       assert.equal(sessions,0)
       await p.click('.file .transfer button')
     }
     await p.waitForSelector('.file .transfer a',{timeout:10000})
     assert.equal(sessions,1)
     const [d]=await Promise.all([p.waitForEvent('download'),p.click('a[download]')])
     assert(Buffer.concat(chunks).equals(require('fs').readFileSync(await d.path())))
     console.log(test,total,'bytes verified')
     await p.click('.file .remove')
     await p.waitForSelector('.file video',{state:'detached'})
   }
   assert(probes>=3)
   await p.selectOption('#quality','0')
   await p.click('#record')
   await p.waitForSelector('.live')
   await p.waitForTimeout(2500)
   await tab.close()
   await p.waitForSelector('audio')
   await p.waitForSelector('.live',{state:'detached'})
   const pcm = require('node:child_process').execFileSync('ffmpeg',[
     '-v','error','-i','output/playwright/test.webm','-ac','1','-ar','8000','-f','s16le','-'
   ])
   const samples = new Int16Array(pcm.buffer,pcm.byteOffset,pcm.length/2)
   const tail = samples.slice(-6400)
   const rms = a => Math.sqrt(a.reduce((sum,n)=>sum+n*n,0)/a.length)
   const tone = trig => tail.reduce((sum,n,i)=>sum+n*trig(2*Math.PI*523*i/8000),0)/tail.length
   assert(Math.hypot(tone(Math.sin),tone(Math.cos))>200,'Tab tone missing')
   const peak = a => a.reduce((max,n)=>Math.max(max,Math.abs(n)),0)
   assert(peak(samples.slice(0,24000))>2*peak(tail) && rms(tail)<800,'Fake microphone or mute failed')
   console.log('PASS')
  } catch(e){console.log(await p.locator('body').innerText());throw e}
 } finally {await context.close()}
})()
