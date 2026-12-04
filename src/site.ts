import './style.css'
import './site.css'
type Route='film'|'forest'|'weather'|'sound'
const path=location.pathname.replace(/^\/|\/$/g,'')
const route:Route=['forest','weather','sound'].includes(path)?path as Route:'film'
const pref=localStorage.getItem('portrait-language')
const tr=pref?pref==='tr':navigator.language.toLowerCase().startsWith('tr')
const labels={film:tr?'Cüzdan Filmi':'Wallet Film',forest:'Long Tail Forest',weather:tr?'Piyasa Havası':'Market Weather',sound:tr?'Piyasa Sesi':'Market Sound'}
document.documentElement.lang=tr?'tr':'en'
document.title=labels[route]+' · Wallet Portrait'
document.body.dataset.route=route
for(const a of document.querySelectorAll<HTMLAnchorElement>('a[data-route]')){
  const key=a.dataset.route as Route
  a.textContent=labels[key]
  if(key===route)a.setAttribute('aria-current','page')
}
const lang=document.getElementById('lang') as HTMLButtonElement
document.querySelector('.skip-link')!.textContent=tr?'İçeriğe geç':'Skip to content'
document.querySelector('nav')!.ariaLabel=tr?'Ana gezinme':'Main navigation'
lang.textContent=tr?'TR / en':'EN / tr'
lang.setAttribute('aria-label',tr?'Switch to English':'Türkçeye geç')
lang.onclick=()=>{localStorage.setItem('portrait-language',tr?'en':'tr');location.reload()}
async function start(){
  if(route==='film'){
    const {startStudio}=await import('./main')
    await startStudio()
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
    const mount=route==='forest'?(await import('./forest')).mountForest:(await import('./atmosphere')).mountAtmosphere
    root.replaceChildren()
    const cleanup=mount(root,data,tr,route==='sound'?'sound':'weather')
    window.addEventListener('pagehide',()=>cleanup(),{once:true})
  }catch(e){
    skeleton.remove()
    root.replaceChildren(loading)
    note.textContent=(e as Error).message==='429'?(tr?'İstek sınırına ulaşıldı. Bir dakika sonra tekrar dene.':'Request limit reached. Retry in a minute.'):(tr?'Piyasa verileri şu anda alınamadı.':'Market observations are temporarily unavailable.')
    const b=document.createElement('button');b.textContent=tr?'Tekrar dene':'Retry';b.onclick=()=>void start();loading.append(b)
  }
}
void start()
