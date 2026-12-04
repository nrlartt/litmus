import type { MarketData } from '../core/market'
import { isAddress } from '../core/address'
import { POLICY } from '../core/config'
import './forest.css'

type Tree = MarketData['trees'][number]
type Hit = { mint:string; x:number; y:number; r:number }
type Provider = {isPhantom?:boolean;connect:()=>Promise<{publicKey:{toString:()=>string}}>}
const DAY=86400
const normalize=(time:number)=>time>1e11?time/1000:time
const measured=(value:unknown):value is number=>typeof value==='number'&&Number.isFinite(value)&&value>=0
const state=(v:number|null)=>!measured(v)?'unknown':v<POLICY.deadLiquidity?'fallen':v<POLICY.thinLiquidity?'thin':'healthy'
function seed(text:string){
  let value=2166136261
  for(const c of text)value=Math.imul(value^c.charCodeAt(0),16777619)
  return ()=>((value=Math.imul(value,1664525)+1013904223|0)>>>0)/4294967296
}
function treeInk(ctx:CanvasRenderingContext2D,tree:Tree,x:number,y:number,height:number){
  const random=seed(tree.mint),condition=state(tree.liquidity)
  ctx.save();ctx.translate(x,y)
  if(condition==='unknown'){
    ctx.strokeStyle='#b3bcac';ctx.lineWidth=1.3;ctx.setLineDash([2,3]);ctx.strokeRect(-2,-11,4,11);ctx.restore();return
  }
  if(condition==='fallen'){
    ctx.rotate(-1.16);ctx.strokeStyle='#ac9981';ctx.lineWidth=2
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(0,-height);ctx.stroke()
    for(let j=0;j<6;j++){
      const n=(j+1)/8,w=height*(.12-n*.09)
      ctx.beginPath();ctx.moveTo(0,-height*n);ctx.lineTo(w,-height*n-w);ctx.moveTo(0,-height*n);ctx.lineTo(-w*.9,-height*n-w*.6);ctx.stroke()
    }
    ctx.restore();return
  }
  const width=height*(.15+random()*.06),lean=(random()-.5)*.10
  ctx.rotate(lean)
  const tiers=condition==='thin'?7:10
  ctx.lineWidth=Math.max(.8,height*.022);ctx.strokeStyle='#a6a180'
  ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(0,-height);ctx.stroke()
  for(let j=0;j<tiers;j++){
    const t=j/tiers,form=Math.pow(1-t,.86),v=-height*(.16+.80*t),spread=width*form,heightTier=height*(.23-.11*t)
    const left=spread*(.77+random()*.28),right=spread*(.77+random()*.28)
    ctx.beginPath();ctx.moveTo(0,v-heightTier);ctx.quadraticCurveTo(-left*.37,v-heightTier*.23,-left,v+heightTier*.12)
    ctx.lineTo(-left*.38,v);ctx.lineTo(0,v+heightTier*.17);ctx.lineTo(right*.48,v);ctx.lineTo(right,v+heightTier*.15)
    ctx.quadraticCurveTo(right*.32,v-heightTier*.42,0,v-heightTier)
    ctx.fillStyle=condition==='thin'?'#737952':j%2?'#466951':'#3a5d49';ctx.fill()
    ctx.beginPath();ctx.moveTo(0,v-heightTier);ctx.quadraticCurveTo(-left*.41,v-heightTier*.16,-left,v+heightTier*.11)
    ctx.lineWidth=Math.max(.65,height*.007);ctx.strokeStyle=condition==='thin'?'#d3c98d':'#b1ca99';ctx.stroke()
    ctx.lineWidth=Math.max(.5,height*.0048);ctx.strokeStyle=condition==='thin'?'#b6ae7c':'#8ead83'
    for(let k=1;k<7;k++){
      const f=k/7,off=random()*.06
      ctx.beginPath();ctx.moveTo(0,v-heightTier*(1-f+.10));ctx.lineTo(-left*(f+off),v-heightTier*(1-f)*.74);ctx.stroke()
    }
  }
  ctx.restore()
}

function landscape(ctx:CanvasRenderingContext2D,w:number,h:number,trees:Tree[],asOf:number,selected:string):Hit[]{
  const sky=ctx.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#0b211c');sky.addColorStop(.55,'#284337');sky.addColorStop(1,'#101d18')
  ctx.fillStyle=sky;ctx.fillRect(0,0,w,h)
  const ground=(x:number,depth:number)=>h*(.64+depth*.24+.026*Math.sin(x/w*6.5+depth*1.6)-.022*Math.sin(x/w*14+depth*2))
  for(let band=0;band<3;band++){
    ctx.beginPath();ctx.moveTo(0,h)
    for(let x=0;x<=w+4;x+=4){const y=h*(.45+band*.09+.055*Math.sin(x/w*5.7+.65*band)+.023*Math.sin(x/w*16+band));ctx.lineTo(x,y)}
    ctx.lineTo(w,h);ctx.closePath();ctx.fillStyle=['#344c3e','#2a4034','#20382b'][band];ctx.fill()
  }
  for(let j=0;j<22;j++){
    ctx.beginPath()
    for(let x=0;x<=w+5;x+=5){const g=ground(x,j/19);if(!x)ctx.moveTo(x,g);else ctx.lineTo(x,g)}
    ctx.strokeStyle=j%4===0?'rgba(174,192,139,.21)':'rgba(174,192,139,.09)';ctx.lineWidth=.7;ctx.stroke()
  }
  const margin=Math.min(40,w*.07),max=trees.reduce((v,t)=>Math.max(v,t.liquidity??0),1),usable=w-2*margin
  const marks=[...trees].sort((a,b)=>a.created-b.created).map((tree,index)=>{
    const fraction=(index+.5)/Math.max(1,trees.length)
    const random=seed(tree.mint),depth=random()
    const x=margin+fraction*usable,y=ground(x,depth)
    const height=state(tree.liquidity)==='fallen'?h*.095:h*(.07+.32*Math.log10(1+(tree.liquidity??0))/Math.log10(1+max))
    return {tree,x,y,height,depth}
  }).sort((a,b)=>a.depth-b.depth)
  const hits:Hit[]=[]
  for(const m of marks){
    treeInk(ctx,m.tree,m.x,m.y,m.height)
    const fallen=state(m.tree.liquidity)==='fallen'
    hits.push({mint:m.tree.mint,x:m.x-(fallen?m.height*.35:0),y:m.y-m.height*(fallen?.15:.53),r:Math.max(10,m.height*.33)})
  }
  const chosen=marks.find(m=>m.tree.mint===selected)
  if(chosen){
    const {x,y,tree}=chosen,ty=y+9
    const text=String(tree.symbol||tree.mint.slice(0,6)).slice(0,16)
    ctx.font='11px "IBM Plex Mono",monospace';const bw=Math.min(w-8,ctx.measureText(text).width+20)
    const sx=Math.max(4,Math.min(w-bw-4,x-bw/2))
    ctx.fillStyle='#d7e4b4';ctx.beginPath();ctx.arc(x,y+2,2.5,0,2*Math.PI);ctx.fill()
    ctx.fillStyle='#15271e';ctx.fillRect(sx,ty,bw,19);ctx.strokeStyle='#7c936e';ctx.strokeRect(sx,ty,bw,19)
    ctx.fillStyle='#e1edc7';ctx.textAlign='center';ctx.fillText(text,sx+bw/2,ty+13);ctx.textAlign='left'
  }
  return hits
}

export function mountForest(root:HTMLElement,market:MarketData,tr:boolean):()=>void {
  const say=(en:string,turkish:string)=>tr?turkish:en
  const locale=tr?'tr-TR':'en-US',asOf=normalize(market.asOf)
  const date=(s:number)=>new Intl.DateTimeFormat(locale,{day:'2-digit',month:'short',timeZone:'UTC'}).format(normalize(s)*1000)
  const usd=(n:number|null)=>measured(n)?new Intl.NumberFormat(locale,{style:'currency',currency:'USD',maximumFractionDigits:n<2?2:0}).format(n):'—'
  const compact=(n:number)=>new Intl.NumberFormat(locale,{maximumFractionDigits:1}).format(n)
  const tname=(t:Tree)=>t.symbol||t.mint.slice(0,6)+'…'
  const venueName=(v:string)=>v==='Unknown'?say('Unidentified launchpad','Platform bilinmiyor'):v
  const app=document.createElement('div');app.className='forest-lab';root.replaceChildren(app)
  app.innerHTML=`<div class="fl-intro"><div><h1 class="fl-title">${say('Long Tail Forest','Uzun Kuyruk Ormanı')}</h1><p>${say('Explore liquidity across newly observed Solana pools, one token at a time.','Solana’da yeni gözlenen havuzların likiditesini, token token keşfet.')}</p></div><span class="fl-stamp"></span></div>
  <div class="fl-tools"><div class="fl-switch" role="group" aria-label="${say('Forest view','Orman görünümü')}"><button data-view="all"></button><button data-view="garden"></button></div><div class="fl-controls"><label for="fl-venue">${say('Launchpad','Platform')}</label><select id="fl-venue"></select></div></div>
  <div class="fl-garden" hidden><form class="fl-garden-form"><input data-address aria-label="${say('Public Solana wallet address','Herkese açık Solana adresi')}" placeholder="${say('Public Solana wallet address','Herkese açık Solana adresi')}" spellcheck="false" autocomplete="off"><button class="fl-primary" type="submit">${say('Find my trees','Ağaçlarımı bul')}</button><button data-connect type="button">Phantom</button></form><p class="fl-note" data-garden-note role="status"></p></div>
  <figure class="fl-art"><canvas class="fl-scene" role="img"></canvas><figcaption class="fl-figfoot"><div class="fl-legend"><span><i></i>${say('Liquid','Likit')}</span><span><i class="fl-thin"></i>${say('Thin','Sığ')}</span><span><i class="fl-fallen"></i>${say('Below $1k','1.000 $ altı')}</span></div><a class="fl-credit" href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer"><img src="/brand/coingecko.svg" alt="">Data by CoinGecko API</a></figcaption></figure>
  <div class="fl-below"><div><p class="fl-insight" aria-live="polite"></p><p class="fl-note" data-day7></p><div class="fl-actions"><button data-png>${say('Save poster','Posteri kaydet')}</button><button data-share>${say('Share','Paylaş')}</button><a class="fl-link" data-x target="_blank" rel="noreferrer">${say('Post on X','X’te paylaş')}</a></div><p class="fl-note" role="status" data-share-note></p></div>
  <div class="fl-inspector"><label class="fl-field"><span>${say('Inspect a tree','Bir ağacı incele')}</span><select data-tree></select></label><dl></dl><div class="fl-rings"></div></div></div>
  <details><summary>${say('How to read the forest','Orman nasıl okunur?')}</summary><p>${say('The horizontal axis follows indexed pool creation over the past 30 days, from oldest to newest. One tree represents one observed base-token mint. Height scales logarithmically with its current token-wide USD reserve. A fallen trunk marks reserve below $1,000; a sparse crown marks reserve below $25,000. A dashed stem means reserve is unavailable.','Yatay eksen son 30 günün gözlenen havuz açılışlarını eskiden yeniye sıralar. Her ağaç bir baz tokenı gösterir. Boy, tokenın güncel toplam dolar rezervinin logaritmasına göre değişir. Devrik gövde 1.000 doların, seyrek dallar 25.000 doların altındaki rezervi gösterir. Kesikli gövdede rezerv verisi eksiktir.')}</p><p>${say('The cohort samples newly indexed pools and pools near weekly age milestones. An index timestamp measures pool age; a token may predate that pool. Launchpads appear only where identified. Day-seven coverage requires a measured reserve within the first hour after day seven. Rings show observed reserves around days 7, 14, 21 and 28. The garden intersects this cohort with positive balances returned for the public wallet.','Kohort yeni indekslenen havuzlardan ve haftalık yaş eşiklerine yakın havuzlardan örnekler içerir. Açılış zamanı havuzun yaşını ölçer; token daha eski olabilir. Platform adı yalnızca tespit edildiğinde gösterilir. Yedinci gün hesabı, yedinci günü izleyen ilk saatte ölçülmüş rezerv gerektirir. Halkalar 7, 14, 21 ve 28. günlerde gözlenen rezervi gösterir. Bahçe, bu kohortu cüzdanın getirilen pozitif bakiyeleriyle kesiştirir.')}</p><a class="fl-credit" href="https://www.geckoterminal.com/solana" target="_blank" rel="noreferrer"><img src="/brand/geckoterminal.svg" alt="">GeckoTerminal · Solana</a></details>`
  const get=<T extends HTMLElement=HTMLElement>(q:string)=>app.querySelector<T>(q)!
  const all=get<HTMLButtonElement>('[data-view=all]'),garden=get<HTMLButtonElement>('[data-view=garden]')
  all.textContent=say('Entire forest','Tüm orman');garden.textContent=say('My garden','Bahçem')
  const select=get<HTMLSelectElement>('#fl-venue'),pick=get<HTMLSelectElement>('[data-tree]'),input=get<HTMLInputElement>('[data-address]')
  const canvas=get<HTMLCanvasElement>('.fl-scene'),gardenNote=get('[data-garden-note]'),shareNote=get('[data-share-note]')
  const eligible=market.trees.filter(t=>Number.isFinite(t.created)&&normalize(t.created)<=asOf&&normalize(t.created)>=asOf-30*DAY)
  const scope=document.createElement('p');scope.className='fl-note fl-scope'
  scope.textContent=say('Observed sample · ','Gözlenen örneklem · ')+eligible.length+say(' tokens. Trees are spaced evenly, ordered by pool age.',' token. Ağaçlar havuz yaşına göre sıralanır, eşit aralıklarla yerleşir.')
  get('.fl-art').before(scope)
  select.add(new Option(say('All launchpads','Tüm platformlar'),''))
  for(const venue of [...new Set(eligible.map(t=>t.venue))].sort())select.add(new Option(venueName(venue),venue))
  get('.fl-stamp').textContent=date(asOf-30*DAY)+' — '+date(asOf)+' UTC'
  let inGarden=false,owned:Set<string>|null=null,selected='',subset:Tree[]=[],hits:Hit[]=[]
  let disposed=false,controller:AbortController|undefined
  const draw=(ctx:CanvasRenderingContext2D,w:number,h:number)=>{
    const marks=landscape(ctx,w,h,subset,asOf,selected)
    ctx.fillStyle='#d6e3c4';ctx.font='12px "IBM Plex Mono", monospace'
    ctx.fillText(say('SOLANA / ','SOLANA / ')+(inGarden?say('MY GARDEN','BAHÇEM'):say('POOL COHORT','HAVUZ KOHORTU')),18,25)
    ctx.font='12px "IBM Plex Mono", monospace';ctx.fillStyle='#b3c3af'
    ctx.fillText(say('OLDER POOLS','DAHA ESKİ HAVUZLAR'),18,h-11);ctx.textAlign='right';ctx.fillText(say('NEWER POOLS','DAHA YENİ HAVUZLAR'),w-18,h-11);ctx.textAlign='left'
    if(!subset.length){ctx.font='21px "Instrument Serif",Georgia';ctx.fillStyle='#ecebd7';ctx.textAlign='center';ctx.fillText(inGarden&&!owned?say('Enter a wallet to see its garden.','Bahçeyi görmek için bir adres gir.'):say('No matching trees in this cohort.','Bu kohortta eşleşen ağaç yok.'),w/2,h*.38);ctx.textAlign='left'}
    return marks
  }
  const repaint=()=>{
    if(disposed||!canvas.clientWidth)return
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(window.devicePixelRatio||1,2)
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)
    const ctx=canvas.getContext('2d')!;ctx.scale(dpr,dpr);hits=draw(ctx,w,h)
  }
  function inspector(){
    const t=subset.find(row=>row.mint===selected)
    const dl=get('dl'),rings=get('.fl-rings');dl.replaceChildren();rings.replaceChildren()
    if(!t)return
    for(const [label,value] of [[say('Current reserve','Güncel rezerv'),usd(t.liquidity)],[say('Pool indexed','Havuz açılışı'),date(t.created)],[say('Launchpad','Platform'),venueName(t.venue)]]){
      const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value;dl.append(dt,dd)
    }
    const points=t.weeks.map((value,week)=>({value,week})).filter(({value})=>measured(value))
    const description=document.createElement('span')
    if(points.length){
      const c=document.createElement('canvas');c.width=140;c.height=140;c.ariaHidden='true';const ctx=c.getContext('2d')!
      const max=Math.max(1,...points.map(p=>p.value!))
      for(const {value,week} of points){
        ctx.beginPath();ctx.arc(70,70,(week+1)*15,0,2*Math.PI);ctx.strokeStyle='#aaca8f'
        ctx.lineWidth=1+7*value!/max;ctx.stroke()
      }
      rings.append(c);description.textContent=points.map(p=>say('Day ','Gün ')+(p.week+1)*7+' · '+usd(p.value)).join(' / ')
    }else description.textContent=say('Weekly reserve measurements are unavailable for this tree.','Bu ağacın haftalık rezerv ölçümleri henüz mevcut değil.')
    rings.append(description)
  }
  function refresh(){
    if(disposed)return
    all.setAttribute('aria-pressed',String(!inGarden));garden.setAttribute('aria-pressed',String(inGarden))
    get('.fl-garden').hidden=!inGarden
    subset=eligible.filter(t=>(!select.value||t.venue===select.value)&&(!inGarden||owned?.has(t.mint))).sort((a,b)=>a.created-b.created)
    if(!subset.some(t=>t.mint===selected))selected=subset[Math.floor(subset.length*.5)]?.mint??''
    pick.replaceChildren();for(const t of subset)pick.add(new Option(tname(t)+' · '+t.mint.slice(0,4),t.mint))
    if(!subset.length)pick.add(new Option(say('No trees','Ağaç yok'),''))
    pick.value=selected;pick.disabled=!subset.length;pick.setAttribute('aria-label',say('Inspect token','Tokenı incele'))
    const priced=subset.filter(t=>measured(t.liquidity)),strong=priced.filter(t=>t.liquidity!>=POLICY.thinLiquidity)
    const total=subset.length
    const summary=priced.length?(tr?total+' ağacın '+strong.length+' tanesinde rezerv en az 25.000 dolar.':strong.length+' of '+total+' trees hold at least $25,000 in reserve.'):say('No measured reserves in this view.','Bu görünümde ölçülmüş rezerv yok.')
    get('.fl-insight').textContent=summary
    canvas.setAttribute('aria-label',summary+' '+say('Inspect tokens in the list below.','Aşağıdaki listeden tokenları incele.'))
    const old=subset.filter(t=>asOf-normalize(t.created)>=7*DAY),seven=old.filter(t=>measured(t.day7)),living=seven.filter(t=>t.day7!>=POLICY.deadLiquidity)
    get('[data-day7]').textContent=seven.length?(tr?'Yedinci gün ölçülen '+seven.length+' tokenın %'+compact(100*living.length/seven.length)+' kadarında rezerv en az 1.000 dolardı.':'Of '+seven.length+' tokens measured on day seven, '+compact(100*living.length/seven.length)+'% held at least $1,000 at that observation.')+' '+say('Eligible trees','Yaşı uygun ağaçlar')+' · '+old.length:
      say('Day-seven reserve coverage','Yedinci gün rezerv kapsamı')+' · 0/'+old.length+'. '+say('Survival rate is unavailable.','Hayatta kalma oranı hesaplanamadı.')
    get<HTMLAnchorElement>('[data-x]').href='https://twitter.com/intent/tweet?text='+encodeURIComponent((inGarden?say('My Solana garden','Solana bahçem'):say('Long Tail Forest','Uzun Kuyruk Ormanı'))+' · '+summary+' @coingecko_api')+'&url='+encodeURIComponent(location.origin+location.pathname)
    for(const q of ['[data-png]','[data-share]'])get<HTMLButtonElement>(q).disabled=!total
    inspector();repaint()
  }
  function choose(mint:string){selected=mint;pick.value=mint;inspector();repaint()}
  pick.onchange=()=>choose(pick.value)
  canvas.onclick=e=>{
    const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top
    const nearest=hits.map(h=>({...h,d:Math.hypot(x-h.x,y-h.y)})).filter(h=>h.d<h.r).sort((a,b)=>a.d-b.d)[0]
    if(nearest)choose(nearest.mint)
  }
  const view=(gardenView:boolean)=>{inGarden=gardenView;shareNote.textContent='';refresh();if(inGarden&&!owned)input.focus()}
  all.onclick=()=>view(false);garden.onclick=()=>view(true);select.onchange=refresh
  async function loadGarden(address:string){
    controller?.abort()
    const request=new AbortController();controller=request;owned=null;refresh()
    if(!isAddress(address)){gardenNote.textContent=say('Enter a valid Solana wallet address.','Geçerli bir Solana adresi gir.');return}
    gardenNote.textContent=say('Checking public balances…','Herkese açık bakiyeler kontrol ediliyor…')
    try{
      const response=await fetch('/api/wallet?address='+encodeURIComponent(address),{signal:request.signal})
      const data=await response.json()
      if(disposed||request!==controller)return
      if(response.status===404&&data.error==='empty'){owned=new Set();gardenNote.textContent=say('The wallet has no observed holdings.','Cüzdanda gözlenen varlık bulunamadı.');refresh();return}
      if(!response.ok||data.profile?.address!==address||data.profile.sample)throw Error(response.status===429?'rate':'upstream')
      const holdings=data.profile.holdings as {mint:string;amount:number|null}[]
      owned=new Set(holdings.filter(h=>typeof h.amount==='number'&&h.amount>0).map(h=>h.mint))
      gardenNote.textContent=say('Matched against ','Eşleştirilen pozitif bakiye sayısı · ')+owned.size+(tr?'':' positive balances.')+(data.profile.coverage?.includes('holdingsCap')?say(' Partial wallet coverage.',' Cüzdanın bir kısmı tarandı.'):'')
      refresh()
    }catch(e){if(!request.signal.aborted&&!disposed)gardenNote.textContent=(e as Error).message==='rate'?say('Rate limit reached. Retry in a minute.','İstek sınırına ulaşıldı. Bir dakika sonra tekrar dene.'):say('Balances are unavailable. Try again.','Bakiyeler alınamadı. Tekrar dene.')}
  }
  get<HTMLFormElement>('.fl-garden-form').onsubmit=e=>{e.preventDefault();void loadGarden(input.value.trim())}
  const connect=get<HTMLButtonElement>('[data-connect]')
  connect.onclick=async()=>{
    const wallets=window as Window&{phantom?:{solana?:Provider};solana?:Provider}
    const provider=wallets.phantom?.solana??wallets.solana
    if(!provider?.isPhantom){gardenNote.textContent=say('Phantom is unavailable in this browser. Enter a public address above.','Bu tarayıcıda Phantom bulunamadı. Yukarıya bir adres girebilirsin.');input.focus();return}
    try{connect.disabled=true;const account=await provider.connect();if(disposed)return;input.value=account.publicKey.toString();await loadGarden(input.value)}
    catch{if(!disposed)gardenNote.textContent=say('Wallet connection closed. You can enter an address manually.','Cüzdan bağlantısı kapandı. Adresi elle girebilirsin.')}
    finally{connect.disabled=false}
  }
  async function poster(share:boolean){
    if(!subset.length)return
    try{
      const c=document.createElement('canvas');c.width=1440;c.height=1000
      const ctx=c.getContext('2d')!,title=inGarden?say('My Solana garden','Solana bahçem'):say('Long Tail Forest','Uzun Kuyruk Ormanı')
      ctx.fillStyle='#13251e';ctx.fillRect(0,0,1440,1000);ctx.fillStyle='#f1efda';ctx.font='74px "Instrument Serif",Georgia';ctx.fillText(title,56,100)
      ctx.fillStyle='#bdcdb0';ctx.font='22px "IBM Plex Mono",monospace';ctx.fillText((select.value?venueName(select.value):say('All launchpads','Tüm platformlar'))+' · '+date(asOf-30*DAY)+' — '+date(asOf)+' UTC',56,153)
      ctx.save();ctx.translate(0,200);landscape(ctx,1440,615,subset,asOf,selected);ctx.restore()
      ctx.font='32px "Instrument Serif",Georgia';ctx.fillStyle='#f1efda';ctx.fillText(get('.fl-insight').textContent??'',56,877,1320)
      const logo=new Image();logo.src='/brand/coingecko.svg';await logo.decode();ctx.drawImage(logo,56,915,34,34)
      ctx.fillStyle='#c9d5b9';ctx.font='21px "IBM Plex Mono",monospace';ctx.fillText('Data by CoinGecko API · GeckoTerminal',104,941)
      const blob=await new Promise<Blob>((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('PNG')),'image/png'))
      if(disposed)return
      const file=new File([blob],inGarden?'solana-garden.png':'long-tail-forest.png',{type:'image/png'})
      if(share&&navigator.canShare?.({files:[file]})){await navigator.share({title,files:[file]});return}
      const url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download=file.name;document.body.append(a);a.click();a.remove()
      setTimeout(()=>URL.revokeObjectURL(url),30000)
      shareNote.textContent=share?say('Poster saved. Attach it to your X post.','Poster kaydedildi. X gönderine ekleyebilirsin.'):say('PNG poster saved.','PNG poster kaydedildi.')
    }catch(e){if(!disposed&&(e as Error).name!=='AbortError')shareNote.textContent=say('Could not export the poster. Please retry.','Poster kaydedilemedi. Tekrar dene.')}
  }
  get<HTMLButtonElement>('[data-png]').onclick=()=>void poster(false);get<HTMLButtonElement>('[data-share]').onclick=()=>void poster(true)
  const observer=new ResizeObserver(repaint);observer.observe(canvas)
  refresh()
  return ()=>{disposed=true;controller?.abort();observer.disconnect();app.remove()}
}
