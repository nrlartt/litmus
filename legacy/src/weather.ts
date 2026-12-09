import type {MarketData} from '../core/market'
import {marketConditions,liquidityCohort} from '../core/market-conditions'
import {replayCsv} from '../core/market-replay'
import {drawReplay} from './replay-chart'
import {mountShareStudio} from './share-studio'
import './weather.css'

export function mountWeather(root:HTMLElement,market:MarketData){
  let hours:6|12=6,report=marketConditions(market,hours),selected=23,disposed=false
  const cohort=liquidityCohort(market),urls=new Set<string>()
  const pct=(n:number|null,signed=true)=>n===null?'—':(signed&&n>0?'+':'')+n.toFixed(2)+'%'
  const usd=(n:number|null)=>n===null?'—':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',notation:'compact',maximumFractionDigits:2}).format(n)
  const time=(at:number)=>new Date(at*1000).toLocaleString('en-GB',{month:'short',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'UTC'})
  const pp=(n:number|null)=>n===null?'—':(n>0?'+':'')+n.toFixed(2)+' pp'
  root.innerHTML=`<div class="conditions-page"><div class="conditions-head"><div><p class="conditions-eyebrow">WEATHER / MARKET CONDITIONS</p><h1>What changed<br><em>in the market?</em></h1></div><div class="conditions-intro"><p>Price gives you the direction. Volume gives you the context. Compare the latest trading window with the one before it.</p><span>Observed SOL/USDC pool · Completed hours</span><small class="conditions-fetched"></small></div></div>
  <div class="conditions-toolbar"><div class="conditions-periods" role="group" aria-label="Comparison period"><button data-period="6" aria-pressed="true">Last 6 hours</button><button data-period="12" aria-pressed="false">Last 12 hours</button></div><p class="conditions-range"></p><button class="conditions-share">Share the briefing ↗</button></div>
  <div class="conditions-briefing"><div><p class="conditions-eyebrow">THE OBSERVED PICTURE</p><h2 class="conditions-headline"></h2><p class="conditions-summary"></p><p class="conditions-coverage" role="status"></p></div><div class="conditions-readings"><div><span>Price change</span><strong data-reading="price"></strong><small data-context="price"></small></div><div><span>Volume vs previous window</span><strong data-reading="volume"></strong><small data-context="volume"></small></div><div><span>Hourly volatility</span><strong data-reading="volatility"></strong><small data-context="volatility"></small></div></div></div>
  <div class="conditions-comparison"><div class="conditions-section-head"><h2>The evidence, side by side.</h2><span>Equal-length windows · UTC</span></div><div class="conditions-table-wrap"><table class="conditions-table"><thead><tr><th>Observation</th><th data-period-label="previous"></th><th data-period-label="current"></th><th>Difference</th></tr></thead><tbody></tbody></table></div><p class="conditions-table-note">Volatility is the sample standard deviation of hourly open-to-close returns. Differences in percentage measures use percentage points (pp).</p></div>
  <div class="conditions-chart-block"><div class="conditions-section-head"><h2>Put the move in context.</h2><span>24-hour price & volume · Select an hour below</span></div><div class="conditions-plot"><canvas role="img" aria-label="24-hour SOL closing prices and traded volume. Select a UTC hour using the buttons below."></canvas></div><div class="conditions-hours" role="group" aria-label="Inspect a UTC hour"></div><div class="conditions-hour-detail" aria-live="polite"></div><div class="conditions-chart-foot"><span>Each tile shows the hourly return. A dash means missing data.</span><button class="conditions-csv">Download 24h observations · CSV ↓</button></div></div>
  <div class="conditions-cohort"><div class="conditions-section-head"><div><p class="conditions-eyebrow">BEYOND THE SOL POOL</p><h2>Liquidity across the long tail.</h2></div><a href="/forest">Inspect these tokens in the forest ↗</a></div><p class="conditions-cohort-scope"></p><div class="conditions-cohort-body"><div class="conditions-reserve-card"><span>Below $1,000 in reserve</span><strong class="conditions-low-share"></strong><p class="conditions-low-context"></p><div class="conditions-reserve-bar" role="img"></div><div class="conditions-reserve-key"></div><p class="conditions-median"></p></div><div class="conditions-table-wrap"><table class="conditions-venues"><caption>Current reserve distribution by identified launchpad</caption><thead><tr><th>Launchpad</th><th>≥ $25k</th><th>$1k–$25k</th><th>&lt; $1k</th><th>Unknown</th></tr></thead><tbody></tbody></table></div></div><p class="conditions-cohort-note">A reserve threshold describes the current observation, not a token’s survival or safety. Token-wide reserves can span multiple indexed pools. Missing reserves are excluded from the percentage and median.</p></div>
  <details class="conditions-method"><summary>Sources, calculations & coverage</summary><p class="conditions-source-note"></p><p>Current and previous periods are consecutive, non-overlapping windows of 6 or 12 completed hours. Price change compares each window’s first open with its final close. Volume is the sum of hourly traded USD volume. A comparison is unavailable if either window has missing hours. A zero previous volume has no defined percentage change.</p><p>The price chart shows hourly closes, not intrahour highs and lows. The long-tail panel is a bounded sample of tokens whose observed pool was indexed within 30 days of the snapshot. It is not a network census. No future price or trading outcome is predicted.</p><a class="conditions-pool" target="_blank" rel="noreferrer">Open the observed pool on GeckoTerminal ↗</a></details><p class="conditions-credit"><a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">Data by CoinGecko API</a><span>Historical conditions · not a forecast or live feed</span></p></div>`
  const wrap=root.querySelector<HTMLElement>('.conditions-page')!,q=<T extends HTMLElement=HTMLElement>(s:string)=>wrap.querySelector<T>(s)!
  q('.conditions-fetched').textContent='Snapshot retrieved '+time(market.asOf)+' UTC'
  q('.conditions-source-note').textContent='Price, volume and volatility come from one indexed SOL/USDC pool; its trading can differ from the wider Solana market. '+report.replay.rows.length+' of 24 hourly observations are available in this snapshot.'
  q<HTMLAnchorElement>('.conditions-pool').href='https://www.geckoterminal.com/solana/pools/'+encodeURIComponent(market.pool)
  const stage=q('.conditions-plot'),canvas=q<HTMLCanvasElement>('canvas')
  function draw(){const w=stage.clientWidth,h=stage.clientHeight,d=Math.min(devicePixelRatio||1,2);if(!w||!h)return;if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)}const ctx=canvas.getContext('2d')!;ctx.setTransform(d,0,0,d,0,0);drawReplay(ctx,w,h,report.replay,selected)}
  const hourButtons:HTMLButtonElement[]=[]
  function inspect(){
    const row=report.replay.slots[selected],label=time(report.replay.start+selected*3600)+' UTC'
    q('.conditions-hour-detail').textContent=row?label+' · '+pct(row.change)+' open-to-close · '+usd(row.volume)+' traded · '+(row.volumeRatio===null?'median-volume comparison unavailable':row.volumeRatio.toFixed(2)+'× the 24h observed median volume'):label+' · No hourly observation. This gap is not treated as zero activity.'
    hourButtons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===selected)));draw()
  }
  for(let i=0;i<24;i++){
    const row=report.replay.slots[i],b=document.createElement('button'),t=document.createElement('span'),v=document.createElement('strong');t.textContent=new Date((report.replay.start+i*3600)*1000).toISOString().slice(11,16);v.textContent=pct(row?.change??null);b.append(t,v);b.dataset.direction=!row?'missing':row.change<0?'down':'up';b.setAttribute('aria-label',time(report.replay.start+i*3600)+' UTC, '+(row?pct(row.change)+' return':'unavailable'));b.onclick=()=>{selected=i;inspect()};q('.conditions-hours').append(b);hourButtons.push(b)
  }
  canvas.onclick=e=>{const r=canvas.getBoundingClientRect(),left=r.width<500?53:75;selected=Math.max(0,Math.min(23,Math.floor((e.clientX-r.left-left)/((r.width-left-24)/24))));inspect()}
  q('.conditions-cohort-scope').textContent=cohort.total+' observed tokens · '+cohort.known+' measured reserves · '+cohort.unknown+' unavailable. Current token reserves, not a measure of trading flow.'
  q('.conditions-low-share').textContent=cohort.lowShare===null?'—':cohort.lowShare.toFixed(1)+'%'
  q('.conditions-low-context').textContent=cohort.known?cohort.low+' of '+cohort.known+' tokens with measured reserves are below $1,000.':'No measured reserves in this cohort.'
  q('.conditions-median').textContent='Median measured reserve: '+usd(cohort.median)
  const groups=[['liquid','At least $25k',cohort.liquid],['thin','$1k to below $25k',cohort.thin],['low','Below $1k',cohort.low],['unknown','Unobserved',cohort.unknown]] as const
  q('.conditions-reserve-bar').ariaLabel=groups.map(([,label,count])=>label+': '+count).join('. ')
  for(const [key,label,count] of groups){const bar=document.createElement('span');bar.className='reserve-'+key;bar.style.width=(cohort.total?count/cohort.total*100:0)+'%';q('.conditions-reserve-bar').append(bar);const item=document.createElement('span');item.className='reserve-key-'+key;item.textContent=label+' · '+count;q('.conditions-reserve-key').append(item)}
  if(!cohort.venues.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=5;td.textContent='No launch-pool observations are available.';tr.append(td);q('.conditions-venues tbody').append(tr)}
  for(const venue of cohort.venues){const tr=document.createElement('tr');for(const [i,value] of [(venue.venue==='Unknown'?'Unidentified':venue.venue),venue.liquid,venue.thin,venue.low,venue.unknown].entries()){const cell=document.createElement(i?'td':'th');if(!i)(cell as HTMLTableCellElement).scope='row';cell.textContent=String(value);tr.append(cell)}q('.conditions-venues tbody').append(tr)}
  function headline(){const r=report;if(!r.current.complete)return 'The latest window is incomplete.';const price=r.current.move!<0?'SOL moved lower.':r.current.move!>0?'SOL moved higher.':'SOL held steady.';return price+' '+(r.volumeChange===null?'Volume comparison unavailable.':r.volumeChange>0?'More volume traded.':r.volumeChange<0?'Less volume traded.':'Volume was unchanged.')}
  function refresh(){
    report=marketConditions(market,hours);const {current,previous,volumeChange,volatilityChange}=report
    wrap.querySelectorAll<HTMLButtonElement>('[data-period]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.period)===hours)))
    q('.conditions-range').textContent=time(report.start)+' — '+time(report.end)+' UTC'
    q('.conditions-headline').textContent=headline()
    q('.conditions-summary').textContent=current.complete?`Over the latest ${hours} completed hours, this SOL pool moved ${pct(current.move)} on ${usd(current.volume)} of traded volume.`:'There are not enough observed hours to describe this window consistently. The chart below keeps the available observations visible.'
    q('.conditions-coverage').textContent='Current window: '+current.observed+'/'+hours+' hours · Previous window: '+previous.observed+'/'+hours+' hours'+(!current.complete||!previous.complete?' · Incomplete comparisons are withheld.':'')
    q('[data-reading=price]').textContent=pct(current.move);q('[data-reading=price]').setAttribute('data-direction',current.move!==null&&current.move<0?'down':'up')
    q('[data-context=price]').textContent='Previous '+hours+'h: '+pct(previous.move)
    q('[data-reading=volume]').textContent=pct(volumeChange);q('[data-context=volume]').textContent=volumeChange===null?(previous.volume===0?'Previous volume was zero.':'Complete data is needed in both windows.'):(volumeChange===0?'The same volume as':volumeChange<0?'Less traded volume than':'More traded volume than')+' the prior '+hours+'h.'
    q('[data-reading=volatility]').textContent=pct(current.volatility,false);q('[data-context=volatility]').textContent=volatilityChange===null?'Baseline comparison unavailable.':pp(volatilityChange)+' versus the prior '+hours+'h.'
    q('[data-period-label=previous]').textContent='Previous '+hours+'h · '+time(report.previousStart)+' → '+time(report.start)
    q('[data-period-label=current]').textContent='Latest '+hours+'h · '+time(report.start)+' → '+time(report.end)
    const tbody=q('.conditions-table tbody');tbody.replaceChildren()
    const rows=[['Price change',pct(previous.move),pct(current.move),pp(current.move!==null&&previous.move!==null?current.move-previous.move:null)],['Traded volume',usd(previous.volume),usd(current.volume),pct(volumeChange)],['Hourly volatility',pct(previous.volatility,false),pct(current.volatility,false),pp(volatilityChange)],['Largest hourly move',pct(previous.largest?.change??null),pct(current.largest?.change??null),'By absolute return'],['Observed hours',previous.observed+'/'+hours,current.observed+'/'+hours,current.complete&&previous.complete?'Complete':'Partial']]
    for(const row of rows){const tr=document.createElement('tr');row.forEach((value,i)=>{const cell=document.createElement(i?'td':'th');if(!i)(cell as HTMLTableCellElement).scope='row';cell.textContent=value;if(i)cell.dataset.label=i===1?'Previous '+hours+'h':i===2?'Latest '+hours+'h':'Difference';tr.append(cell)});tbody.append(tr)}
    q<HTMLButtonElement>('.conditions-share').disabled=!current.complete
    inspect();share?.update()
  }
  for(const b of wrap.querySelectorAll<HTMLButtonElement>('[data-period]'))b.onclick=()=>{hours=Number(b.dataset.period) as 6|12;refresh()}
  q<HTMLButtonElement>('.conditions-csv').disabled=!report.replay.rows.length
  q<HTMLButtonElement>('.conditions-csv').onclick=()=>{const url=URL.createObjectURL(new Blob([replayCsv(report.replay)],{type:'text/csv;charset=utf-8'}));urls.add(url);const a=document.createElement('a');a.href=url;a.download='sol-weather-hourly-observations.csv';a.click();setTimeout(()=>{URL.revokeObjectURL(url);urls.delete(url)},30000)}
  let share:ReturnType<typeof mountShareStudio>|undefined
  share=mountShareStudio(wrap,{name:'Market conditions',filename:'sol-market-briefing',enabled:()=>report.current.complete,get:()=>({title:report.current.complete?'SOL '+pct(report.current.move)+' over '+hours+' hours.':'An incomplete market snapshot.',caption:headline(),context:hours+'h metrics ending '+time(report.end)+' UTC | 24h chart | One SOL/USDC pool.',date:market.asOf,accent:'#b2d8de',metrics:[{label:hours+'h price move',value:pct(report.current.move)},{label:'Volume vs prior',value:pct(report.volumeChange)},{label:'Hourly volatility',value:pct(report.current.volatility,false)}],draw:(ctx,w,h)=>drawReplay(ctx,w,h,report.replay,23)})})
  q('.share-copy h2').innerHTML='Share the facts.<br><em>Keep the context.</em>'
  q('.share-copy>p').textContent='A market briefing with the comparison window, measured price move, volume change and source included.'
  q<HTMLButtonElement>('.conditions-share').onclick=()=>{share?.update();share?.open()}
  const resize=new ResizeObserver(draw);resize.observe(stage);refresh()
  return()=>{if(disposed)return;disposed=true;resize.disconnect();share?.dispose();urls.forEach(url=>URL.revokeObjectURL(url));wrap.remove()}
}
