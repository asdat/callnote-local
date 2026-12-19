const keys = ['local','cloud']
const labels = {local:'Основная папка',cloud:'Облачная папка'}
const folders = {}
const access = {mode:'readwrite'}
const element = id => document.getElementById(id)
let db

function remember(key,handle) {
  return new Promise((resolve,reject) => {
    const tx = db.transaction('folders','readwrite')
    const store = tx.objectStore('folders')
    if (handle) store.put(handle,key)
    else store.delete(key)
    tx.oncomplete = resolve
    tx.onabort = () => reject(tx.error)
  })
}

function render() {
  for (const key of keys) {
    element(key).textContent = folders[key]?.name || (key === 'local' ? 'Выбрать папку' : 'Подключить папку')
    element(key+'Reset').hidden = !folders[key]
  }
  element('hint').textContent = [
    folders.local ? '' : 'Для автосохранения выберите ~/Movies/Callnote.',
    folders.cloud ? 'Синхронизацией управляет приложение облачного диска.' :
      'Для облачной копии выберите папку Google Drive, OneDrive, Dropbox или iCloud Drive в Finder.'
  ].join(' ').trim()
}

async function change(key,reset) {
  const panel = document.querySelector('fieldset')
  panel.disabled = element('record').disabled = true
  try {
    const handle = reset ? null : await window.showDirectoryPicker({
      ...access,id:key,startIn:key === 'local' ? 'videos' : 'documents'
    })
    const other = folders[key === 'local' ? 'cloud' : 'local']
    if (handle && other && await handle.isSameEntry(other)) {
      element('error').textContent = 'Для второй копии выберите другую папку.'
      return
    }
    await remember(key,handle)
    folders[key] = handle
    element('error').textContent = ''
    render()
  } catch (e) {
    if (e.name !== 'AbortError') element('error').textContent = 'Нет доступа к папке. Выберите другую папку с правом записи.'
  } finally {
    panel.disabled = element('record').disabled = false
  }
}

export async function setup() {
  db = await new Promise((resolve,reject) => {
    const req = indexedDB.open('callnote',1)
    req.onupgradeneeded = () => req.result.createObjectStore('folders')
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  for (const key of keys) {
    folders[key] = await new Promise((resolve,reject) => {
      const req = db.transaction('folders').objectStore('folders').get(key)
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    element(key).onclick = () => change(key,false)
    element(key+'Reset').onclick = () => change(key,true)
  }
  render()
  document.querySelector('fieldset').disabled = false
}

export async function authorize() {
  for (const key of keys) {
    const dir = folders[key]
    if (!dir) continue
    try {
      if (await dir.requestPermission(access) === 'granted') continue
    } catch {}
    throw Error(labels[key]+' «'+dir.name+'» недоступна. Выберите её заново или отключите кнопкой ×.')
  }
}

export async function saveCopies(file) {
  const messages = []
  for (const key of keys) {
    const dir = folders[key]
    if (!dir) continue
    const label = labels[key]+' «'+dir.name+'»'
    try {
      const handle = await dir.getFileHandle(file.name,{create:true})
      if ((await handle.getFile()).size) throw Error('Name collision')
      await file.stream().pipeTo(await handle.createWritable())
      if ((await handle.getFile()).size !== file.size) throw Error('Size mismatch')
      messages.push(label+' — сохранено.')
    } catch {
      messages.push(label+' — ошибка. Скачайте копию из Chrome.')
    }
  }
  return messages.join('\n') || 'Сохранено только в Chrome.'
}
