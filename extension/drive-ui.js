import {t} from './locale.mjs'
import {DriveError} from './drive.mjs'
import {names,connect,state,transfer} from './providers.mjs'
const picker = document.querySelector('#provider')
const buttons = new WeakMap()
const jobs = new Map()
const mode = document.querySelector('#driveMode')
const hint = document.querySelector('#driveHint')
const action = document.querySelector('#driveLive')
picker.value = localStorage.provider || 'google'
const provider = () => picker.value
function explain(){
  const target=provider()
  const name=names[target]
  const apple=target==='icloud'
  mode.disabled=apple
  mode.querySelector('[value=live]').disabled=apple || target==='onedrive'
  hint.textContent = apple ? t('Скачайте файл и загрузите его на iCloud.com. Для автоматической копии выберите папку iCloud Drive в Finder.') :
    mode.value==='live' ? t('Новые записи будут отправляться в ')+name+t(' с начала звонка.') :
    mode.value==='after' ? t('Новые записи будут отправляться в ')+name+t(' после остановки.') :
    t('Только по кнопке. Локальная копия останется в Chrome.')
}
mode.value = provider()==='icloud' ? 'manual' : localStorage.driveMode || 'manual'
explain()
picker.onchange=()=>{
  localStorage.provider=provider()
  localStorage.driveMode=mode.value='manual'
  explain()
  for (const box of document.querySelectorAll('.transfer[data-name]')) render(box.dataset.name)
}
mode.onchange = async () => {
  const value = mode.value
  mode.disabled = picker.disabled = true
  const record=document.querySelector("#record")
  const disabled=record.disabled
  record.disabled=true
  try {
    if (value !== 'manual') await connect(provider(),true)
    localStorage.driveMode = value
    explain()
  } catch (e) {
    mode.value = localStorage.driveMode || 'manual'
    hint.textContent = e.message
  } finally { mode.disabled = picker.disabled = false; record.disabled=disabled }
}
export const driveMode = () => mode.value
export async function prepareTransfer(s){
  if (s.mode==='manual' || provider()==='google') return
  try { await connect(provider(),true) }
  catch {
    mode.value=localStorage.driveMode=s.mode='manual'
    hint.textContent=t('Не удалось подключиться. Запись останется локальной, отправка вручную.')
  }
}
export const busy = name => name ? jobs.has(name) : jobs.size > 0
const mb = bytes => (bytes/1048576).toFixed(1)+t(' МБ')

function render(name) {
  const job = jobs.get(name)
  for (const box of document.querySelectorAll('.transfer')) {
    if (box.dataset.name !== name) continue
    const button = box.querySelector('button')
    const text = box.querySelector('span')
    const remove = box.closest('.file')?.querySelector('.remove')
    if (remove) remove.disabled = Boolean(job)
    const target=job?.target || provider()
    const {id,uri,session_id} = state(target,name)
    const source=buttons.get(box)
    if (target==='icloud') {
      button.hidden=!source?.complete
      button.textContent=t('Скачать и открыть iCloud.com')
      text.textContent=t('Загрузите скачанный файл на сайте Apple.')
      continue
    }
    button.hidden = Boolean(id)
    button.textContent = job ? t('Пауза') : (uri||session_id) ? t('Продолжить') :
      target==='onedrive' && !source.complete ? t('Отправить в OneDrive после остановки') : t('Загрузить на ')+names[target]
    text.textContent = job ? names[target]+' · '+job.message : box.dataset.note || ''
    if (id && target!=='google') text.textContent=t('Сохранено в ')+names[target]+' · '+name
    else if (id) {
      const link = document.createElement('a')
      link.href = 'https://drive.google.com/open?id='+encodeURIComponent(id)
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      link.textContent = t('Открыть на Google Диске ↗')
      text.replaceChildren(link)
    }
  }
}

function launch(source, interactive) {
  const {name} = source
  if (busy(name)) return
  source.note = ''
  const target = provider()
  const job = {target,controller:new AbortController(), message:t('Подключение…')}
  jobs.set(name,job)
  render(name)
  const progress = (offset,size,phase) => {
    job.message = phase === 'queued' ? t('В очереди до остановки') : phase === 'retry' ? t('Повторное подключение…') :
      phase === 'buffer' ? t('Передано ')+mb(offset)+t(' · ждём данные') :
      t('Передано ')+mb(offset)+t(' из ')+mb(size)
    render(name)
  }
  transfer(target,source,interactive,progress,job.controller.signal).catch(e => {
    const message = job.controller.signal.aborted ? t('Передача приостановлена.') :
      e instanceof DriveError ? e.message : t('Ошибка загрузки. Локальная запись сохранена.')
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
  buttons.set(box,source)
  box.dataset.name = source.name
  box.dataset.note = source.note || ''
  box.replaceChildren(button,document.createElement('span'))
  button.onclick = () => {
    const job = jobs.get(source.name)
    if (job) job.controller.abort()
    else if(provider()==='icloud'){
      box.closest('.file').querySelector('a[download]').click()
      chrome.tabs.create({url:'https://www.icloud.com/iclouddrive/'})
    } else launch(source,true)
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
