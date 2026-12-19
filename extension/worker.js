let opening = false
chrome.action.onClicked.addListener(async tab => {
  if (opening) return
  opening = true
  try {
    const url = chrome.runtime.getURL('recorder.html')
    const existing = (await chrome.runtime.getContexts({contextTypes:['TAB']})).find(c=>c.documentUrl?.split('#')[0] === url)
    if (existing) {
      await chrome.windows.update(existing.windowId, {focused: true})
      await chrome.tabs.update(existing.tabId, {active: true})
      await chrome.runtime.sendMessage({target: tab.id}).catch(() => {})
      return
    }
    await chrome.windows.create({
      type: 'popup', url: url + '#' + tab.id, width: 430, height: 775
    })
  } finally {
    opening = false
  }
})
