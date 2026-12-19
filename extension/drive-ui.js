import {upload, saved, DriveError, authorizeDrive} from './drive.mjs'
document.querySelector("#setup").hidden = Boolean(chrome.runtime.getManifest().oauth2?.client_id)

const jobs = new Map()
const mode = document.querySelector('#driveMode')
const hint = document.querySelector('#driveHint')
const action = document.querySelector('#driveLive')
const messages = {
  manual:'Только по кнопке. Локальная копия останется в Chrome.',
  after:'Каждая новая запись отправится на Диск после остановки.',
  live:'Каждая новая запись отправляется на Диск с начала звонка.'
}
mode.value = localStorage.driveMode || 'manual'
hint.textContent = messages[mode.value]
mode.onchange = async () => {
  const value = mode.value
  mode.disabled = true
  try {
    if (value !== 'manual') await authorizeDrive(true)
    localStorage.driveMode = value
    hint.textContent = messages[value]
  } catch (e) {
    mode.value = localStorage.driveMode || 'manual'
    hint.textContent = e.message
  } finally { mode.disabled = false }
}
export const driveMode = () => localStorage.driveMode || 'manual'
export const busy = name => name ? jobs.has(name) : jobs.size > 0
const mb = bytes => (bytes/1048576).toFixed(1)+' МБ'

function render(name) {
  const job = jobs.get(name)
  for (const box of document.querySelectorAll('.transfer')) {
    if (box.dataset.name !== name) continue
    const button = box.querySelector('button')
    const text = box.querySelector('span')
    const remove = box.closest('.file')?.querySelector('.remove')
    if (remove) remove.disabled = Boolean(job)
    const {id,uri} = saved(name)
    button.hidden = Boolean(id)
    button.textContent = job ? 'Пауза' : uri ? 'Продолжить' : 'Загрузить на Google Диск'
    text.textContent = job?.message || box.dataset.note || ''
    if (id) {
      const link = document.createElement('a')
      link.href = 'https://drive.google.com/open?id='+encodeURIComponent(id)
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      link.textContent = 'Открыть на Google Диске ↗'
      text.replaceChildren(link)
    }
  }
}

function launch(source, interactive) {
  const {name} = source
  if (busy(name)) return
  source.note = ''
  const job = {controller:new AbortController(), message:'Подключение к Google Диску…'}
  jobs.set(name,job)
  render(name)
  const progress = (offset,size,phase) => {
    job.message = phase === 'retry' ? 'Повторное подключение…' :
      phase === 'buffer' ? 'Передано '+mb(offset)+' · ждём данные' :
      'Передано '+mb(offset)+' из '+mb(size)
    render(name)
  }
  upload(source,interactive,progress,job.controller.signal).catch(e => {
    const message = job.controller.signal.aborted ? 'Передача приостановлена.' :
      e instanceof DriveError ? e.message : 'Ошибка загрузки. Локальная запись сохранена.'
    for (const box of document.querySelectorAll('.transfer')) {
      if (box.dataset.name === name) box.dataset.note = message
    }
    source.note = message
  }).finally(() => {
    jobs.delete(name)
    render(name)
  })
}

function attach(box,source) {
  const button = document.createElement('button')
  button.type = 'button'
  box.dataset.name = source.name
  box.dataset.note = source.note || ''
  box.replaceChildren(button,document.createElement('span'))
  button.onclick = () => {
    const job = jobs.get(source.name)
    if (job) job.controller.abort()
    else launch(source,true)
  }
}
export function attachFile(row,file,note) {
  const box = document.createElement('div')
  box.className = 'transfer'
  attach(box,{name:file.name,size:file.size,complete:true,read:(a,b)=>file.slice(a,b),note})
  row.append(box)
  render(file.name)
}
export function liveDrive(s) {
  s.drive = {
    name:s.name,size:0,complete:false,
    async read(start,end) {
      if (s.closing) await s.closing
      if (this.complete) return this.file.slice(start,end)
      return new Promise((resolve,reject) => {
        s.pending = {resolve,reject}
        s.worker.postMessage({start,end})
      })
    }
  }
  attach(action,s.drive)
  action.hidden = false
  render(s.name)
  action.querySelector('button').addEventListener('click',()=>{s.manual = true})
  if (s.mode === 'live') launch(s.drive,false)
}
export function endDrive(s,file) {
  action.hidden = true
  action.replaceChildren()
  delete action.dataset.name
  if (!file) {
    jobs.get(s.name)?.controller.abort()
    s.pending?.reject(Error('Disk failure'))
  } else {
    Object.assign(s.drive,{file,size:file.size,complete:true})
    if (s.mode === 'after' && !s.manual && !busy(s.name)) launch(s.drive,false)
  }
  s.release?.()
}
