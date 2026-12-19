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
const urls = []
const pad = n => String(n).padStart(2, '0')
const clock = seconds => [Math.floor(seconds/3600), Math.floor(seconds/60)%60, seconds%60].map(pad).join(':')

async function select(id) {
  if (session) return
  target = id
  record.disabled = true
  try {
    const tab = await chrome.tabs.get(id)
    const url = tab.url ? new URL(tab.url) : {protocol:'https:',host:'Вкладка звонка'}
    if (!['http:', 'https:'].includes(url.protocol)) throw Error()
    if (id !== target) return
    $('#source').textContent = url.host
    error.textContent = ''
    record.disabled = !root
  } catch {
    $('#source').textContent = 'Нет вкладки'
    error.textContent = 'Нажмите значок расширения на вкладке со звонком.'
  }
}
chrome.runtime.onMessage.addListener(({target}) => { select(target) })
chrome.tabs.onRemoved.addListener(id => {
  if (id === target && session) stop('Вкладка закрыта.')
})
chrome.tabs.onUpdated.addListener((id, change) => {
  if (id === target && session && change.status === 'loading') stop('Страница меняется. Проверьте вкладку перед новой записью.')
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
    title.textContent = new Date(file.lastModified).toLocaleString('ru') + ' · ' + Math.ceil(file.size/1024) + ' КБ'
    const link = document.createElement('a')
    link.textContent = 'Скачать'
    link.download = file.name
    link.href = URL.createObjectURL(file)
    urls.push(link.href)
    const player = document.createElement(file.name.startsWith('Callnote-video-') ? 'video' : 'audio')
    player.controls = true
    player.preload = 'none'
    player.src = link.href
    const remove = document.createElement('button')
    remove.className = 'remove'
    remove.textContent = 'Удалить'
    remove.onclick = async () => {
      if (busy(file.name)) return
      if (!confirm('Удалить копию из Chrome? Скачанный файл останется.')) return
      try {
        player.pause()
        await root.removeEntry(file.name)
        clearTransfers(file.name)
        await library()
      } catch { error.textContent = 'Не удалось удалить запись.' }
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
  $('time').textContent = clock(Math.floor((Date.now()-s.start)/1000))
}

function connect(s, stream, monitor) {
  const source = s.ctx.createMediaStreamSource(stream)
  if (monitor) source.connect(s.ctx.destination)
  const meter = s.ctx.createAnalyser()
  source.connect(meter).connect(s.mix)
  s.inputs.push({meter,data:new Float32Array(meter.fftSize)})
  stream.getAudioTracks()[0].onended = () => {
    if (session === s) stop('Источник звука отключён.')
  }
}

function disk(s) {
  const worker = s.worker = new Worker('disk.js')
  return new Promise((resolve,reject) => {
    const fail = () => {
      s.failed = true
      reject(Error('disk'))
      stop('Ошибка записи на диск. Проверьте свободное место и сохранённый фрагмент.')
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
  record.disabled = true
  mic.disabled = true
  $('fieldset').disabled = true
  $('#result').textContent = ''
  const height = Number(quality.value)
  error.textContent = ''
  $('#status').textContent = 'Подключение…'
  $('time').textContent = clock(0)
  $('details').open = false
  document.querySelectorAll('audio,video').forEach(player => player.pause())
  let message = 'Не удалось включить микрофон. Проверьте разрешения Chrome и macOS.'
  try {
    await prepareTransfer(s)
    try { await authorize() } catch (e) {
      message = e.message
      throw e
    }
    s.ctx = new AudioContext()
    await s.ctx.resume()
    if (mic.checked) {
      s.mic = await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true}})
      s.streams.push(s.mic)
    }
    message = 'Откройте вкладку звонка и нажмите значок Callnote ещё раз.'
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
    message = 'Не удалось начать запись. Проверьте свободное место.'
    const output = new MediaStream(s.mix.stream.getAudioTracks())
    if (height) {
      const [video] = tab.getVideoTracks()
      video.onended = () => { if (session === s) stop('Видео отключено.') }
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
      }).catch(() => stop('Ошибка обработки звука. Проверьте фрагмент.'))
    }
    recorder.onerror = () => stop('Запись прервалась. Проверьте фрагмент.')
    recorder.onstop = () => finish(s)
    recorder.start(2000)
    s.start = Date.now()
    liveDrive(s)
    s.timer = setInterval(() => update(s),60)
    document.body.classList.add('live')
    $('#status').textContent = 'Идёт запись'
    record.textContent = 'Остановить и сохранить'
    record.disabled = false
    mic.disabled = !s.mic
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
  if (session?.mic) session.mic.getAudioTracks()[0].enabled = mic.checked
}
function stop(reason) {
  const s = session
  if (!s || s.stopping) return
  if (reason) error.textContent = reason
  if (!s.start) { s.cancelled = true; return }
  s.stopping = true
  record.disabled = true
  $('#status').textContent = 'Сохранение…'
  if (s.recorder.state !== 'inactive') s.recorder.stop()
}

async function finish(s) {
  clearInterval(s.timer)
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
    } catch { error.textContent = 'Не удалось прочитать запись. Проверьте копию в Chrome.' }
  }
  endDrive(s,file?.size ? file : null)
  if (file?.size) $('#result').textContent = await saveCopies(file)
  $('fieldset').disabled = false
  session = null
  document.body.classList.remove('live')
  meters.forEach(m => m.value = 0)
  history.fill(0)
  draw()
  try {
    await library(s.drive)
    if (s.start) $('details').open = true
  } catch { error.textContent = 'Не удалось открыть список записей.' }
  $('#status').textContent = s.start && !s.failed ? 'Запись завершена' : 'Готово к записи'
  record.textContent = 'Начать запись'
  record.disabled = mic.disabled = false
}
record.onclick = () => session ? stop() : start()
draw()
try {
  root = await navigator.storage.getDirectory()
  await setup()
  await library()
  await select(Number(location.hash.slice(1)))
} catch { error.textContent = 'Локальное хранилище недоступно.' }
