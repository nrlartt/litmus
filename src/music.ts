import type {MarketData} from '../core/market'
import {marketReplay,replayCsv} from '../core/market-replay'
import {composeReplay,replayWav,replayLayers,REPLAY_RATE,type ReplayLayer} from './replay-audio'
import {drawReplay} from './replay-chart'
import {mountShareStudio} from './share-studio'
import './music.css'

export function mountMusic(root:HTMLElement,market:MarketData){
  const data=marketReplay(market),pct=(v:number|null)=>v===null?'—':(v>=0?'+':'')+v.toFixed(2)+'%',usd=(v:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',notation:'compact',maximumFractionDigits:2}).format(v)
  const time=(at:number)=>new Date(at*1000).toLocaleString('en-GB',{month:'short',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'UTC'})
  root.innerHTML=`<section class="market-music"><div class="replay-heading"><div><p class="replay-eyebrow">MUSIC / MARKET REPLAY</p><h1>Hear what<br><em>moved SOL.</em></h1></div><div class="replay-intro"><p>Review a day of price and volume in 48 seconds. Find the moments that mattered. See exactly what you hear.</p><span>Historical playback · One SOL/USDC pool</span><p class="replay-dates"></p></div></div>
  <div class="replay-summary"><div><span>Observed window change</span><strong data-stat="move"></strong></div><div><span>Observed trading volume</span><strong data-stat="volume"></strong></div><div><span>Largest hourly move</span><strong data-stat="largest"></strong></div><div><span>Hourly coverage</span><strong data-stat="coverage"></strong></div></div>
  <p class="replay-brief"></p><div class="replay-workspace"><div class="replay-main"><div class="replay-chart-head"><span>SOL / USDC <small>· USD</small></span><span class="replay-chart-hint">Select an hour to inspect</span></div><div class="replay-plot"><canvas role="img" aria-label="SOL hourly closing prices and traded volume. Use the hour slider or the data table to inspect each observation."></canvas></div><div class="replay-player"><button class="replay-play">Listen to the market</button><span class="replay-status" role="status"></span><label>Replay speed<select class="replay-speed" aria-label="Replay speed"><option value="4">0.5× · 96s</option><option value="2" selected>1× · 48s</option><option value="1">2× · 24s</option></select></label><button class="replay-loop" aria-pressed="true">Loop on</button><div class="replay-scrub"><button class="replay-prev" aria-label="Previous hour">←</button><input type="range" min="0" max="23" step="1" value="0" aria-label="Selected UTC hour"><button class="replay-next" aria-label="Next hour">→</button><output class="replay-position"></output></div></div></div>
  <aside class="replay-inspector"><p class="replay-eyebrow">UNDER THE PLAYHEAD</p><h2 class="replay-hour"></h2><strong class="replay-return"></strong><p class="replay-hour-note"></p><dl><div><dt>Open → close</dt><dd class="replay-prices"></dd></div><div><dt>Traded volume</dt><dd class="replay-hour-volume"></dd></div><div><dt>Versus median hour</dt><dd class="replay-ratio"></dd></div></dl><p class="replay-hearing"></p><button class="replay-capture">Share this observation ↗</button></aside></div>
  <section class="replay-moments"><div class="replay-section-head"><h2>Jump to the moments.</h2><p>The largest moves and busiest hour in this sample.</p></div><div class="replay-event-list"></div></section>
  <section class="replay-sound"><div class="replay-section-head"><h2>Know what you’re hearing.</h2><p>Switch layers off to isolate a signal. Sound follows the same hour as the chart.</p></div><div class="replay-layer-list"></div><div class="replay-audio-footer"><label>Listening volume<input class="replay-volume" aria-label="Listening volume" type="range" min="0" max="100" value="55"></label><button class="replay-wav">Download selected layers · WAV ↓</button><button class="replay-csv">Download observations · CSV ↓</button><span class="replay-feedback" role="status"></span></div></section>
  <details class="replay-method"><summary>Source, coverage & all observations</summary><p class="replay-method-copy"></p><p>Pitch starts at 220 Hz each hour and rises or falls with the open-to-close return, capped at ±5%. The bass pulse gets louder with the square root of volume relative to the busiest observed hour. Up to eight high ticks encode absolute return relative to the largest observed hourly move. These are descriptive mappings, not trading signals. Quiet gaps mean missing observations; no prices or trades are invented.</p><a class="replay-pool" target="_blank" rel="noreferrer">View the source pool on GeckoTerminal ↗</a><div class="replay-table-scroll"><table><caption>Completed hourly observations · UTC · USD</caption><thead><tr><th>Hour</th><th>Open</th><th>Close</th><th>Return</th><th>Volume</th></tr></thead><tbody></tbody></table></div></details><p class="replay-credit"><a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">Data by CoinGecko API</a><span>Snapshot replay · not a live market feed</span></p></section>`
  const wrap=root.querySelector<HTMLElement>('.market-music')!,q=<T extends HTMLElement=HTMLElement>(s:string)=>wrap.querySelector<T>(s)!
  q('[data-stat=move]').textContent=pct(data.move);q('[data-stat=volume]').textContent=data.rows.length?usd(data.volume):'—';q('[data-stat=largest]').textContent=pct(data.largest?.change??null);q('[data-stat=coverage]').textContent=data.rows.length+' / 24'
  q('.replay-dates').textContent=time(data.start)+' — '+time(data.end)+' UTC'
  q('.replay-brief').textContent=data.rows.length?`${data.rows.length} of 24 hours observed. ${data.busiest?`The busiest hour began ${time(data.busiest.at)} UTC, with ${usd(data.busiest.volume)} traded${data.busiest.volumeRatio===null?'':` (${data.busiest.volumeRatio.toFixed(1)}× the observed median)`}.`:''}`:'Hourly market observations are unavailable. Audio and exports will be available when observations return.'
  q('.replay-method-copy').textContent=`Snapshot retrieved ${time(market.asOf)} UTC. ${data.rows.length} completed hourly candles from one indexed SOL/USDC pool. This pool can differ from the wider market. Window change compares the first observed open with the last observed close. Volume totals include observed hours only. The chart shows hourly closes, not intrahour highs and lows.`
  q<HTMLAnchorElement>('.replay-pool').href='https://www.geckoterminal.com/solana/pools/'+encodeURIComponent(market.pool)
  const stage=q('.replay-plot'),canvas=q<HTMLCanvasElement>('canvas'),play=q<HTMLButtonElement>('.replay-play'),seek=q<HTMLInputElement>('.replay-scrub input'),volume=q<HTMLInputElement>('.replay-volume'),status=q('.replay-status')
  let secondsPerHour=2,score=composeReplay(data,secondsPerHour),position=0,epoch=0,playing=false,wanted=true,loop=true,disposed=false,frame=0,lastFrame=0,lastHour=-1,selected=0,exportHour=0
  let context:AudioContext|undefined,master:GainNode|undefined
  let voices:AudioBufferSourceNode[]=[],buffers:AudioBuffer[]=[]
  const gains:Partial<Record<ReplayLayer,GainNode>>={},enabled:Record<ReplayLayer,boolean>={price:true,volume:true,magnitude:true},urls=new Set<string>()
  const secondLabel=(n:number)=>Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0')
  const priceLabel=(n:number)=>'$'+n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:4})
  function draw(){const w=stage.clientWidth,h=stage.clientHeight,d=Math.min(devicePixelRatio||1,2);if(!w||!h)return;if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)}const c=canvas.getContext('2d')!;c.setTransform(d,0,0,d,0,0);drawReplay(c,w,h,data,selected)}
  function inspect(){
    const row=data.slots[selected];q('.replay-hour').textContent=time(data.start+selected*3600)+' UTC';q('.replay-return').textContent=pct(row?.change??null);q('.replay-return').dataset.direction=row&&row.change<0?'down':'up'
    q('.replay-hour-note').textContent=row?'Open-to-close hourly return':'No observation for this hour. Playback is silent.'
    q('.replay-prices').textContent=row?priceLabel(row.open)+' → '+priceLabel(row.close):'—';q('.replay-hour-volume').textContent=row?usd(row.volume):'—';q('.replay-ratio').textContent=row?.volumeRatio!=null?row.volumeRatio.toFixed(2)+'×':'—'
    q('.replay-hearing').textContent=row?`${row.change>0?'Rising':row.change<0?'Falling':'Level'} tone · ${Math.round(row.relativeVolume*100)}% of peak hourly volume${Math.abs(row.change)>5?' · pitch range capped':''}.`:'Missing hours remain visible on the timeline.'
    q<HTMLButtonElement>('.replay-capture').disabled=!row
    wrap.querySelectorAll<HTMLButtonElement>('[data-hour]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.hour)===selected)))
    seek.value=String(selected);seek.setAttribute('aria-valuetext',time(data.start+selected*3600)+' UTC'+(row?', return '+pct(row.change):', unavailable'));draw()
  }
  function update(){
    const label=playing?'Pause replay':context?.state==='suspended'?'Listen to the market':'Play market replay';if(play.textContent!==label)play.textContent=label;play.setAttribute('aria-pressed',String(playing))
    const text=!data.rows.length?'No hourly data':playing?'Playing historical observations':wanted?'Tap to enable audio':'Paused';if(status.textContent!==text)status.textContent=text
    q('.replay-position').textContent=secondLabel(position)+' / '+secondLabel(score.duration)
    const next=Math.min(23,Math.floor(position/secondsPerHour));if(next!==lastHour){selected=lastHour=next;inspect()}
  }
  function stop(){if(playing&&context)position=Math.max(0,context.currentTime-epoch);if(loop)position%=score.duration;else position=Math.min(score.duration,position);playing=false;for(const voice of voices){voice.onended=null;try{voice.stop()}catch{}voice.disconnect()}voices=[]}
  function startVoices(){
    if(!context||context.state!=='running'||!master||!wanted||disposed||!data.rows.length||voices.length)return
    if(position>=score.duration)position=0
    if(!buffers.length)buffers=replayLayers.map(key=>{const b=context!.createBuffer(1,score.layers[key].length,REPLAY_RATE);b.getChannelData(0).set(score.layers[key]);return b})
    const at=context.currentTime+.02;epoch=at-position
    voices=replayLayers.map((key,i)=>{const source=context!.createBufferSource();source.buffer=buffers[i];source.loop=loop;source.connect(gains[key]!);source.start(at,position);return source})
    voices[0].onended=()=>{if(!loop&&playing){stop();position=score.duration;wanted=false;update()}}
    playing=true;update()
  }
  function activate(){if(!data.rows.length)return;wanted=true
    try{if(!context){context=new AudioContext();master=context.createGain();master.gain.value=Number(volume.value)/100*.72;master.connect(context.destination);for(const key of replayLayers){const g=context.createGain();g.gain.value=enabled[key]?1:0;g.connect(master);gains[key]=g}context.onstatechange=()=>{if(context?.state==='running')startVoices();else if(playing)stop();update()}}
      void context.resume().then(startVoices).catch(()=>{q('.replay-feedback').textContent='Audio is unavailable. You can still inspect and download the observations.'});startVoices();update()
    }catch{q('.replay-feedback').textContent='Audio is unavailable. You can still inspect and download the observations.'}
  }
  function jump(index:number){const resume=playing;stop();position=Math.max(0,Math.min(23,index))*secondsPerHour;lastHour=-1;if(resume)startVoices();update()}
  play.onclick=()=>{if(playing){wanted=false;stop();update()}else activate()}
  seek.oninput=()=>jump(Number(seek.value));q<HTMLButtonElement>('.replay-prev').onclick=()=>jump(selected-1);q<HTMLButtonElement>('.replay-next').onclick=()=>jump(selected+1)
  canvas.onclick=e=>{const r=canvas.getBoundingClientRect(),left=r.width<500?53:75,step=(r.width-left-24)/24;jump(Math.floor((e.clientX-r.left-left)/step))}
  q<HTMLButtonElement>('.replay-loop').onclick=()=>{loop=!loop;voices.forEach(v=>v.loop=loop);q('.replay-loop').textContent=loop?'Loop on':'Loop off';q('.replay-loop').setAttribute('aria-pressed',String(loop))}
  q<HTMLSelectElement>('.replay-speed').onchange=()=>{const resume=playing;stop();const hour=position/secondsPerHour;secondsPerHour=Number(q<HTMLSelectElement>('.replay-speed').value);score=composeReplay(data,secondsPerHour);buffers=[];position=Math.min(hour*secondsPerHour,score.duration-.001);if(resume)startVoices();update()}
  volume.oninput=()=>{if(context&&master)master.gain.setTargetAtTime(Number(volume.value)/100*.72,context.currentTime,.02)}
  for(const [key,title,description] of [['price','01 / Price direction','Rising tone = price up. Falling tone = price down. Every hour starts at the same pitch.'],['volume','02 / Trading volume','A louder bass pulse means more volume relative to the busiest observed hour.'],['magnitude','03 / Move size','More high ticks mean a larger absolute hourly return, regardless of direction.']] as const){
    const label=document.createElement('label');label.className='replay-layer';const check=document.createElement('input');check.type='checkbox';check.checked=true;check.ariaLabel=title.slice(5)+' audio layer';check.dataset.layer=key;const body=document.createElement('span'),strong=document.createElement('strong'),small=document.createElement('small');strong.textContent=title;small.textContent=description;body.append(strong,small);label.append(check,body);q('.replay-layer-list').append(label)
    check.onchange=()=>{enabled[key]=check.checked;if(context&&gains[key])gains[key]!.gain.setTargetAtTime(check.checked?1:0,context.currentTime,.015);q('.replay-feedback').textContent=replayLayers.some(k=>enabled[k])?'':'All audio layers are muted.'}
  }
  for(const [label,row,detail] of [['Largest rise',data.rise,data.rise?pct(data.rise.change):'No positive hour'],['Largest fall',data.fall,data.fall?pct(data.fall.change):'No negative hour'],['Busiest hour',data.busiest,data.busiest?usd(data.busiest.volume):'No observations']] as const){
    const b=document.createElement('button');const name=document.createElement('span'),value=document.createElement('strong'),when=document.createElement('small');name.textContent=label;value.textContent=detail;when.textContent=row?time(row.at)+' UTC ↗':'Within the observed sample';b.append(name,value,when);b.disabled=!row
    if(row){const hour=(row.at-data.start)/3600;b.dataset.hour=String(hour);b.onclick=()=>jump(hour)}q('.replay-event-list').append(b)
  }
  for(let i=0;i<24;i++){const row=data.slots[i],tr=document.createElement('tr'),th=document.createElement('th'),b=document.createElement('button');b.textContent=time(data.start+i*3600);b.dataset.hour=String(i);b.onclick=()=>jump(i);th.append(b);th.scope='row';tr.append(th);for(const value of row?[priceLabel(row.open),priceLabel(row.close),pct(row.change),usd(row.volume)]:['—','—','Unavailable','—']){const td=document.createElement('td');td.textContent=value;tr.append(td)}q('tbody').append(tr)}
  function download(blob:Blob,name:string){const url=URL.createObjectURL(blob);urls.add(url);const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>{URL.revokeObjectURL(url);urls.delete(url)},30000)}
  q<HTMLButtonElement>('.replay-wav').onclick=()=>download(replayWav(score,enabled),'sol-market-replay.wav')
  q<HTMLButtonElement>('.replay-csv').onclick=()=>download(new Blob([replayCsv(data)],{type:'text/csv;charset=utf-8'}),'sol-hourly-observations.csv')
  const share=mountShareStudio(wrap,{name:'Market replay',filename:'sol-market-observation',enabled:()=>!!data.rows.length,get:()=>{const row=data.slots[exportHour];return {title:row?'SOL '+pct(row.change)+' in one hour.':'SOL: the observed day.',caption:row?time(row.at)+' UTC · '+usd(row.volume)+' traded.':'Observed hourly market replay.',context:'Selected '+time(data.start+exportHour*3600)+' UTC | One SOL/USDC pool | '+data.rows.length+'/24 hours observed.',date:market.asOf,accent:'#b9decf',metrics:[{label:'Selected hour',value:row?pct(row.change):'—'},{label:'Hour volume',value:row?usd(row.volume):'—'},{label:'Vs median',value:row?.volumeRatio!=null?row.volumeRatio.toFixed(2)+'×':'—'}],draw:(c,w,h)=>drawReplay(c,w,h,data,exportHour)}}})
  q('.share-copy h2').innerHTML='Share what<br><em>you found.</em>'
  q('.share-copy>p').textContent='Export the selected hour with its price move, traded volume, timestamp and data source. A market observation you can explain.'
  q<HTMLButtonElement>('.replay-capture').onclick=()=>{exportHour=selected;share.update();share.open()}
  if(!data.rows.length)for(const b of wrap.querySelectorAll<HTMLButtonElement|HTMLInputElement|HTMLSelectElement>('.replay-player button,.replay-player input,.replay-player select,.replay-wav,.replay-csv,.replay-layer input'))b.disabled=true
  const resize=new ResizeObserver(draw);resize.observe(stage)
  const tick=(now:number)=>{if(disposed)return;if(now-lastFrame>80){lastFrame=now;if(playing&&context){position=Math.max(0,context.currentTime-epoch);position=loop?position%score.duration:Math.min(score.duration,position)}if(!document.hidden)update()}frame=requestAnimationFrame(tick)}
  update();activate();frame=requestAnimationFrame(tick)
  return()=>{disposed=true;wanted=false;stop();cancelAnimationFrame(frame);resize.disconnect();share.dispose();if(context){context.onstatechange=null;void context.close()}urls.forEach(url=>URL.revokeObjectURL(url));wrap.remove()}
}
