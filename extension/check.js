import {upload,authorizeDrive,forget,DriveError} from './drive.mjs'

const button = document.querySelector('button')
const result = document.querySelector('#result')
const link = document.querySelector('a')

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
      ctx.fillText('Callnote Local  /  Drive test',100,290)
      await new Promise(resolve=>setTimeout(resolve,35))
    }
    recorder.stop()
    await finished
    return new Blob(parts,{type:'video/webm'})
  } finally {stream.getTracks().forEach(track=>track.stop())}
}

button.onclick = async () => {
  button.disabled = true
  link.hidden = true
  const name = 'Callnote-video-test-'+Date.now()+'.webm'
  try {
    result.textContent = 'Подключение…'
    await authorizeDrive(true)
    result.textContent = 'Создаём тестовое видео…'
    const file = await sample()
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()))
    const checksum = Array.from(hash,n=>n.toString(16).padStart(2,'0')).join('')
    const source = {name,size:file.size,complete:file.size<=262144,read:(a,b)=>file.slice(a,b)}
    const id = await upload(source,false,(offset,size,phase)=>{
      result.textContent = phase==='retry'?'Повторная попытка…':'Передано '+offset+' из '+size+' байт'
      if (phase==='buffer') source.complete = true
    },new AbortController().signal)
    link.href = 'https://drive.google.com/open?id='+id
    link.hidden = false
    result.textContent = name+' · '+file.size+' байт. '+(source.checksum === checksum ?
      'Контрольная сумма SHA-256 совпала.' : source.checksum ? 'Контрольная сумма не совпала.' : 'Google не вернул контрольную сумму.')
  } catch (e) {
    result.textContent = e instanceof DriveError ? e.message : 'Не удалось завершить проверку.'
  } finally {
    forget(name)
    button.disabled = false
  }
}
