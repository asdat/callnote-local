import {t} from './locale.mjs'
import {DriveError} from './drive.mjs'

import {transfer,clearTransfers,connect} from './providers.mjs'

const buttons = document.querySelectorAll('button')
const result = document.querySelector('#result')
const link = document.querySelector('#open')

async function sample() {
  const canvas = document.createElement('canvas')
  canvas.width = 960
  canvas.height = 540
  const ctx = canvas.getContext('2d')
  const stream = canvas.captureStream(30)
  const recorder = new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:2400000})
  const parts = []
  recorder.ondataavailable = ({data}) => parts.push(data)
  const finished = new Promise((resolve,reject)=>{
    recorder.onstop = resolve
    recorder.onerror = reject
  })
  recorder.start()
  try {
    for (let frame=0;frame<80;frame++) {
      for (let i=0;i<500;i++) {
        ctx.fillStyle = 'hsl('+Math.random()*360+' 55% 40%)'
        ctx.fillRect(Math.random()*960,Math.random()*540,48,48)
      }
      ctx.fillStyle = '#17181b'
      ctx.fillRect(0,200,960,140)
      ctx.fillStyle = '#ff7865'
      ctx.font = 'bold 52px system-ui'
      ctx.fillText('Callnote Local  /  Cloud test',100,290)
      await new Promise(resolve=>setTimeout(resolve,35))
    }
    recorder.stop()
    await finished
    return new Blob(parts,{type:'video/webm'})
  } finally {stream.getTracks().forEach(track=>track.stop())}
}

const digest = async (data,algorithm='SHA-256') => new Uint8Array(await crypto.subtle.digest(algorithm,data))
async function checksum(provider,file) {
  let hash
  if (provider==='dropbox') {
    const block=4*1024*1024
    const hashes=new Uint8Array(Math.ceil(file.size/block)*32)
    for(let i=0;i<file.size;i+=block)
      hashes.set(await digest(await file.slice(i,i+block).arrayBuffer()),i/block*32)
    hash=await digest(hashes)
  } else {
    hash=await digest(await file.arrayBuffer(),provider==='onedrive'?'SHA-1':'SHA-256')
  }
  return Array.from(hash,n=>n.toString(16).padStart(2,'0')).join('')
}

async function verify(provider,file,name,item) {
  const status=document.getElementById(provider)
  if(provider==='google') link.hidden=true
  try {
    status.textContent=t('Подключение…')
    await connect(provider,true)
    const source={name,size:file.size,complete:false,read:(a,b)=>file.slice(a,b)}
    const id=await transfer(provider,source,false,(offset,size,phase)=>{
      status.textContent=phase==='retry'?t('Повторная попытка…'):t('Передано ')+offset+t(' из ')+size+t(' байт')
      if(phase==='buffer'||phase==='queued') source.complete=true
    },new AbortController().signal)
    if(provider==='google') {
      link.href='https://drive.google.com/open?id='+id
      link.hidden=false
    }
    item.dataset.uploaded='true'
    item.textContent=t('Загружено')
    if(!source.checksum) {
      status.textContent=t('Файл загружен. Сервис не вернул контрольную сумму для сравнения.')
      return
    }
    const expected=await checksum(provider,file)
    status.textContent=source.checksum.toLowerCase()===expected ?
      t('Файл загружен. Контрольная сумма совпала.') : t('Ошибка проверки. Контрольная сумма не совпала.')
  } catch(e) {
    status.textContent=e instanceof DriveError ? e.message : t('Не удалось завершить проверку.')
  } finally {clearTransfers(name)}
}

let file,name
for(const button of buttons) button.onclick=async()=>{
  for(const item of buttons) item.disabled=true
  try {
    if(!file) {
      result.textContent=t('Создаём тестовое видео…')
      const video=await sample()
      if(!video.size) throw Error()
      file=video
      name='Callnote-video-test-'+Date.now()+'.webm'
      result.textContent=name+' · '+file.size+t(' байт')
    }
    const selected=button.dataset.provider
    for(const provider of selected?[selected]:['google','dropbox','onedrive']){
      const item=document.querySelector('[data-provider="'+provider+'"]')
      if(item.dataset.uploaded) continue
      await verify(provider,file,name,item)
    }
  } catch {result.textContent=t('Не удалось создать видео. Повторите проверку.')}
  finally {
    for(const item of buttons) item.disabled=!!item.dataset.uploaded
    document.querySelector('#record').disabled=!document.querySelector('[data-provider]:enabled')
  }
}
