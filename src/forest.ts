import type {MarketData,Tree} from '../core/market'
import {DAY} from '../core/market'
import {forestCohort,forestCSV,measured,reserveBand,sortForest} from '../core/forest-map'
import {isAddress} from '../core/address'
import {createForestWorld} from './forest-world'
import {mountShareStudio} from './share-studio'
import {getConnection,onWalletChange,openWallet} from './wallet-connect'
import './forest.css'

const bandNames={deep:'$25k and above',thin:'$1k to $25k',low:'Below $1k',unknown:'Reserve unavailable'}
const usd=(n:unknown)=>measured(n)?new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:n<10?2:0}).format(n):'Unavailable'
const name=(t:Tree)=>t.symbol||t.mint.slice(0,7)
const date=(n:number)=>new Date(n*1000).toLocaleString('en-US',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'UTC'})+' UTC'

export function mountForest(root:HTMLElement,market:MarketData,_tr:boolean){
  const all=forestCohort(market.trees,market.asOf),app=document.createElement('div');app.className='forest-world';root.replaceChildren(app)
  app.innerHTML=`<div class="fw-intro"><div><span class="fw-eyebrow">LONG TAIL FOREST / SOLANA</span><h1>A market you<br>can <em>walk through.</em></h1></div><div class="fw-intro-copy"><p>Find where the reserves are.<br>See what is missing. Explore your holdings.</p><span>One tree. One observed token.<br>Every island is a launchpad.</span></div></div>
  <div class="fw-topline"><span class="fw-snapshot"></span><a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer"><img src="/brand/coingecko.svg" alt="">Data by CoinGecko API</a></div>
  <div class="fw-playground">
    <div class="fw-toolbar"><div class="fw-view-switch"><button data-mode="all" aria-pressed="true">Market map</button><button data-mode="wallet" aria-pressed="false">My holdings <span data-owned-count></span></button></div><div class="fw-toolbar-actions"><button data-overview title="Return to the full map">Overview</button><button data-fullscreen>Expand map</button><button data-capture class="fw-primary">Capture view ↗</button></div></div>
    <div class="fw-viewport"><div class="fw-map-badge"><span class="fw-dot"></span><b>RESERVE LANDSCAPE</b><span data-view-count></span></div><div class="fw-map-empty" hidden></div><div class="fw-map-failure" hidden>3D rendering is unavailable in this browser. You can still inspect every token and export the data below.</div><div class="fw-zoom"><button data-zoom-in aria-label="Zoom in">+</button><button data-zoom-out aria-label="Zoom out">−</button></div><div class="fw-map-help">Drag to orbit <i>·</i> Scroll to zoom <i>·</i> Click a tree to inspect</div><div class="fw-map-compass" aria-hidden="true"><span>↑</span>W / A / S / D</div></div>
    <aside class="fw-inspector"><div class="fw-inspector-label">FIELD NOTES <span data-selection-index></span></div><label class="fw-token-picker">Inspect a token<select data-token></select></label><div class="fw-selected-title"><h2 data-symbol></h2><span class="fw-band" data-band></span></div><div class="fw-reserve-label">CURRENT TOKEN RESERVE</div><div class="fw-reserve" data-reserve></div><p class="fw-reserve-explain">Token-side USD reserves across indexed pools.</p><dl class="fw-facts"></dl><div class="fw-history"><h3>Reserve observations</h3><div data-history></div><p>Only recorded measurements. No reconstructed history.</p></div><div class="fw-inspector-actions"><button data-focus class="fw-primary">Go to tree</button><button data-next>Next token →</button></div><a data-token-link target="_blank" rel="noreferrer">Inspect on GeckoTerminal ↗</a><button class="fw-copy" data-copy title="Copy the selected token's full mint address"></button><p class="fw-note" data-inspect-status role="status"></p></aside>
    <div class="fw-legend"><span><i class="deep"></i>≥ $25k</span><span><i class="thin"></i>$1k – $25k</span><span><i class="low"></i>&lt; $1k</span><span><i class="unknown"></i>Unknown</span><span><i class="owned"></i>Your holding</span><b>Height = reserves, logarithmic scale</b></div>
  </div>
  <div class="fw-wallet" id="garden"><div><span class="fw-eyebrow">YOUR CORNER OF THE MAP</span><h2>Find the tokens you hold.</h2><p>Match a public wallet to this observed sample. Holdings get a violet ring.</p></div><div><form class="fw-wallet-form"><label for="forest-address">Public Solana address</label><div><input id="forest-address" placeholder="Enter wallet address" autocomplete="off" spellcheck="false"><button type="submit">Find holdings</button></div></form><button class="fw-connect">Connect wallet instead ↗</button><p class="fw-note" data-wallet-status role="status">Public balances only. No signature or transaction.</p></div></div>
  <div class="fw-explorer"><div class="fw-explorer-heading"><div><span class="fw-eyebrow">BEHIND THE LANDSCAPE</span><h2>Follow the reserves.</h2></div><button data-csv>Export visible data ↓</button></div><div class="fw-filters"><label>Search tokens<input data-search type="search" placeholder="Symbol or mint address"></label><label>Launchpad<select data-venue><option value="">All launchpads</option></select></label><label>Reserve range<select data-range><option value="">All reserves</option><option value="deep">$25k and above</option><option value="thin">$1k to $25k</option><option value="low">Below $1k</option><option value="unknown">Unavailable</option></select></label><label>Order by<select data-sort><option value="highest">Highest reserve</option><option value="lowest">Lowest measured reserve</option><option value="newest">Newest pool</option></select></label><button data-reset>Reset</button></div><div class="fw-summary" aria-live="polite"></div><div class="fw-table-wrap"><table><thead><tr><th>Token / launchpad</th><th>Token reserve</th><th>Pool age</th><th>Observed history</th><th><span class="fw-sr-only">Explore</span></th></tr></thead><tbody></tbody></table></div><div class="fw-pagination"><p data-table-count></p><button data-previous-page>← Previous</button><button data-next-page>Next →</button></div></div>
  <details class="fw-method"><summary>What this map tells you — and what it cannot</summary><div><p>Each tree is a distinct token in a bounded sample of launch pools indexed during the past 30 days. Islands group tokens by the identified launchpad. Positions within an island follow pool age on a regular grid; they are not geographic locations or a price chart. Filtering hides trees without moving their positions.</p><p>Tree height follows a fixed logarithmic scale of current token-side USD reserves, capped at $10 million. Green crowns mean at least $25,000, amber crowns mean $1,000–$25,000, and bare trunks mean below $1,000. A hollow marker means the reserve is unavailable, not zero. These are reserve bands, not safety ratings, survival claims or trading signals.</p><p>Pool age is measured from the indexed pool creation timestamp, not token birth. Weekly values are observations recorded in the first hour after days 7, 14, 21 and 28. Missing observations stay missing. Wallet matching covers only positive balances returned by the wallet endpoint and tokens present in this sample.</p><p data-coverage></p><p>Keyboard: focus the map, then use W/A/S/D or arrow keys to pan, +/− to zoom. On touch screens, drag to orbit and pinch to zoom. The token selector and data table provide the same inspection without interacting with the 3D canvas.</p></div></details><div class="fw-capture-note" role="status"></div>`
  const get=<T extends HTMLElement=HTMLElement>(q:string)=>app.querySelector<T>(q)!
  const select=get<HTMLSelectElement>('[data-token]'),venue=get<HTMLSelectElement>('[data-venue]'),range=get<HTMLSelectElement>('[data-range]'),sort=get<HTMLSelectElement>('[data-sort]'),search=get<HTMLInputElement>('[data-search]'),address=get<HTMLInputElement>('#forest-address'),viewport=get('.fw-viewport')
  get('.fw-snapshot').textContent='Observed sample · '+all.length+' tokens · '+date(market.asOf)
  get('[data-coverage]').textContent=market.coverage
  for(const v of [...new Set(all.map(t=>t.venue))].sort())venue.add(new Option(v||'Unidentified',v))
  let subset:Tree[]=[],selected='',owned=new Set<string>(),walletOnly=false,page=0,disposed=false,controller:AbortController|undefined,walletSource='',connectedAddress=''
  let world:ReturnType<typeof createForestWorld>|undefined,studio:ReturnType<typeof mountShareStudio>|undefined,canRender=true
  let captureFrame:((w:number,h:number)=>HTMLCanvasElement)|null=null,captureToken:Tree|undefined
  const captures=new Map<string,HTMLCanvasElement>()
  function failure(){canRender=false;get('.fw-map-failure').hidden=false;get<HTMLButtonElement>('[data-capture]').disabled=true;studio?.update()}
  try{world=createForestWorld(viewport,all,mint=>choose(mint),failure)}catch{failure()}
  function choose(mint:string,focus=false){selected=mint;select.value=mint;world?.select(mint);if(focus)world?.focus(mint);inspector();renderTable()}
  function inspector(){
    const t=subset.find(t=>t.mint===selected);get('.fw-inspector').classList.toggle('fw-no-selection',!t)
    get('[data-selection-index]').textContent=t?(subset.indexOf(t)+1)+' / '+subset.length:'0 / 0'
    get('[data-symbol]').textContent=t?name(t):'No matching tokens';get('[data-reserve]').textContent=t?usd(t.liquidity):'—'
    get('[data-band]').textContent=t?bandNames[reserveBand(t.liquidity)]:'';get('[data-band]').dataset.band=t?reserveBand(t.liquidity):'unknown'
    const dl=get('.fw-facts');dl.replaceChildren()
    if(t)for(const [label,value] of [['Launchpad',t.venue||'Unidentified'],['Pool age',((market.asOf-t.created)/DAY).toFixed(1)+' days'],['Pool indexed',date(t.created)],['In your wallet',owned.has(t.mint)?'Matched positive balance':'Not matched']]){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value;dl.append(dt,dd)}
    const history=get('[data-history]');history.replaceChildren()
    if(t)for(let i=0;i<4;i++){const row=document.createElement('div'),label=document.createElement('span'),value=document.createElement('b');label.textContent='Day '+(i+1)*7;value.textContent=measured(t.weeks[i])?usd(t.weeks[i]):'Not observed';if(!measured(t.weeks[i]))value.className='fw-missing';row.append(label,value);history.append(row)}
    const link=get<HTMLAnchorElement>('[data-token-link]');link.hidden=!t;if(t)link.href='https://www.geckoterminal.com/solana/tokens/'+encodeURIComponent(t.mint)
    get<HTMLButtonElement>('[data-copy]').disabled=!t;get('[data-copy]').textContent=t?t.mint.slice(0,7)+'…'+t.mint.slice(-6)+' · Copy mint':''
    for(const q of ['[data-focus]','[data-next]'])get<HTMLButtonElement>(q).disabled=!t
    get('[data-inspect-status]').textContent=''
  }
  function renderTable(){
    const tbody=get('tbody');tbody.replaceChildren();const rows=subset.slice(page*8,page*8+8)
    for(const t of rows){const tr=document.createElement('tr');tr.dataset.selected=String(t.mint===selected)
      const identity=document.createElement('td'),button=document.createElement('button'),small=document.createElement('small');button.className='fw-token-name';button.textContent=name(t)+(owned.has(t.mint)?' ◇':'');button.onclick=()=>{choose(t.mint,true);get('.fw-playground').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'})};small.textContent=t.venue+' · '+t.mint.slice(0,5)+'…'+t.mint.slice(-4);identity.append(button,small);tr.append(identity)
      const reserve=document.createElement('td');reserve.dataset.band=reserveBand(t.liquidity);reserve.textContent=usd(t.liquidity);tr.append(reserve)
      const age=document.createElement('td');age.textContent=((market.asOf-t.created)/DAY).toFixed(1)+'d';tr.append(age)
      const history=document.createElement('td');const n=t.weeks.filter(measured).length;history.textContent=n?n+' weekly '+(n===1?'record':'records'):'No weekly records';tr.append(history)
      const action=document.createElement('td'),go=document.createElement('button');go.textContent='Explore ↗';go.setAttribute('aria-label','Explore '+name(t));go.onclick=button.onclick;action.append(go);tr.append(action);tbody.append(tr)
    }
    if(!rows.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=5;td.textContent=walletOnly&&!walletSource?'Connect a wallet or enter an address to match holdings.':'No tokens match these filters. Try a different reserve range or launchpad.';tr.append(td);tbody.append(tr)}
    get('[data-table-count]').textContent=subset.length?`${page*8+1}–${Math.min(subset.length,page*8+8)} of ${subset.length} tokens`:'0 tokens'
    get<HTMLButtonElement>('[data-previous-page]').disabled=page===0;get<HTMLButtonElement>('[data-next-page]').disabled=(page+1)*8>=subset.length
  }
  function refresh(){
    const term=search.value.trim().toLowerCase()
    subset=sortForest(all.filter(t=>(!venue.value||t.venue===venue.value)&&(!range.value||reserveBand(t.liquidity)===range.value)&&(!term||(t.symbol+' '+t.mint).toLowerCase().includes(term))&&(!walletOnly||owned.has(t.mint))),sort.value)
    page=0;if(!subset.some(t=>t.mint===selected))selected=subset[0]?.mint??''
    select.replaceChildren();for(const t of subset)select.add(new Option(name(t)+' · '+usd(t.liquidity),t.mint));if(!subset.length)select.add(new Option('No matching tokens',''));select.value=selected;select.disabled=!subset.length
    const known=subset.filter(t=>measured(t.liquidity)),low=known.filter(t=>t.liquidity!<1000),matched=all.filter(t=>owned.has(t.mint)).length
    get('[data-owned-count]').textContent=walletSource?String(matched):''
    get('[data-view-count]').textContent=subset.length+' / '+all.length+' tokens mapped'
    get('.fw-summary').textContent=`${subset.length} tokens in view. ${known.length} with measured reserves; ${subset.length-known.length} unavailable. ${low.length} of ${known.length} measured tokens are below $1,000.`
    for(const b of app.querySelectorAll<HTMLButtonElement>('[data-mode]'))b.setAttribute('aria-pressed',String((b.dataset.mode==='wallet')===walletOnly))
    get('.fw-map-empty').hidden=!!subset.length;get('.fw-map-empty').textContent=walletOnly&&!walletSource?'Find your holdings below to reveal your trees.':'No matching trees. Change the filters below.'
    get<HTMLButtonElement>('[data-csv]').disabled=!subset.length
    world?.setVisible(new Set(subset.map(t=>t.mint)));world?.setOwned(owned);world?.select(selected);inspector();renderTable();captureFrame=null;captures.clear();studio?.update()
  }
  select.onchange=()=>choose(select.value,true)
  get<HTMLButtonElement>('[data-focus]').onclick=()=>world?.focus(selected)
  get<HTMLButtonElement>('[data-next]').onclick=()=>{if(subset.length)choose(subset[(subset.findIndex(t=>t.mint===selected)+1)%subset.length].mint,true)}
  get<HTMLButtonElement>('[data-overview]').onclick=()=>world?.overview()
  get<HTMLButtonElement>('[data-zoom-in]').onclick=()=>world?.zoom(.75);get<HTMLButtonElement>('[data-zoom-out]').onclick=()=>world?.zoom(1.3)
  const full=get<HTMLButtonElement>('[data-fullscreen]'),playground=get('.fw-playground')
  full.hidden=!document.fullscreenEnabled
  full.onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await playground.requestFullscreen()}catch{get('.fw-capture-note').textContent='Fullscreen is unavailable in this browser.'}}
  const fullChanged=()=>{full.textContent=document.fullscreenElement===playground?'Exit fullscreen':'Expand map'};document.addEventListener('fullscreenchange',fullChanged)
  get<HTMLButtonElement>('[data-copy]').onclick=async()=>{try{await navigator.clipboard.writeText(selected);get('[data-inspect-status]').textContent='Mint address copied.'}catch{get('[data-inspect-status]').textContent=selected}}
  venue.onchange=range.onchange=sort.onchange=refresh;search.oninput=refresh
  get<HTMLButtonElement>('[data-reset]').onclick=()=>{venue.value=range.value=search.value='';sort.value='highest';walletOnly=false;refresh()}
  get<HTMLButtonElement>('[data-previous-page]').onclick=()=>{page=Math.max(0,page-1);renderTable()};get<HTMLButtonElement>('[data-next-page]').onclick=()=>{page++;renderTable()}
  get<HTMLButtonElement>('[data-csv]').onclick=()=>{const blob=new Blob([forestCSV(subset,market.asOf)],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='solana-forest-'+new Date(market.asOf*1000).toISOString().slice(0,10)+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}
  get<HTMLButtonElement>('[data-mode=all]').onclick=()=>{walletOnly=false;refresh()}
  get<HTMLButtonElement>('[data-mode=wallet]').onclick=()=>{walletOnly=true;refresh();if(!walletSource){get('.fw-wallet').scrollIntoView({behavior:'smooth',block:'center'});address.focus();const account=getConnection();if(account)void loadWallet(account.address)}}
  async function loadWallet(value:string){
    controller?.abort();const request=new AbortController();controller=request;owned=new Set();walletSource='';world?.setOwned(owned);refresh()
    const status=get('[data-wallet-status]');if(!isAddress(value)){status.textContent='Enter a valid public Solana address.';return}
    status.textContent='Reading public balances…'
    try{
      const response=await fetch('/api/wallet?address='+encodeURIComponent(value),{signal:request.signal}),data=await response.json()
      if(disposed||controller!==request)return
      if(response.status===404&&data.error==='empty'){walletSource=value;status.textContent='No observed holdings returned for this wallet.';refresh();return}
      if(!response.ok||data.profile?.address!==value||data.profile.sample||!Array.isArray(data.profile.holdings))throw Error(response.status===429?'rate':'upstream')
      owned=new Set(data.profile.holdings.filter((h:{mint:string;amount:unknown})=>typeof h.mint==='string'&&measured(h.amount)&&h.amount>0).map((h:{mint:string})=>h.mint));walletSource=value
      const matched=all.filter(t=>owned.has(t.mint)).length
      status.textContent=matched+' tokens in this sample match '+owned.size+' returned positive balances.'+(data.profile.coverage?.includes('holdingsCap')?' Partial wallet coverage.':'')+' Tokens outside the sample are not shown.';refresh()
    }catch(e){if(!request.signal.aborted&&!disposed)status.textContent=(e as Error).message==='rate'?'Request limit reached. Retry in a minute.':'Wallet balances are unavailable. Try again.'}
  }
  get<HTMLFormElement>('.fw-wallet-form').onsubmit=e=>{e.preventDefault();void loadWallet(address.value.trim())};get<HTMLButtonElement>('.fw-connect').onclick=()=>openWallet()
  refresh()
  function snapshot(w:number,h:number){
    if(!world||!canRender)return null
    if(!captureFrame){captureFrame=world.freeze();captureToken=subset.find(t=>t.mint===selected)}
    const key=w+'x'+h
    if(!captures.has(key))try{captures.set(key,captureFrame(w,h))}catch{canRender=false}
    return captures.get(key)??null
  }
  studio=mountShareStudio(app,{name:'Long Tail Forest',filename:'solana-market-map',enabled:()=>canRender&&subset.length>0,get:()=>({title:walletOnly?'My corner of the long tail.':'Where the reserves are.',caption:get('.fw-summary').textContent??'',date:market.asOf,accent:'#c3d99d',context:(walletOnly?'Wallet matches · ':'Observed pool sample · ')+(venue.value||'All launchpads')+' · '+subset.filter(t=>!measured(t.liquidity)).length+' reserves unavailable.',metrics:[{label:'Filtered tokens',value:String(subset.length)},{label:'Measured reserves',value:String(subset.filter(t=>measured(t.liquidity)).length)},{label:'Below $1k',value:String(subset.filter(t=>measured(t.liquidity)&&t.liquidity<1000).length)}],draw:(ctx,w,h)=>{ctx.fillStyle='#152c35';ctx.fillRect(0,0,w,h);const img=snapshot(w,h);if(img){ctx.drawImage(img,0,0,w,h);ctx.fillStyle='#102329e8';ctx.fillRect(18,18,w-36,64);ctx.fillStyle='#e0e9d4';ctx.font='20px monospace';ctx.fillText(captureToken?'Selected: '+name(captureToken)+' / '+usd(captureToken.liquidity):'Observed Solana token reserves',34,47,w-68);ctx.fillStyle='#a9c0b2';ctx.font='14px monospace';ctx.fillText('GREEN >= $25K / AMBER $1K-25K / BARE < $1K / HOLLOW UNKNOWN',34,68,w-68)}else{ctx.fillStyle='#d8e0dc';ctx.font='20px system-ui';ctx.textAlign='center';ctx.fillText('3D capture unavailable',w/2,h/2);ctx.textAlign='left'}}})})
  get('.share-copy h2').innerHTML='A market map.<br><em>Your point of view.</em>'
  get('.share-copy>p').textContent='Frame the landscape, then capture your view. Your image includes the visible-token counts, snapshot date and data source.'
  get<HTMLButtonElement>('[data-capture]').onclick=async()=>{captureFrame=null;captures.clear();studio?.update();if(document.fullscreenElement===playground)await document.exitFullscreen().catch(()=>{});studio?.open();get('.fw-capture-note').textContent=canRender?'Current camera view captured. Choose a format below.':'3D capture is unavailable. You can still export the visible data as CSV.'}
  const unwatch=onWalletChange(account=>{if(account){connectedAddress=account.address;address.value=account.address;void loadWallet(account.address)}else if(connectedAddress){controller?.abort();connectedAddress='';owned=new Set();walletSource='';address.value='';walletOnly=false;get('[data-wallet-status]').textContent='Wallet disconnected. Enter a public address or reconnect.';refresh()}})
  function openGarden(){if(location.hash!=='#garden')return;walletOnly=true;refresh();get('.fw-wallet').scrollIntoView({block:'center'});if(!getConnection())openWallet();else document.querySelector<HTMLDialogElement>('.wallet-dialog')?.close()}
  window.addEventListener('hashchange',openGarden);openGarden()
  return ()=>{disposed=true;controller?.abort();unwatch();window.removeEventListener('hashchange',openGarden);document.removeEventListener('fullscreenchange',fullChanged);world?.dispose();studio?.dispose();app.remove()}
}
