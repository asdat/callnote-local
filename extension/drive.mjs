import {t} from './locale.mjs'
const endpoint = 'https://www.googleapis.com/upload/drive/v3/files'
const block = 256 * 1024
const chunk = 8 * 1024 * 1024
const key = name => 'drive:' + name
export const saved = name => JSON.parse(localStorage.getItem(key(name)) || '{}')
export const forget = name => localStorage.removeItem(key(name))
const remember = (name, value) => localStorage.setItem(key(name), JSON.stringify(value))

export class DriveError extends Error {}

export async function authorizeDrive(interactive) {
  if (!chrome.runtime.getManifest().oauth2?.client_id) {
    throw new DriveError(t('Сначала нажмите «Настроить Google Диск».'))
  }
  try {
    const {token} = await chrome.identity.getAuthToken({interactive})
    if (token) return token
  } catch {}
  throw new DriveError(t('Войдите в Chrome и разрешите доступ к Google Диску. Повторите загрузку вручную.'))
}

function validate(uri) {
  const url = new URL(uri)
  if (url.origin !== 'https://www.googleapis.com' || url.pathname !== '/upload/drive/v3/files' ||
      url.username || url.password || !url.searchParams.get('upload_id')) {
    throw new DriveError(t('Неверный адрес сеанса Google Drive.'))
  }
  return url.href
}

// Live sources expose only bytes already flushed to disk. Reserve the tail so
// the last PUT always carries data and an exact total, even at block boundaries.
export function nextRange(offset, size, complete) {
  const available = size - offset
  if (available < 0) throw new DriveError(t('Размер локальной записи изменился.'))
  const length = complete ? available : Math.floor((available - 1) / block) * block
  if (length <= 0) return null
  const end = offset + Math.min(chunk,length)
  return {end, header:'bytes '+offset+'-'+(end-1)+'/'+(complete ? size : '*')}
}

export async function upload(source, interactive, report, signal) {
  const {name} = source
  const state = saved(name)
  if (state.id) return state.id
  let uri = state.uri && validate(state.uri)
  let offset = 0, probe = Boolean(uri), failures = 0
  let token = await authorizeDrive(interactive)
  const mime = name.startsWith('Callnote-video-') ? 'video/webm' : 'audio/webm'
  const wait = ms => new Promise(resolve => setTimeout(resolve,ms))
  async function send(url, method, headers, body) {
    for (let attempt=0; ; attempt++) {
      signal.throwIfAborted()
      const timeout = new AbortController()
      const cancel = () => timeout.abort()
      signal.addEventListener('abort',cancel,{once:true})
      const timer = setTimeout(cancel,90000)
      let response
      try {
        response = await fetch(url,{method,headers:{...headers,Authorization:'Bearer '+token},
          body,credentials:'omit',redirect:'error',signal:timeout.signal})
      } finally {
        clearTimeout(timer)
        signal.removeEventListener('abort',cancel)
      }
      if (response.status !== 401 || attempt) return response
      await chrome.identity.removeCachedAuthToken({token})
      token = await authorizeDrive(false)
    }
  }
  while (true) {
    signal.throwIfAborted()
    const {size,complete} = source
    if (complete && !size) throw new DriveError(t('Запись пуста.'))
    const range = probe ? null : nextRange(offset,size,complete)
    if (!probe && !range) {
      if (complete) throw new DriveError(t('Проверьте завершение загрузки в Google Drive.'))
      report(offset,size,'buffer')
      await wait(500)
      continue
    }
    const data = range ? await source.read(offset,range.end) : null
    if (range && (data.size ?? data.byteLength) !== range.end-offset) throw new DriveError(t('Ошибка чтения записи.'))
    try {
      if (!uri) {
        const init = await send(endpoint+'?uploadType=resumable&fields=id,size,sha256Checksum','POST',{
          'Content-Type':'application/json; charset=UTF-8','X-Upload-Content-Type':mime
        },JSON.stringify({name,mimeType:mime}))
        if (!init.ok) throw httpError(init.status)
        uri = validate(init.headers.get('Location'))
        remember(name,{uri})
      }
      report(offset,size,'sending')
      const response = await send(uri,'PUT',{
        'Content-Type':mime,'Content-Range':probe ? 'bytes */'+(complete ? size : '*') : range.header
      },data)
      if (response.status === 200 || response.status === 201) {
        const {id,size:storedSize,sha256Checksum} = await response.json()
        source.checksum = sha256Checksum
        if (storedSize !== undefined && Number(storedSize) !== size) throw new DriveError(t('Размер файла на Диске отличается.'))
        if (!complete || !/^[\w-]+$/.test(id || '')) throw new DriveError(t('Проверьте файл на Google Диске.'))
        remember(name,{id})
        return id
      }
      if (response.status === 404 || response.status === 410) {
        forget(name)
        throw new DriveError(t('Сеанс истёк. Проверьте Диск перед повторной отправкой.'))
      }
      if (response.status !== 308) throw httpError(response.status)
      const header = response.headers.get('Range')
      const accepted = header ? Number(/^bytes=0-(\d+)$/.exec(header)?.[1])+1 : 0
      if (!Number.isSafeInteger(accepted) || accepted < offset || accepted > (range?.end ?? size)) {
        throw new DriveError(t('Google Drive вернул неожиданный размер файла.'))
      }
      if (accepted > offset) failures = 0
      else if (!probe) throw Error('No progress')
      offset = accepted
      probe = false
    } catch (e) {
      signal.throwIfAborted()
      if (e instanceof DriveError) throw e
      if (++failures > 5) throw new DriveError(t('Передача прервана. Нажмите «Продолжить» после восстановления связи.'))
      probe = Boolean(uri)
      report(offset,size,'retry')
      await wait(500 * 2**failures)
    }
  }
}

function httpError(status) {
  if (status === 429 || status >= 500) return Error('Retry')
  return new DriveError(t('Ошибка Google Drive (')+status+t('). Проверьте доступ и свободное место.'))
}
