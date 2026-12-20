import {translations} from './translations.mjs'

const supported=['en','uk','pl','ru']
const browser=typeof document!=='undefined'
const requested=browser ? localStorage.language || chrome.i18n.getUILanguage().split('-')[0] : 'ru'
const language=supported.includes(requested) ? requested : 'en'
const column=supported.indexOf(language)
export const t=text=>translations[text]?.[column] ?? text

if(browser){
  document.documentElement.lang=language
  const walker=document.createTreeWalker(document.documentElement,NodeFilter.SHOW_TEXT)
  while(walker.nextNode()){
    const node=walker.currentNode
    const text=node.data.trim()
    if(text && Object.hasOwn(translations,text)) node.data=node.data.replace(text,()=>t(text))
  }
  for(const node of document.querySelectorAll('[aria-label]')) node.ariaLabel=t(node.ariaLabel)
  const select=document.querySelector('#lang')
  if(select){
    select.value=language
    select.onchange=()=>{
      localStorage.language=select.value
      location.reload()
    }
  }
}
