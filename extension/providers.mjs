import {t} from './locale.mjs'
import {DriveError,authorizeDrive,upload,saved,forget} from './drive.mjs'

const microsoft='https://login.microsoftonline.com/consumers/oauth2/v2.0/'
const graph='https://graph.microsoft.com/v1.0/me/drive/special/approot:/'
const dropbox='https://content.dropboxapi.com/2/files/upload_session/'
const providers={
  onedrive:{clientId:'f2976305-7107-4d9a-ab97-5db16b7a8d1b',authorize:microsoft+'authorize',token:microsoft+'token',scope:'https://graph.microsoft.com/Files.ReadWrite.AppFolder'},
  dropbox:{clientId:'qhewat8pc2qhhze',authorize:'https://www.dropbox.com/oauth2/authorize',token:'https://api.dropboxapi.com/oauth2/token',scope:'files.content.write'}
}
export const defaultClientId=provider=>providers[provider]?.clientId ?? ''
export const publicClientId=provider=>localStorage.getItem('client:'+provider) ?? defaultClientId(provider)
export const names={google:t('Google Диск'),onedrive:'OneDrive',dropbox:'Dropbox',icloud:'iCloud Drive'}
const key=(provider,name)=>'transfer:'+provider+':'+name
export const state=(provider,name)=>provider==='google'?saved(name):JSON.parse(localStorage.getItem(key(provider,name))||'{}')
export function clearTransfers(name){
  forget(name)
  for(const provider of Object.keys(providers)) localStorage.removeItem(key(provider,name))
}

const encode=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')
const random=()=>encode(crypto.getRandomValues(new Uint8Array(32)))
const tokens=new Map()
export async function connect(provider,interactive){
  if(provider==='google') return authorizeDrive(interactive)
  const config=providers[provider]
  const client_id=publicClientId(provider)
  if(!config || !client_id) throw new DriveError(t('Откройте настройки облаков и укажите публичный ID для ')+names[provider]+'.')
  const cached=tokens.get(provider)
  if(cached?.client_id===client_id && cached.until>Date.now()) return cached.token
  if(!interactive) throw new DriveError(t('Нужен вход в ')+names[provider]+t('. Нажмите кнопку загрузки.'))
  const redirect_uri=chrome.identity.getRedirectURL(provider)
  const nonce=random(), verifier=random()
  const challenge=encode(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier)))
  const params=new URLSearchParams({client_id,redirect_uri,response_type:'code',scope:config.scope,
    state:nonce,code_challenge:challenge,code_challenge_method:'S256'})
  try{
    const reply=new URL(await chrome.identity.launchWebAuthFlow({url:config.authorize+'?'+params,interactive:true}))
    const code=reply.searchParams.get('code')
    if(reply.origin+reply.pathname!==redirect_uri || reply.searchParams.get('state')!==nonce || !code) throw Error()
    const result=await fetch(config.token,{method:'POST',redirect:'error',credentials:'omit',
      body:new URLSearchParams({client_id,redirect_uri,grant_type:'authorization_code',code,code_verifier:verifier})})
    const data=await result.json()
    if(!result.ok || !data.access_token) throw Error()
    tokens.set(provider,{client_id,token:data.access_token,until:Date.now()+1000*(Number(data.expires_in||3600)-90)})
    return data.access_token
  }catch{throw new DriveError(t('Вход в ')+names[provider]+t(' не завершён. Проверьте ID и адрес перенаправления.'))}
}

export function checkedUploadUrl(value){
  const u=new URL(value)
  if(u.protocol!=='https:' || u.port || u.username || u.password ||
     (u.hostname!=='my.microsoftpersonalcontent.com' && !/\.(1drv\.com|onedrive\.com)$/.test(u.hostname)))
    throw new DriveError(t('Неизвестный адрес загрузки OneDrive.'))
  return u.href
}

export async function transfer(provider,source,interactive,report,signal){
  if(provider==='google') return upload(source,interactive,report,signal)
  const {name}=source
  const session=state(provider,name)
  if(session.id) return session.id
  const store=()=>localStorage.setItem(key(provider,name),JSON.stringify(session))
  const token=await connect(provider,interactive)
  const auth={Authorization:'Bearer '+token}
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
  async function send(url,method,headers,body){
    const r=await fetch(url,{method,headers,body,signal:AbortSignal.any([signal,AbortSignal.timeout(90000)]),credentials:'omit',redirect:'error'})
    if(r.status===401) tokens.delete(provider)
    if(r.status===404 || r.status===410){
      localStorage.removeItem(key(provider,name))
      throw new DriveError(t('Сеанс истёк. Проверьте облако перед новой загрузкой.'))
    }
    if(r.status===429 || r.status>=500) throw Error('Retry')
    if(!r.ok && !(provider==='dropbox' && r.status===409))
      throw new DriveError(names[provider]+t(' — ошибка ')+r.status+t('. Проверьте доступ и свободное место.'))
    return r
  }
  async function db(action,args,data){
    const headers={...auth,'Content-Type':'application/octet-stream',
      'Dropbox-API-Arg':JSON.stringify(args).replace(/[\u007f-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))}
    const r=await send(dropbox+action,'POST',headers,data)
    if(r.status===409){
      const {error}=await r.json()
      const reason=error.lookup_failed||error
      const offset=reason.incorrect_offset?.correct_offset
      if(Number.isSafeInteger(offset) && offset>=0 && offset<=source.size && offset!==session.offset) return {offset}
      if(['not_found','closed'].includes(reason['.tag'])) localStorage.removeItem(key(provider,name))
      throw new DriveError(t('Dropbox не подтвердил запись. Проверьте папку приложения.'))
    }
    return action==='append_v2'?{}:r.json()
  }
  const ms=provider==='onedrive'
  let probe=ms && !!session.uri, failures=0
  while(true){
    signal.throwIfAborted()
    const {size,complete}=source
    if(complete && !size) throw new DriveError(t('Пустой файл.'))
    if(!complete && (ms || size-(session.offset||0)<=262144)){
      report(session.offset||0,size,ms?'queued':'buffer')
      await wait(400)
      continue
    }
    try{
      if(ms && !session.uri){
        const r=await send(graph+encodeURIComponent(name)+':/createUploadSession','POST',
          {...auth,'Content-Type':'application/json'},JSON.stringify({item:{'@microsoft.graph.conflictBehavior':'fail',name}}))
        session.uri=checkedUploadUrl((await r.json()).uploadUrl)
        session.offset=0
        store()
      }
      if(!ms && !session.session_id){
        const init=await db('start',{close:false},new Uint8Array())
        if(!init.session_id) throw new DriveError(t('Не удалось начать загрузку Dropbox.'))
        session.session_id=init.session_id
        session.offset=0
        store()
      }
      if(probe){
        const response=await send(checkedUploadUrl(session.uri),'GET',{})
        session.offset=Number((await response.json()).nextExpectedRanges[0].split('-')[0])
        probe=false
      }
      const offset=session.offset
      if(!Number.isSafeInteger(offset)||offset<0||offset>size || (ms && offset===size))
        throw new DriveError(t('Проверьте размер записи в облаке.'))
      const end=Math.min(size-(complete?0:1),offset+(ms?5:8)*1024*1024)
      const body=await source.read(offset,end)
      if((body.size??body.byteLength)!==end-offset) throw new DriveError(t('Ошибка чтения файла.'))
      report(offset,size,'sending')
      let file
      if(ms){
        const response=await send(checkedUploadUrl(session.uri),'PUT',{'Content-Range':'bytes '+offset+'-'+(end-1)+'/'+size},body)
        const info=await response.json()
        if(response.status===202){
          const next=Number(info.nextExpectedRanges[0].split('-')[0])
          if(next<=offset || next>end) throw new DriveError(t('OneDrive вернул неверный размер.'))
          session.offset=next
        }else file=info
      }else{
        const cursor={session_id:session.session_id,offset}
        const last=complete && end===size
        const result=last?await db('finish',{cursor,commit:{path:'/'+name,mode:'add',autorename:false}},body)
          :await db('append_v2',{cursor,close:false},body)
        if(last && result.offset===undefined) file=result
        else session.offset=result.offset??end
      }
      if(file){
        if(!file.id || Number(file.size)!==size) throw new DriveError(t('Не удалось подтвердить размер файла.'))
        source.checksum=ms ? file.file?.hashes?.sha1Hash : file.content_hash
        localStorage.setItem(key(provider,name),JSON.stringify({id:file.id}))
        return file.id
      }
      store()
      failures=0
    }catch(e){
      signal.throwIfAborted()
      if(e instanceof DriveError) throw e
      if(++failures>4) throw new DriveError(t('Связь прервана. Нажмите кнопку загрузки для повтора.'))
      probe=ms && !!session.uri
      report(session.offset||0,size,'retry')
      await wait(500*2**failures)
    }
  }
}
