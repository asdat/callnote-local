const {chromium} = require('playwright')
const path = require('node:path')
const assert = require('node:assert/strict')
require('node:fs').mkdirSync('output/playwright',{recursive:true})
const ext = path.resolve('extension')
const id = require('node:crypto').createHash('sha256').update(ext).digest('hex').slice(0,32).replace(/./g,c=>String.fromCharCode(97+parseInt(c,16)))
;(async()=>{
 const context = await chromium.launchPersistentContext('', {
   ignoreDefaultArgs:['--mute-audio'],channel:'chromium',headless:true,executablePath:process.env.CHROME,
   args:['--disable-extensions-except='+ext,'--load-extension='+ext,'--allowlisted-extension-id='+id,'--use-fake-device-for-media-stream','--auto-accept-camera-and-microphone-capture','--autoplay-policy=no-user-gesture-required']
 })
 try {
  // Slower machines (CI, containers) can raise this with SMOKE_TIMEOUT_MS.
  context.setDefaultTimeout(Number(process.env.SMOKE_TIMEOUT_MS) || 6000)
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
   await p.check('#mic')
   await p.click('#record')
   await p.waitForSelector('.live')
   await p.waitForTimeout(3200)
   console.log(await p.locator('meter').evaluateAll(ms=>ms.map(m=>m.value)))
   await p.screenshot({path:'output/playwright/live.png'})
   await p.uncheck('#mic');await p.waitForTimeout(1400)
   await p.click('#record')
   await p.waitForSelector('audio')
   const [download]=await Promise.all([p.waitForEvent('download'),p.click('a')])
   await download.saveAs('output/playwright/test.webm')
   await p.reload()
   await p.click('summary')
   assert.equal(await p.locator('audio').count(),1)
   p.on('dialog',d=>d.accept())
   await p.click('.file button')
   await p.waitForSelector('audio',{state:'detached'})
   assert.equal(await p.isChecked('#mic'),false)
   await tab.setViewportSize({width:1600,height:900})
   await tab.evaluate(()=>{ document.body.innerHTML='<h1>Video capture</h1>';setInterval(()=>document.body.style.backgroundColor='hsl('+Date.now()%360+' 90% 50%)',80) })
   for(const height of [720,1080]) {
     await p.selectOption('#quality',String(height))
     await p.click('#record')
     await p.waitForSelector('.live')
     await p.waitForTimeout(2800)
     await p.click('#record')
     await p.waitForSelector('video')
     console.log(await p.innerText('#result'))
     const info = await p.evaluate(async()=>{
       const root = await navigator.storage.getDirectory()
       const name = document.querySelector('a').download
       const sizes = []
       for (const dir of [root,await root.getDirectoryHandle('local'),await root.getDirectoryHandle('cloud')]) {
         sizes.push((await (await dir.getFileHandle(name)).getFile()).size)
       }
       return sizes
     })
     assert(info[0]>1000 && new Set(info).size===1)
     const [d]=await Promise.all([p.waitForEvent('download'),p.click('a')])
     const file='output/playwright/'+height+'.webm'
     await d.saveAs(file)
     const streams=JSON.parse(require('node:child_process').execFileSync('ffprobe',['-v','error','-show_entries','stream=codec_name,width,height','-of','json',file])).streams
     console.log(streams)
     assert(streams.some(s=>s.codec_name==='vp8' && s.height===height && s.width===height*16/9))
     assert(streams.some(s=>s.codec_name==='opus'))
     await p.click('.file button')
     await p.waitForSelector('video',{state:'detached'})
   }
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
