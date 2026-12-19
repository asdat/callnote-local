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
