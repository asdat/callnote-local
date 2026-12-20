import {t} from './locale.mjs'
import {prepareTransfer,driveMode,busy,attachFile,liveDrive,endDrive} from './drive-ui.js'
import {clearTransfers} from './providers.mjs'
import {setup,authorize,saveCopies} from './folders.js'
const $ = selector => document.querySelector(selector)
const record = $('#record'), mic = $('#mic'), error = $('#error')
const canvas = $('canvas'), pen = canvas.getContext('2d')
const meters = [...document.querySelectorAll('meter')]
const history = new Array(90).fill(0)
const quality = $('#quality')
quality.value = localStorage.quality || '0'
quality.onchange = () => { localStorage.quality = quality.value }
let target, root, session
$('#lang').addEventListener('change',event=>{
  if(busy() || session){
    event.stopImmediatePropagation()
    event.target.value=document.documentElement.lang
  }
},true)
const pause = $('#pause'), preview = $('#preview'), talk = $('#talk')
const delay = $('#delay'), limit = $('#limit')
const elapsed = s => (s.pausedAt ?? performance.now()) - s.startedAt - s.pausedMs
function togglePause(){
  const s=session
  if(!s?.start || s.stopping) return
  if(s.recorder.state==='recording'){
    releaseTalk()
    s.recorder.pause()
    s.pausedAt=performance.now()
  } else if(s.recorder.state==='paused'){
    s.recorder.resume()
    s.pausedMs+=performance.now()-s.pausedAt
    s.pausedAt=null
  } else return
  const paused=s.pausedAt!=null
  talk.disabled=paused
  preview.hidden=paused || !preview.firstChild
  $('#snapshot').disabled=paused
  pause.textContent=paused?t('Продолжить'):t('Пауза')
  $('#status').textContent=paused?t('Запись на паузе'):t('Идёт запись')
  if(s.badge) chrome.action.setBadgeText({tabId:s.badge,text:paused?'Ⅱ':'REC'})
}
pause.onclick=togglePause
function beginTalk(){
  if(!session?.mic || session.stopping || talk.hidden || talk.disabled || mic.checked) return
  session.talking=true
  session.mic.getAudioTracks()[0].enabled=true
  talk.classList.add('speaking')
}
talk.onpointerdown=event=>{
  if(event.button!==0) return
  talk.setPointerCapture(event.pointerId)
  beginTalk()
}
talk.onpointerup=talk.onpointercancel=talk.onlostpointercapture=releaseTalk
talk.onblur=releaseTalk
function releaseTalk(){
  const s=session
  if(!s?.talking) return
  s.talking=false
  s.mic.getAudioTracks()[0].enabled=mic.checked
  talk.classList.remove('speaking')
}
window.addEventListener('blur',releaseTalk)
window.addEventListener('keyup',event=>{if(event.code==='Space') releaseTalk()})
window.addEventListener('keydown',event=>{
  if(!session?.start || session.stopping || event.repeat) return
  if(event.altKey && event.code==='KeyP'){event.preventDefault();togglePause()}
  if(event.altKey && event.code==='KeyS'){event.preventDefault();stop()}
  if(event.code==='Space' && !talk.hidden && !talk.disabled && event.target===talk){
    event.preventDefault()
    beginTalk()
  }
})
$('#snapshot').onclick=()=>{
  const video=preview.firstChild
  if(!video?.videoWidth || session?.pausedAt!=null) return
  const image=document.createElement('canvas')
  image.width=video.videoWidth
  image.height=video.videoHeight
  image.getContext('2d').drawImage(video,0,0)
  const link=document.createElement('a')
  link.download='Callnote-'+Date.now()+'.png'
  link.href=image.toDataURL('image/png')
  link.click()
}
const urls = []
const pad = n => String(n).padStart(2, '0')
const clock = seconds => [Math.floor(seconds/3600), Math.floor(seconds/60)%60, seconds%60].map(pad).join(':')

async function select(id) {
  if (session) return
  target = id
  record.disabled = true
  try {
    const tab = await chrome.tabs.get(id)
    const url = tab.url ? new URL(tab.url) : {protocol:'https:',host:t('Вкладка звонка')}
    if (!['http:', 'https:'].includes(url.protocol)) throw Error()
    if (id !== target) return
    $('#source').textContent = url.host
    error.textContent = ''
    record.disabled = !root
  } catch {
    $('#source').textContent = t('Нет вкладки')
    error.textContent = t('Нажмите значок расширения на вкладке со звонком.')
  }
}
chrome.runtime.onMessage.addListener(({target}) => { select(target) })
chrome.tabs.onRemoved.addListener(id => {
  if (id === target && session) stop(t('Вкладка закрыта.'))
})
chrome.tabs.onUpdated.addListener((id, change) => {
  if (id === target && session && change.status === 'loading') stop(t('Страница меняется. Проверьте вкладку перед новой записью.'))
})
window.onbeforeunload = event => {
  if (session || busy()) {
    event.preventDefault()
    event.returnValue = true
  }
}

async function library(last) {
  const files = []
  for await (const [name, handle] of root.entries()) {
    if (name.endsWith('.webm') && name !== session?.name) files.push(await handle.getFile())
  }
  urls.splice(0).forEach(url => URL.revokeObjectURL(url))
  $('#files').replaceChildren()
  $('#count').textContent = files.length
  for (const file of files.sort((a,b) => b.lastModified-a.lastModified)) {
    const row = document.createElement('div')
    row.className = 'file'
    const title = document.createElement('span')
    title.textContent = new Date(file.lastModified).toLocaleString(document.documentElement.lang) + ' · ' + Math.ceil(file.size/1024) + t(' КБ')
    const link = document.createElement('a')
    link.textContent = t('Скачать')
    link.download = file.name
    link.href = URL.createObjectURL(file)
    urls.push(link.href)
    const player = document.createElement(file.name.startsWith('Callnote-video-') ? 'video' : 'audio')
    player.controls = true
    player.preload = 'none'
    player.src = link.href
    const remove = document.createElement('button')
    remove.className = 'remove'
    remove.textContent = t('Удалить')
    remove.onclick = async () => {
      if (busy(file.name)) return
      if (!confirm(t('Удалить копию из Chrome? Скачанный файл останется.'))) return
      try {
        player.pause()
        await root.removeEntry(file.name)
        clearTransfers(file.name)
        await library()
      } catch { error.textContent = t('Не удалось удалить запись.') }
    }
    row.append(title, link, remove, player)
    $('#files').append(row)
    attachFile(row,file,last?.name === file.name ? last.note : '')
  }
}

function draw() {
  pen.clearRect(0,0,720,130)
  history.forEach((v,i) => {
    pen.fillStyle = v > .02 ? '#ff7865' : '#62646b'
    const h = Math.max(5, v*124)
    pen.beginPath()
    pen.roundRect(i*8,65-h/2,5,h,3)
    pen.fill()
  })
}
function update(s) {
  const seconds=Math.floor(elapsed(s)/1000)
  if(s.limit && seconds>=s.limit){stop();return}
  if(s.pausedAt!=null) return
  let peak = 0
  s.inputs.forEach(({meter, data}, i) => {
    meter.getFloatTimeDomainData(data)
    const level = Math.min(1, Math.sqrt(data.reduce((sum,n) => sum+n*n,0)/data.length)*5)
    meters[i].value = level
    peak = Math.max(level,peak)
  })
  history.shift()
  history.push(peak)
  draw()
  $('time').textContent = clock(seconds)
}

function connect(s, stream, monitor) {
  const source = s.ctx.createMediaStreamSource(stream)
  if (monitor) source.connect(s.ctx.destination)
  const meter = s.ctx.createAnalyser()
  source.connect(meter).connect(s.mix)
  s.inputs.push({meter,data:new Float32Array(meter.fftSize)})
  stream.getAudioTracks()[0].onended = () => {
    if (session === s) stop(t('Источник звука отключён.'))
  }
}

function disk(s) {
  const worker = s.worker = new Worker('disk.js')
  return new Promise((resolve,reject) => {
    const fail = () => {
      s.failed = true
      reject(Error('disk'))
      stop(t('Ошибка записи на диск. Проверьте свободное место и сохранённый фрагмент.'))
      s.closed?.()
    }
    worker.onerror = fail
    worker.onmessage = ({data}) => {
      if (data === 'ready') resolve()
      else if (data === 'closed') s.closed()
      else if (typeof data === 'number') s.drive.size = data
      else if (data instanceof ArrayBuffer || data === 'read-error') {
        if (data === 'read-error') s.pending.reject(Error('Read failed'))
        else s.pending.resolve(data)
        s.pending = null
      } else fail()
    }
    worker.postMessage(s.name)
  })
}

async function start() {
  const s = session = {mode:driveMode(), inputs:[], streams:[], writes:Promise.resolve()}
  $('#lang').disabled=true
  record.disabled = true
  mic.disabled = true
  $('fieldset').disabled = true
  $('#result').textContent = ''
  const height = Number(quality.value)
  error.textContent = ''
  $('#status').textContent = t('Подключение…')
  $('time').textContent = clock(0)
  $('details').open = false
  document.querySelectorAll('audio,video').forEach(player => player.pause())
  let message = t('Не удалось включить микрофон. Проверьте разрешения Chrome и macOS.')
  try {
    await prepareTransfer(s)
    try { await authorize() } catch (e) {
      message = e.message
      throw e
    }
    if(Number(delay.value)){
      record.disabled=false
      record.textContent=t('Отменить')
      for(let n=Number(delay.value);n>0;n--){
        if(s.cancelled) break
        $('time').textContent=clock(n)
        await new Promise(resolve=>{s.wake=resolve;setTimeout(resolve,1000)})
      }
      record.disabled=true
      $('time').textContent=clock(0)
    }
    if(s.cancelled) return finish(s)
    s.ctx = new AudioContext()
    await s.ctx.resume()
    if (mic.checked) {
      s.mic = await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true}})
      s.streams.push(s.mic)
    }
    message = t('Откройте вкладку звонка и нажмите значок Callnote ещё раз.')
    if (s.cancelled) throw Error()
    const id = await chrome.tabCapture.getMediaStreamId({targetTabId:target})
    const source = {chromeMediaSource:'tab', chromeMediaSourceId:id}
    const width = height === 720 ? 1280 : 1920
    const tab = await navigator.mediaDevices.getUserMedia({
      audio:{mandatory:source},
      video:height ? {mandatory:{...source,minWidth:width,maxWidth:width,minHeight:height,maxHeight:height,maxFrameRate:30}} : false
    })
    s.streams.push(tab)
    s.mix = s.ctx.createMediaStreamDestination()
    connect(s,tab,true)
    if (s.mic) connect(s,s.mic,false)
    message = t('Не удалось начать запись. Проверьте свободное место.')
    const output = new MediaStream(s.mix.stream.getAudioTracks())
    if (height) {
      const [video] = tab.getVideoTracks()
      video.onended = () => { if (session === s) stop(t('Видео отключено.')) }
      output.addTrack(video)
    }
    const prefix = height ? 'Callnote-video-'+height+'p-' : 'Callnote-audio-'
    s.name = prefix + new Date().toISOString().replaceAll(':','-') + '-' + crypto.randomUUID().slice(0,8) + '.webm'
    await disk(s)
    if (s.cancelled) throw Error()
    const recorder = s.recorder = new MediaRecorder(output, {
      mimeType:height ? 'video/webm;codecs=vp8,opus' : 'audio/webm;codecs=opus',
      ...(height && {videoBitsPerSecond:height === 720 ? 2500000 : 5000000}),
      audioBitsPerSecond:96000
    })
    recorder.ondataavailable = ({data}) => {
      s.writes = s.writes.then(async () => {
        const bytes = await data.arrayBuffer()
        s.worker.postMessage(bytes,[bytes])
      }).catch(() => stop(t('Ошибка обработки звука. Проверьте фрагмент.')))
    }
    recorder.onerror = () => stop(t('Запись прервалась. Проверьте фрагмент.'))
    recorder.onstop = () => finish(s)
    recorder.start(2000)
    s.start = Date.now()
    s.startedAt=performance.now()
    s.pausedMs=0
    s.limit=Number(limit.value)*60
    pause.textContent=t('Пауза')
    talk.disabled=false
    $('#controls').hidden=false
    $('#snapshot').hidden=!height
    $('#snapshot').disabled=false
    if(height){
      const video=document.createElement('video')
      video.muted=true
      video.autoplay=true
      video.playsInline=true
      video.srcObject=new MediaStream(tab.getVideoTracks())
      preview.replaceChildren(video)
      preview.hidden=false
    }
    liveDrive(s)
    s.timer = setInterval(() => update(s),60)
    document.body.classList.add('live')
    $('#status').textContent = t('Идёт запись')
    record.textContent = t('Остановить и сохранить')
    record.disabled = false
    mic.disabled = !s.mic
    record.blur()
    record.scrollIntoView({block:'nearest'})
    const ownTab = await chrome.tabs.getCurrent().catch(() => null)
    if (ownTab && session === s && !s.stopping) {
      s.badge = ownTab.id
      chrome.action.setBadgeText({tabId:s.badge,text:'REC'})
    }
  } catch (err) {
    console.warn(err)
    error.textContent ||= message
    await finish(s)
  }
}

mic.onchange = () => {
  releaseTalk()
  if (session?.mic) {
    session.mic.getAudioTracks()[0].enabled = mic.checked
    talk.hidden=mic.checked
    if(!mic.checked) talk.focus()
  }
}
function stop(reason) {
  const s = session
  if (!s || s.stopping) return
  if (reason) error.textContent = reason
  if (!s.start) { s.cancelled = true; s.wake?.(); return }
  s.stopping = true
  record.disabled = true
  $('#status').textContent = t('Сохранение…')
  if (s.recorder.state !== 'inactive') s.recorder.stop()
}

async function finish(s) {
  clearInterval(s.timer)
  releaseTalk()
  talk.hidden=preview.hidden=$('#controls').hidden=true
  preview.replaceChildren()
  for (const stream of s.streams) stream.getTracks().forEach(track => track.stop())
  s.ctx?.close()
  if (s.badge) chrome.action.setBadgeText({tabId:s.badge,text:''})
  s.closing = new Promise(resolve => { s.release = resolve })
  await s.writes
  if (s.worker && !s.failed) await new Promise(resolve => {
    s.closed = resolve
    s.worker.postMessage(null)
  })
  s.worker?.terminate()
  let file
  if (s.start && !s.failed) {
    try {
      file = await (await root.getFileHandle(s.name)).getFile()
      if (!file.size) throw Error('Empty recording')
    } catch { error.textContent = t('Не удалось прочитать запись. Проверьте копию в Chrome.') }
  }
  endDrive(s,file?.size ? file : null)
  if (file?.size) $('#result').textContent = await saveCopies(file)
  $('fieldset').disabled = false
  session = null
  $('#lang').disabled=false
  document.body.classList.remove('live')
  meters.forEach(m => m.value = 0)
  history.fill(0)
  draw()
  try {
    await library(s.drive)
    if (s.start) $('details').open = true
  } catch { error.textContent = t('Не удалось открыть список записей.') }
  $('#status').textContent = s.start && !s.failed ? t('Запись завершена') : t('Готово к записи')
  record.textContent = t('Начать запись')
  record.disabled = mic.disabled = false
}
record.onclick = () => session ? stop() : start()
draw()
try {
  root = await navigator.storage.getDirectory()
  await setup()
  await library()
  await select(Number(location.hash.slice(1)))
} catch { error.textContent = t('Локальное хранилище недоступно.') }
