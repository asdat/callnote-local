// Run from the repository root with the same Chrome and Playwright as smoke.cjs.
const {chromium}=require('playwright')
const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const ext=path.resolve('extension')
const id=require('node:crypto').createHash('sha256').update(Buffer.from(require('../extension/manifest.json').key,'base64')).digest('hex').slice(0,32).replace(/./g,c=>String.fromCharCode(97+parseInt(c,16)))
const out='store/images'
fs.mkdirSync(out,{recursive:true})
const png=data=>'data:image/png;base64,'+data.toString('base64')
const icon=png(fs.readFileSync('extension/icons/128.png'))
const brand='<div class="brand"><img src="'+icon+'">Callnote Local</div>'
const css=`*{box-sizing:border-box}body{margin:0;background:#f8f2eb;color:#241e22;font:500 24px system-ui;overflow:hidden}
.brand{font-size:28px;display:flex;align-items:center;font-weight:720;letter-spacing:-1px;gap:8px}.brand img{width:64px;margin-left:-9px}
main{position:absolute;left:78px;top:82px;width:590px}h1{font-size:76px;line-height:1.04;letter-spacing:-4px;margin:108px 0 32px}
p{font-size:25px;line-height:1.4;max-width:510px;color:#625550}
.shot{position:absolute;right:82px;top:50%;transform:translateY(-50%);border-radius:24px;box-shadow:0 20px 46px #40150040}
.wave{display:flex;gap:7px;align-items:center;height:90px;position:absolute;bottom:72px;left:78px}.wave i{background:#e55543;width:6px;border-radius:20px}
body:before{content:'';position:absolute;width:700px;height:1100px;background:#ffb099;left:695px;top:-100px;transform:rotate(11deg)}
@media(max-width:500px){body:before{display:none}main{left:32px;top:25px;width:390px}h1{font-size:42px;letter-spacing:-2px;margin:20px 0}.wave{left:32px;bottom:13px;height:52px;gap:5px}.wave i{width:5px;height:calc(var(--h)*0.55)!important}}
`
const wave='<div class="wave">'+Array.from({length:38},(_,i)=>{
 const h=8+Math.round(75*Math.sin(i/5.84)**2*(0.24+0.76*Math.abs(Math.sin(i*1.35))))
 return '<i style="height:'+h+'px;--h:'+h+'px"></i>'
}).join('')+'</div>'
;(async()=>{
 const context=await chromium.launchPersistentContext('',{executablePath:process.env.CHROME,channel:'chromium',headless:true,ignoreDefaultArgs:['--mute-audio'],
  args:['--disable-extensions-except='+ext,'--load-extension='+ext,'--allowlisted-extension-id='+id,'--autoplay-policy=no-user-gesture-required']})
 try{
  const tab=context.pages()[0]
  await tab.setViewportSize({width:1600,height:900})
  await tab.route('https://call.test/**',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body style="margin:0;background:#352f4c;color:#fff;font:700 6vw system-ui;display:grid;place-items:center;height:100vh"><div>Weekly review<div style="margin-top:5vw;display:flex;align-items:end;gap:2vw;height:18vw">'+[30,50,45,75,68,88,100].map(h=>'<i style="width:7vw;background:#ffb099;border-radius:1vw 1vw 0 0;height:'+h+'%"></i>').join('')+'</div></div></body>'}))
  await tab.goto('https://call.test/')
  await tab.evaluate(()=>{const ctx=new AudioContext(),osc=ctx.createOscillator(),gain=ctx.createGain();osc.connect(gain).connect(ctx.destination);osc.start();ctx.resume();setInterval(()=>gain.gain.value=.01+Math.random()*.15,90)})
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker')
  const target=await worker.evaluate(async()=> (await chrome.tabs.query({active:true}))[0].id)
  const p=await context.newPage()
  const origin='chrome-extension://'+id+'/'
  await p.setViewportSize({width:1440,height:810})
  await p.goto(origin+'recorder.html#'+target)
  for(const lang of ['ru','uk','pl','en']){
   await p.evaluate(lang=>localStorage.language=lang,lang)
   for(const page of ['setup.html','check.html','recorder.html#'+target]){
    await p.goto(origin+page)
    await p.waitForFunction(lang=>document.documentElement.lang===lang,lang)
    if(page.startsWith('recorder')) await p.waitForSelector('#record:enabled')
    if(lang==='pl'||lang==='en') assert(!/[а-яё]/i.test(await p.innerText('body')),page+' '+lang)
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   }
  }
  await p.selectOption('#quality','1080')
  await p.selectOption('#limit','30')
  const shot=async()=>p.locator('main').screenshot()
  const ready=await shot()
  await tab.setViewportSize({width:1440,height:810})
  await p.click('#record')
  await p.waitForSelector('#preview video')
  await p.waitForFunction(()=>document.querySelector("meter").value>0.02,null,{timeout:5000}).catch(()=>{})
  await p.waitForTimeout(3600)
  const live=await shot()
  await p.click('#record')
  await p.waitForSelector('.file video')
  const art=await context.newPage()
  for(const [name,title,copy,image] of [
   ['promo','Record calls.<br>Save locally.','',null],
   ['01-controls','Record a tab.<br>Keep the file.','Choose audio, 720p or 1080p. Set a countdown and a time limit before you start.',ready],
   ['02-recording','Pause without<br>ending the call.','Preview the tab, check audio levels and save a PNG snapshot while recording.',live]
  ]){
   await art.setViewportSize(image?{width:1280,height:800}:{width:440,height:280})
   await art.setContent('<style>'+css+'</style><main>'+brand+'<h1>'+title+'</h1><p>'+copy+'</p></main>'+wave+(image?'<img class="shot" style="max-height:748px;width:auto" src="'+png(image)+'">':''))
   await art.screenshot({path:out+'/'+name+'.png'})
  }
 }finally{await context.close()}
})()
