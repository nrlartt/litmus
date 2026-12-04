import './style.css'
import './site.css'
import {mountWallet,onWalletChange} from './wallet-connect'
type Route='film'|'forest'|'weather'|'music'
const path=location.pathname.replace(/^\/|\/$/g,'')
const route:Route=path==='sound'?'music':['forest','weather','music'].includes(path)?path as Route:'film'
if(path==='sound')history.replaceState(null,'','/music'+location.search)
const tr=false
const labels={film:'Film',forest:'Long Tail Forest',weather:'Weather',music:'Music'}
document.documentElement.lang='en'
document.title=labels[route]+' · Wallet Portrait'
document.body.dataset.route=route==='music'?'sound':route
for(const a of document.querySelectorAll<HTMLAnchorElement>('a[data-route]')){
  const key=a.dataset.route as Route
  a.textContent=labels[key]
  if(key===route)a.setAttribute('aria-current','page')
}
document.querySelector('.skip-link')!.textContent='Skip to content'
document.querySelector('nav')!.ariaLabel='Main navigation'
const walletCleanup=mountWallet()
window.addEventListener('pagehide',walletCleanup,{once:true})
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()})
async function start(){
  if(route==='film'){
    const {startStudio}=await import('./main')
    await startStudio()
    let previous:string|null=null
    const unwatch=onWalletChange(value=>{
      const input=document.getElementById('address') as HTMLInputElement
      if(value){input.value=value.address;input.dispatchEvent(new Event('input'));previous=value.address
        if(sessionStorage.getItem('portrait-use-wallet')==='film'){sessionStorage.removeItem('portrait-use-wallet');(document.getElementById('wallet-form') as HTMLFormElement).requestSubmit()}
      }else if(input.value===previous){input.value='';previous=null}
    })
    window.addEventListener('pagehide',unwatch,{once:true})
    return
  }
  const root=document.querySelector('main')!
  document.getElementById('theater')?.remove()
  root.className='lab-page';root.replaceChildren()
  const loading=document.createElement('div');loading.className='lab-loading';loading.setAttribute('role','status')
  const h=document.createElement('h1');h.textContent=labels[route]
  const note=document.createElement('p');note.textContent=tr?'Solana piyasa gözlemleri alınıyor…':'Reading Solana market observations…'
  const skeleton=document.createElement('div');skeleton.className='lab-skeleton';skeleton.ariaHidden='true'
  loading.append(h,note,skeleton);root.append(loading)
  try{
    const r=await fetch('/api/market',{signal:AbortSignal.timeout(35000)});if(!r.ok)throw Error(String(r.status))
    const data=await r.json()
    const mount=route==='forest'?(await import('./forest')).mountForest:route==='music'?(await import('./music')).mountMusic:(await import('./atmosphere')).mountAtmosphere
    root.replaceChildren()
    const cleanup=mount(root,data,tr,route==='music'?'sound':'weather')
    window.addEventListener('pagehide',()=>cleanup(),{once:true})
  }catch(e){
    skeleton.remove()
    root.replaceChildren(loading)
    note.textContent=(e as Error).message==='429'?(tr?'İstek sınırına ulaşıldı. Bir dakika sonra tekrar dene.':'Request limit reached. Retry in a minute.'):(tr?'Piyasa verileri şu anda alınamadı.':'Market observations are temporarily unavailable.')
    const b=document.createElement('button');b.textContent=tr?'Tekrar dene':'Retry';b.onclick=()=>void start();loading.append(b)
  }
}
void start()
