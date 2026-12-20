import {t} from './locale.mjs'
import {publicClientId,defaultClientId} from './providers.mjs'

document.querySelector('#extensionId').textContent = chrome.runtime.id
const link = document.querySelector('#manifest')
const client = document.querySelector('#client')
client.oninput = () => {
  const id = client.value.trim()
  if (link.href) URL.revokeObjectURL(link.href)
  link.hidden = !/^\d+-[a-z0-9-]+\.apps\.googleusercontent\.com$/.test(id)
  if (link.hidden) return
  const manifest = chrome.runtime.getManifest()
  manifest.oauth2 = {client_id:id,scopes:['https://www.googleapis.com/auth/drive.file']}
  link.href = URL.createObjectURL(new Blob([JSON.stringify(manifest,null,2)],{type:'application/json'}))
}

document.querySelector('#dbRedirect').textContent=chrome.identity.getRedirectURL('dropbox')
document.querySelector('#msRedirect').textContent=chrome.identity.getRedirectURL('onedrive')
const providers=['dropbox','onedrive']
for(const id of providers){
  const field=document.getElementById(id)
  field.value=publicClientId(id)
  document.getElementById('reset-'+id).onclick=()=>{
    field.value=defaultClientId(id)
    document.querySelector('#saved').textContent=t('Чтобы применить изменения, нажмите «Сохранить».')
  }
}
document.querySelector('#saveCloud').onclick=()=>{
  const keys=providers.map(id=>document.getElementById(id).value.trim())
  const message=document.querySelector('#saved')
  if((keys[0]&&!/^[a-z0-9]{8,30}$/i.test(keys[0])) ||
     (keys[1]&&!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(keys[1]))){
    message.textContent=t('Проверьте формат публичных ID.')
    return
  }
  providers.forEach((id,i)=>localStorage.setItem('client:'+id,keys[i]))
  message.textContent=t('Сохранено. Пустое поле отключает сервис.')
}
