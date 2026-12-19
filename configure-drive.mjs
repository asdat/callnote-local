import {readFileSync,writeFileSync} from 'node:fs'
const id = process.argv[2]
if (!/^\d+-[a-z0-9-]+\.apps\.googleusercontent\.com$/.test(id)) {
  throw Error('Expected the public Chrome Extension OAuth client ID, not a secret.')
}
const path = new URL('./extension/manifest.json',import.meta.url)
const manifest = JSON.parse(readFileSync(path))
manifest.oauth2 = {client_id:id,scopes:['https://www.googleapis.com/auth/drive.file']}
writeFileSync(path,JSON.stringify(manifest,null,2)+'\n')
console.log('Reload Callnote Local in chrome://extensions.')
