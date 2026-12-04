import type { MarketData } from '../core/market'
import './atmosphere.css'
import {mountShareStudio} from './share-studio'
import {mountArtDirection} from './art-direction'

type Mode = 'weather' | 'sound'
type Candle = MarketData['hourly'][number]
type Observation = Candle & { change: number; strength: number; pitch: number }
const beat = 0.68
const TAU = Math.PI * 2
const scale = [-12, -10, -7, -5, -3, 0, 2, 5, 7, 9, 12]
const sampleRate = 24000
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x))
const ms = (time: number) => time < 100000000000 ? time * 1000 : time
function observations(data: MarketData): Observation[] {
  const unique = new Map<number, Candle>()
  for (const b of data.hourly) {
    if ([b.at,b.open,b.close,b.volume].every(Number.isFinite) && b.open > 0 && b.close > 0 && b.volume >= 0) unique.set(b.at, b)
  }
  const rows = Array.from(unique.values()).sort((a,b) => a.at-b.at).slice(-24)
  const maximum = Math.max(0,...rows.map(c=>c.volume))
  return rows.map(c=>{
    const change = (c.close / c.open - 1) * 100
    const degree = Math.round(5 + 5 * clamp(change / 3, -1, 1))
    return {...c, change, strength: maximum ? Math.sqrt(c.volume / maximum) : 0, pitch: 220 * 2 ** (scale[degree] / 12)}
  })
}
function makeScore(rows: Observation[]): Float32Array {
  const pcm = new Float32Array(Math.ceil(rows.length * beat * sampleRate))
  rows.forEach((b, i) => {
    const offset = Math.round(i * beat * sampleRate)
    for (let n = 0; n < beat * sampleRate && offset + n < pcm.length; n++) {
      const t = n / sampleRate
      const attack = Math.min(t / .012, 1)
      const release = Math.min(1, (beat - t) / .055)
      const phase = TAU * b.pitch * t
      const envelope = attack * release * Math.exp(-t * 4.3)
      pcm[offset+n] = (.10 + .30 * b.strength) * envelope * (Math.sin(phase) + .27*Math.sin(2*phase) + .12*b.strength*Math.sin(3*phase))
    }
  })
  return pcm
}
function wav(samples: Float32Array) {
  const bytes = new ArrayBuffer(44 + samples.length * 2)
  const d = new DataView(bytes)
  const tag = (offset: number, s: string) => { for (let i = 0; i < s.length; i++) d.setUint8(i+offset, s.charCodeAt(i)) }
  tag(0,'RIFF'); d.setUint32(4, bytes.byteLength-8, true); tag(8,'WAVE')
  tag(12,'fmt '); d.setUint32(16,16,true); d.setUint16(20,1,true); d.setUint16(22,1,true)
  d.setUint32(24,sampleRate,true); d.setUint32(28,sampleRate*2,true); d.setUint16(32,2,true); d.setUint16(34,16,true)
  tag(36,'data'); d.setUint32(40,samples.length*2,true)
  samples.forEach((v,i)=>d.setInt16(44+i*2,clamp(v,-1,1)*32767,true))
  return new Blob([bytes],{type:'audio/wav'})
}
const hash = (seed: number) => { const v=Math.sin(seed*127.1+31.7)*43758.5453; return v-Math.floor(v) }
function sky(c: CanvasRenderingContext2D, w: number, h: number, rows: Observation[], pools: number | null, drift: number,light=0) {
  const bg = c.createLinearGradient(0,0,w*.28,h)
  bg.addColorStop(0,light?'#302135':'#071626'); bg.addColorStop(.48,light?'#6b4351':'#19354a'); bg.addColorStop(.77,light?'#b77a6d':'#365968'); bg.addColorStop(1,'#101c2b')
  c.fillStyle=bg; c.fillRect(0,0,w,h)
  const bloom=c.createRadialGradient(w*.68,h*.42,0,w*.68,h*.42,w*.6);bloom.addColorStop(0,light?'#f2b48526':'#9be6cc20');bloom.addColorStop(1,'#b8f2dc00');c.fillStyle=bloom;c.fillRect(0,0,w,h)
  const max = Math.max(1, ...rows.map(v=>Math.abs(v.change)))
  const value = (x: number, prop:'change'|'strength') => {
    if (!rows.length) return 0
    const f=clamp(x,0,1)*(rows.length-1), j=Math.floor(f)
    return rows[j][prop]+(rows[Math.min(j+1,rows.length-1)][prop]-rows[j][prop])*(f-j)
  }
  // Every contour shares the hourly return profile. Wind spacing follows traded volume.
  const aurora = c.createLinearGradient(0,0,w,h*.75)
  aurora.addColorStop(0,light?'#e9ae8d':'#59b59c'); aurora.addColorStop(.42,light?'#ffe6bc':'#bef5bc'); aurora.addColorStop(.78,light?'#d7a6be':'#89bdba'); aurora.addColorStop(1,'#b8a3ba')
  if(rows.length){
    c.strokeStyle=aurora
    for(let k=0;k<124;k++){
      const s=k/123
      c.beginPath()
      for(let j=0;j<=168;j++){
        const x=j/168, a=value(x,'strength'),r=value(x,'change')/max
        const bell=Math.pow(Math.sin(Math.PI * s),1.3)
        const arch=.17*Math.sin(x*5.6-1+s*1.8)+.052*Math.sin(x*13+s*3+drift*.1)
        const y=(.58+arch-.052*r+(s-.5)*(.09+a*.29)+bell*.045*Math.sin(9*x+s*3))*h
        if(j===0)c.moveTo(0,y);else c.lineTo(w*x,y)
      }
      c.globalAlpha=.11+.35*Math.sin(s*Math.PI)**2;c.lineWidth=Math.max(.6,w/1400);c.stroke()
    }
    c.globalAlpha=1
    // Two dark silhouettes make the sky plane readable without changing the quantitative traces.
    for(let i=0;i<2;i++){
      c.beginPath();c.moveTo(0,h)
      for(let k=0;k<=95;k++){const x=k/95;c.lineTo(x*w,h*(.87+i*.055+Math.sin(x*9+i)*.032+Math.sin(x*22+i)*.009-value(x,'strength')*.018))}
      c.lineTo(w,h);c.fillStyle=i?'#0a1622':'#182b37';c.fill()
    }
  }
  const n=Math.min(160,Math.max(0,pools??0))
  for(let i=0;i<n;i++){
    const x=(.035+hash(i+2)*.93)*w,y=(.05+hash(i+668)*.38)*h,size=.65+hash(i+42)*1.3
    c.fillStyle='rgba(229,251,232,'+(.45+hash(i+74)*.5)+')';c.beginPath();c.arc(x,y,size,0,TAU);c.fill()
    if(i%15===0){c.fillRect(x-size*2.6,y-.45,size*5.2,.9);c.fillRect(x-.45,y-size*2.6,.9,size*5.2)}
  }
}
function spectrum(c: CanvasRenderingContext2D,w:number,h:number,rows:Observation[],pos:number,disc=true) {
  if(disc){vinyl(c,w,h,rows,pos);return}
  const bg=c.createLinearGradient(0,0,w,h);bg.addColorStop(0,'#171120');bg.addColorStop(.6,'#261a35');bg.addColorStop(1,'#120f1c');c.fillStyle=bg;c.fillRect(0,0,w,h)
  if(!rows.length)return
  const padding=w*.055,usable=w-padding*2,period=usable/rows.length,axis=h*.53
  for(let k=0;k<5;k++){const y=h*(.18+k*.16);c.strokeStyle='#503955';c.globalAlpha=.32;c.lineWidth=1;c.beginPath();c.moveTo(padding,y);c.lineTo(w-padding,y);c.stroke()}
  c.globalAlpha=1
  const selected=Math.min(rows.length-1,Math.floor(pos/beat))
  rows.forEach((row,i)=>{
    const start=padding+i*period;const amplitude=(.10+.32*row.strength)*h
    const g=c.createLinearGradient(0,axis-amplitude,0,axis+amplitude)
    g.addColorStop(0,'#e1c6fa');g.addColorStop(.42,'#a48de8');g.addColorStop(.53,'#f7ddb6');g.addColorStop(1,'#534565')
    const cycles=row.pitch/62
    c.fillStyle=g
    for(let k=0;k<17;k++){
      const t=k/17, env=Math.sin(Math.PI*t)**.55
      const val=(.09+.88*Math.abs(Math.sin((t*cycles+.12)*Math.PI))**1.4)*env
      const y=Math.max(1.5,amplitude*val)
      c.globalAlpha=i===selected?.96:.76
      c.fillRect(start+t*period,axis-y,Math.max(.68,period/25),y*1.6)
    }
  })
  c.globalAlpha=1
  const x=padding+clamp(pos/(beat*rows.length),0,1)*usable
  c.strokeStyle='#ffddaf';c.lineWidth=1.4;c.beginPath();c.moveTo(x,h*.105);c.lineTo(x,h*.89);c.stroke()
  c.fillStyle='#ffddaf';c.beginPath();c.moveTo(x-4,h*.1);c.lineTo(x+4,h*.1);c.lineTo(x,h*.12);c.fill()
}

function vinyl(c:CanvasRenderingContext2D,w:number,h:number,rows:Observation[],pos:number){
  const bg=c.createLinearGradient(0,0,w,h);bg.addColorStop(0,'#1e152b');bg.addColorStop(.6,'#100e1e');bg.addColorStop(1,'#282035');c.fillStyle=bg;c.fillRect(0,0,w,h)
  if(!rows.length)return
  const x=w*.5,y=h*.52,r=Math.min(w*.38,h*.39),inner=r*.43
  const light=c.createRadialGradient(x,y,inner,x,y,r*1.5);light.addColorStop(0,'#ad75ed14');light.addColorStop(.6,'#b47eea09');light.addColorStop(1,'#00000000');c.fillStyle=light;c.fillRect(0,0,w,h)
  for(let j=0;j<7;j++){c.beginPath();c.arc(x,y,inner*(.35+j*.12),0,TAU);c.strokeStyle='#a291bd20';c.lineWidth=.7;c.stroke()}
  rows.forEach((b,i)=>{
    const a=i/rows.length*TAU-Math.PI/2,active=Math.floor(pos/beat)===i
    for(let k=0;k<15;k++){
      const angle=a+(k+.5)/15*TAU/rows.length,level=Math.sin(k/14*Math.PI)*(.2+.8*b.strength),radius=inner+(r-inner)*(.25+.75*level)
      const g=c.createLinearGradient(x+Math.cos(angle)*inner,y+Math.sin(angle)*inner,x+Math.cos(angle)*r,y+Math.sin(angle)*r)
      g.addColorStop(0,'#eacba1');g.addColorStop(.4,active?'#e4c4ff':'#baa0e8');g.addColorStop(1,'#7156a3')
      c.strokeStyle=g;c.lineWidth=Math.max(1,r/180);c.globalAlpha=active?1:.7
      c.beginPath();c.moveTo(x+Math.cos(angle)*inner,y+Math.sin(angle)*inner);c.lineTo(x+Math.cos(angle)*radius,y+Math.sin(angle)*radius);c.stroke()
      // Hourly return changes the outer contour; volume changes the ray lengths.
      const outer=r*(1.04+Math.min(Math.abs(b.change),6)*.014)
      c.strokeStyle=active?'#f3d3a4':'#b296d46b';c.lineWidth=1;c.beginPath();c.arc(x,y,outer,angle,angle+TAU/rows.length/18);c.stroke()
    }
  })
  c.globalAlpha=1;c.textAlign='center';c.fillStyle='#e9ddf4';c.font=Math.round(r*.23)+'px "Instrument Serif",Georgia';c.fillText('SOL',x,y+r*.025)
  c.fillStyle='#a89ab9';c.font=Math.max(9,Math.round(r*.055))+'px "IBM Plex Mono",monospace';c.fillText(rows.length+' HOURS / ONE SCORE',x,y+r*.15);c.textAlign='left'
}

export function mountAtmosphere(root:HTMLElement, market:MarketData, _tr:boolean, mode:Mode):()=>void {
  const tr=false
  const txt=(en:string,turkish:string)=>tr?turkish:en
  const lang=tr?'tr-TR':'en-US',weather=mode==='weather',rows=observations(market)
  const format=(value:number,n=2)=>value.toLocaleString(lang,{maximumFractionDigits:n})
  const usd=(value:number)=>new Intl.NumberFormat(lang,{style:'currency',currency:'USD',notation:'compact',maximumFractionDigits:2}).format(value)
  const clock=(at:number,day=false)=>new Intl.DateTimeFormat(lang,{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'UTC',...(day?{day:'numeric',month:'short'}:{})}).format(new Date(ms(at)))
  const validDate=Number.isFinite(market.asOf)
  const poolCount=Number.isInteger(market.newPools24h)&&market.newPools24h!==null&&market.newPools24h>=0?market.newPools24h:null
  const title=weather?'The market, as a sky.':'The market has a pulse.'
  const volume=rows.reduce((sum,b)=>sum+b.volume,0)
  const vol=rows.length>1?Math.sqrt(rows.reduce((sum,r)=>sum+(r.change-rows.reduce((total,r)=>total+r.change,0)/rows.length)**2,0)/(rows.length-1)):null
  const move=rows.length?100*(rows.at(-1)!.close/rows[0].open-1):null
  const pct=(n:number|null,signed=false)=>n===null?'—':(signed&&n>0?'+':'')+format(n)+'%'
  const summary=move===null?txt('Hourly SOL pool observations are unavailable.','Saatlik SOL havuz gözlemlerine ulaşılamadı.'):weather?
    (tr?`İzlenen SOL havuzunda ${rows.length} saatlik mum boyunca fiyat ${pct(Math.abs(move))} ${move>0?'yükseldi':move<0?'düştü':'değişti'}; işlem hacmi ${usd(volume)} oldu.`:`Across ${rows.length} observed hourly candles, SOL ${move>0?'rose':move<0?'fell':'changed by'} ${pct(Math.abs(move))} in this pool on ${usd(volume)} of volume.`):
    (tr?`İzlenen SOL havuzundaki ${rows.length} saatlik mumdan üretilen ${format(rows.length*beat,1)} saniyelik bir beste.`:`A ${format(rows.length*beat,1)}-second score composed from ${rows.length} hourly candles in one SOL pool.`)
  const wrap=document.createElement('div');wrap.className='atmo '+(weather?'atmo-weather':'atmo-sound')
  root.replaceChildren(wrap)
  const make=<K extends keyof HTMLElementTagNameMap>(tag:K,parent:HTMLElement,cls='',text='')=>{
    const node=document.createElement(tag);if(cls)node.className=cls;if(text)node.textContent=text;parent.append(node);return node
  }
  const head=make('div',wrap,'atmo-head')
  make('p',head,'atmo-meta',weather?'WEATHER / SOLANA':'MUSIC / SOLANA')
  make('h1',head,'',title)
  make('p',head,'atmo-deck',summary)
  const canvasBox=make('div',wrap,'atmo-figure')
  const art=make('canvas',canvasBox);art.setAttribute('aria-hidden','true')
  const stamp=make('div',canvasBox,'atmo-over')
  make('span',stamp,'',weather?txt('Pool atmosphere','Havuz atmosferi'):txt('Hourly score','Saatlik beste'))
  make('span',stamp,'',validDate?clock(market.asOf,true)+' UTC':'UTC')
  const axes=make('div',canvasBox,'atmo-axis')
  make('span',axes,'',rows.length?clock(rows[0].at)+' UTC':'—')
  make('span',axes,'',rows.length?clock(rows.at(-1)!.at)+' UTC':'—')
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)')
  let pos=0,epoch=0,raf=0,disposed=false,playing=false,muted=false,busy=false
  let skyFrame=0,skyTime=0,lastSkyTick=0,skyMoving=!reduced.matches
  let ctx:AudioContext|undefined,voice:AudioBufferSourceNode|undefined,gain:GainNode|undefined,buffer:AudioBuffer|undefined,pcm:Float32Array|undefined
  let downloadUrl=''
  const duration=rows.length*beat
  let disc=true
  let inspected=rows.length-1,capturedSky=0,coverPos=0,light=0
  const selected=()=>rows[Math.min(rows.length-1,Math.floor(pos/beat))]
  const draw=()=>{
    const w=canvasBox.clientWidth,h=canvasBox.clientHeight;if(!w||!h)return
    const dpr=Math.min(2,window.devicePixelRatio||1)
    if(art.width!==Math.round(w*dpr)||art.height!==Math.round(h*dpr)){art.width=Math.round(w*dpr);art.height=Math.round(h*dpr)}
    const c=art.getContext('2d');if(!c)return;c.setTransform(dpr,0,0,dpr,0,0)
    if(weather){
      sky(c,w,h,rows,poolCount,skyTime,light)
      if(rows.length>1){
        const x=18+(w-36)*inspected/(rows.length-1)
        c.strokeStyle='#dfefe260';c.setLineDash([3,5]);c.beginPath();c.moveTo(x,55);c.lineTo(x,h-40);c.stroke();c.setLineDash([])
        c.fillStyle='#d3edcf';c.beginPath();c.arc(x,h-44,3,0,TAU);c.fill()
      }
    }else spectrum(c,w,h,rows,pos,disc)
  }
  const resize=new ResizeObserver(draw);resize.observe(canvasBox)
  const observerNotes=make('div',wrap,'atmo-footnote')
  const interpretation=make('span',observerNotes,'',weather?
    txt('Wind density follows volume. The horizon bends with hourly returns.','Rüzgâr yoğunluğu hacmi, ufuk çizgisindeki kıvrımlar saatlik getiriyi izler.'):
    'Each sector is an hour. Ray length follows volume; the rim traces returns.')
  const link=make('a',observerNotes,'atmo-credit');link.href='https://www.coingecko.com/en/api';link.target='_blank';link.rel='noreferrer'
  const mark=make('img',link);mark.src='/brand/coingecko.svg';mark.alt='';link.append('Data by CoinGecko API')
  let refresh=()=>{draw()}
  let shareStudio:ReturnType<typeof mountShareStudio>|undefined
  const stopVoice=()=>{if(voice){voice.onended=null;try{voice.stop()}catch{}voice.disconnect();voice=undefined}}
  const stop=()=>{if(playing&&ctx)pos=clamp(ctx.currentTime-epoch,0,duration);playing=false;stopVoice();cancelAnimationFrame(raf)}
  if(!weather){
    const controls=make('div',wrap,'atmo-console')
    const play=make('button',controls,'atmo-play',txt('Play score','Besteyi çal')),mute=make('button',controls,'atmo-secondary',txt('Mute','Sesi kapat'))
    const seekWrap=make('label',controls,'atmo-scrub');const track=make('span',seekWrap,'',txt('Timeline','Zaman çizgisi'))
    const slider=make('input',seekWrap);slider.type='range';slider.min='0';slider.max=String(duration);slider.step='.01';slider.value='0';slider.setAttribute('aria-label',track.textContent??'')
    const timer=make('output',controls,'atmo-timer')
    const save=make('button',controls,'atmo-secondary',txt('Save WAV','WAV indir'));save.setAttribute('aria-label',txt('Download score as WAV','Besteyi WAV olarak indir'))
    const shape=make('button',controls,'atmo-secondary','Waveform');shape.setAttribute('aria-label','Switch artwork between record and waveform')
    shape.onclick=()=>{disc=!disc;shape.textContent=disc?'Waveform':'Record';interpretation.textContent=disc?'Each sector is an hour. Ray length follows volume; the rim traces returns.':'Each column is one hour. Height maps volume; oscillations map pitch.';refresh();shareStudio?.update()}
    const note=make('p',wrap,'atmo-note');const message=make('p',wrap,'atmo-status');message.setAttribute('role','status')
    let prevIndex=-1
    refresh=()=>{
      if(disposed)return
      play.textContent=playing?txt('Pause','Duraklat'):pos>=duration&&duration>0?txt('Replay','Yeniden çal'):txt('Play score','Besteyi çal')
      play.setAttribute('aria-pressed',String(playing));mute.setAttribute('aria-pressed',String(muted));mute.textContent=muted?txt('Unmute','Sesi aç'):txt('Mute','Sesi kapat')
      slider.value=String(pos);timer.textContent=format(pos,1)+' / '+format(duration,1)+' s'
      const b=selected();const index=Math.floor(pos/beat)
      if(b&&index!==prevIndex){prevIndex=index;note.textContent=clock(b.at)+' UTC  ·  '+pct(b.change,true)+'  ·  '+format(b.pitch,0)+' Hz  ·  '+usd(b.volume)}
      draw()
    }
    function step(){if(!playing||!ctx||disposed)return;pos=Math.min(duration,ctx.currentTime-epoch);refresh();raf=requestAnimationFrame(step)}
    function startVoice(){
      if(!ctx||!gain||!buffer||disposed)return
      stopVoice();if(pos>=duration)pos=0
      voice=ctx.createBufferSource();voice.buffer=buffer;voice.connect(gain)
      voice.onended=()=>{pos=duration;playing=false;cancelAnimationFrame(raf);refresh()}
      epoch=ctx.currentTime-pos;playing=true;voice.start(0,pos);cancelAnimationFrame(raf);step()
    }
    play.onclick=async()=>{
      if(busy)return
      if(playing){stop();refresh();return}
      busy=true
      try{
        if(!ctx){ctx=new AudioContext();gain=ctx.createGain();gain.gain.value=muted?0:.8;gain.connect(ctx.destination)}
        await ctx.resume();if(disposed)return
        if(!buffer){pcm??=makeScore(rows);buffer=ctx.createBuffer(1,pcm.length,sampleRate);buffer.getChannelData(0).set(pcm)}
        startVoice()
      }catch{message.textContent=txt('Audio playback is unavailable. Download the WAV to listen.','Ses oynatılamıyor. Dinlemek için WAV dosyasını indir.')}
      finally{busy=false}
    }
    mute.onclick=()=>{muted=!muted;if(ctx&&gain)gain.gain.setTargetAtTime(muted?0:.8,ctx.currentTime,.015);refresh()}
    slider.oninput=()=>{const resume=playing;stop();pos=Number(slider.value);if(resume&&pos<duration)startVoice();else refresh()}
    save.onclick=()=>{pcm??=makeScore(rows);if(downloadUrl)URL.revokeObjectURL(downloadUrl);downloadUrl=URL.createObjectURL(wav(pcm));const a=document.createElement('a');a.href=downloadUrl;a.download='solana-market-sound-'+new Date(ms(market.asOf)).toISOString().slice(0,10)+'.wav';a.click()}
    for(const c of [play,mute,save,slider])c.disabled=!rows.length
  }
  if(weather&&rows.length){
    const probe=make('div',wrap,'weather-probe')
    const label=make('label',probe,'','Explore the hours')
    const slider=make('input',label);slider.type='range';slider.min='0';slider.max=String(rows.length-1);slider.value=String(rows.length-1);slider.setAttribute('aria-label','Inspect an observed hour')
    const value=make('output',probe)
    const updateHour=()=>{inspected=Number(slider.value);const row=rows[inspected];value.textContent=clock(row.at)+' UTC · '+pct(row.change,true)+' · '+usd(row.volume)+' volume';draw()}
    slider.oninput=updateHour;updateHour()
  }
  const metrics=make('dl',wrap,'atmo-metrics')
  const metric=(a:string,b:string)=>{const item=make('div',metrics);make('dt',item,'',a);make('dd',item,'',b)}
  metric(txt('Observed volume','Gözlenen hacim'),rows.length?usd(volume):'—');metric(txt('Hourly volatility','Saatlik volatilite'),pct(vol));metric(weather?txt('Observed new pools','Gözlenen yeni havuzlar'):txt('Notes','Nota sayısı'),weather?poolCount===null?'—':format(poolCount,0):String(rows.length))
  const info=make('details',wrap,'atmo-method');make('summary',info,'',txt('Observations and method','Gözlemler ve yöntem'))
  make('p',info,'',txt('Each candle uses USD prices from the selected SOL pool. Hourly volatility is the sample standard deviation of open-to-close percentage returns. A single pool can behave differently from the wider Solana market.','Her mum seçilen SOL havuzunun USD fiyatlarına dayanır. Saatlik volatilite, açılıştan kapanışa yüzde getirilerin örnek standart sapmasıdır. Tek bir havuzun hareketi Solana genelinden farklı olabilir.'))
  if(weather)make('p',info,'',txt('One star represents one observed new pool. This is a single-page sample of up to 20 pools, not the network total. A missing observation remains blank.','Her yıldız gözlenen bir yeni havuzu temsil eder. Bu, en fazla 20 havuz içeren tek sayfalık örneklemdir; ağın toplamı değildir. Eksik gözlem boş bırakılır.'))
  else make('p',info,'',txt('Every hour lasts 0.68 seconds. Returns from −3% to +3% map to eleven notes around A3 (220 Hz). Loudness and overtone strength rise with the square root of relative volume. Missing hours are omitted.','Her saat 0,68 saniye sürer. −%3 ile +%3 arası getiriler La3 (220 Hz) çevresindeki on bir notaya eşlenir. Ses seviyesi ve üst tonlar göreli hacmin kareköküyle artar. Eksik saatler atlanır.'))
  if(weather)make('p',info,'','Poster headlines describe hourly volatility: below 0.6% is quieter, 0.6% to 1.5% is moving currents, and 1.5% or more is turbulent. These are visual categories, not forecasts.')
  if(market.pool){const p=make('p',info);p.append(txt('Observed pool · ','İzlenen havuz · '));const a=make('a',p,'',market.pool);a.href='https://www.geckoterminal.com/solana/pools/'+encodeURIComponent(market.pool);a.rel='noreferrer';a.target='_blank'}
  if(rows.length){const box=make('div',info,'atmo-table');const table=make('table',box);const hr=make('tr',make('thead',table))
    for(const name of ['UTC',txt('Open · USD','Açılış · USD'),txt('Close · USD','Kapanış · USD'),txt('Return','Getiri'),txt('Volume · USD','Hacim · USD')]){const th=make('th',hr,'',name);th.scope='col'}
    const tbody=make('tbody',table)
    for(const b of rows){const row=make('tr',tbody);for(const v of [clock(b.at,true),format(b.open,4),format(b.close,4),pct(b.change,true),format(b.volume,2)])make('td',row,'',v)}
  }
  const mood=vol===null?'An unfinished sky.':vol>=1.5?'Turbulent skies.':vol>=.6?'Moving currents.':'A quieter kind of day.'
  if(weather){const condition=make('div',canvasBox,'weather-condition');make('strong',condition,'',mood);make('span',condition,'','A PORTRAIT OF THE LAST '+rows.length+' OBSERVED HOURS')}
  const direction=weather?mountArtDirection(canvasBox,{palettes:['Aurora','Afterglow'],change:index=>{light=index;draw();shareStudio?.update()},capture:()=>{capturedSky=skyTime;shareStudio?.update();shareStudio?.open()}}):()=>{}
  const shareTop=make('button',head,'atmo-share-top',weather?'Capture this sky':'Create cover art')
  shareTop.onclick=()=>{capturedSky=skyTime;coverPos=pos;shareStudio?.update();shareStudio?.open()}
  shareStudio=mountShareStudio(wrap,{
    name:weather?'Weather':'Music',filename:weather?'solana-weather':'solana-music',enabled:()=>rows.length>0,
    get:()=>({
      title:weather?mood:'The sound of Solana.',caption:summary,
      context:'One SOL/USDC pool · '+rows.length+' observed hourly candles · '+(weather?'Weather is a visual metaphor.':'A score generated from returns and volume.'),
      date:market.asOf,accent:weather?'#a9ded6':'#d6b5f3',
      metrics:weather?[{label:'Price move',value:pct(move,true)},{label:'Volume',value:rows.length?usd(volume):'—'},{label:'Volatility',value:pct(vol)}]:[{label:'Notes',value:String(rows.length)},{label:'Duration',value:format(duration,1)+'s'},{label:'Volume',value:rows.length?usd(volume):'—'}],
      draw:(c,w,h)=>{if(weather)sky(c,w,h,rows,poolCount,capturedSky,light);else spectrum(c,w,h,rows,coverPos,disc)},
    }),
  })
  refresh()
  const skyTick=(now:number)=>{
    if(disposed||!skyMoving||document.hidden)return
    if(now-lastSkyTick>=40){skyTime+=Math.min(.08,(now-lastSkyTick)/1000);lastSkyTick=now;draw()}
    skyFrame=requestAnimationFrame(skyTick)
  }
  const toggleSky=()=>{
    cancelAnimationFrame(skyFrame)
    if(weather&&skyMoving&&!document.hidden){lastSkyTick=performance.now();skyFrame=requestAnimationFrame(skyTick)}
  }
  let skyButton:HTMLButtonElement|undefined
  if(weather&&rows.length){
    skyButton=make('button',observerNotes,'atmo-motion')
    const label=()=>{skyButton!.textContent=skyMoving?txt('Pause motion','Hareketi durdur'):txt('Play motion','Hareketi başlat');skyButton!.setAttribute('aria-pressed',String(skyMoving))}
    skyButton.onclick=()=>{skyMoving=!skyMoving;label();toggleSky()}
    label();toggleSky()
  }
  const visibility=()=>{if(document.hidden&&playing){stop();refresh()}toggleSky()}
  document.addEventListener('visibilitychange',visibility)
  const motion=()=>{if(reduced.matches){skyMoving=false;toggleSky();if(skyButton){skyButton.textContent=txt('Play motion','Hareketi başlat');skyButton.setAttribute('aria-pressed','false')}draw()}}
  reduced.addEventListener('change',motion)
  return ()=>{direction();disposed=true;stop();shareStudio?.dispose();cancelAnimationFrame(skyFrame);resize.disconnect();reduced.removeEventListener('change',motion);document.removeEventListener('visibilitychange',visibility);gain?.disconnect();if(ctx)void ctx.close().catch(()=>{});if(downloadUrl)URL.revokeObjectURL(downloadUrl);wrap.remove()}
}
