// A dedicated worker keeps synchronous file writes off the UI thread.
let handle
let offset = 0
onmessage = async ({data}) => {
  try {
    if (typeof data === 'string') {
      const root = await navigator.storage.getDirectory()
      const file = await root.getFileHandle(data, {create:true})
      handle = await file.createSyncAccessHandle()
      postMessage('ready')
    } else if (data === null) {
      handle.close()
      postMessage('closed')
    } else {
      const written = handle.write(data, {at:offset})
      if (written !== data.byteLength) throw Error('Short write')
      offset += written
      handle.flush()
    }
  } catch {
    try { handle?.close() } catch {}
    postMessage('failed')
  }
}
