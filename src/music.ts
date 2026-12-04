import type {MarketData} from '../core/market'
import {composeScore,scoreWav,scoreMoods,SAMPLE_RATE,type ScoreMood} from './market-score'
import {mountShareStudio} from './share-studio'
import './music.css'

const TAU=Math.PI*2
const scale=[-12,-10,-7,-5,-3,0,2,5,7,9,12]
export function mountMusic(root:HTMLElement,market:MarketData){
  const candles=[...new Map(market.hourly.filter(r=>[r.at,r.open,r.close,r.volume].every(Number.isFinite)&&r.open>0&&r.close>0&&r.volume>=0).map(r=>[r.at,r])).values()].sort((a,b)=>a.at-b.at).slice(-24)
  const max=Math.max(1,...candles.map(r=>r.volume))
  const rows=candles.map(r=>{const change=(r.close/r.open-1)*100;return {...r,change,strength:Math.sqrt(r.volume/max),pitch:220*2**(scale[Math.round(5+5*Math.max(-1,Math.min(1,change/3)))]/12)}})
  root.innerHTML=`<section class="listening-room"><div class="music-intro"><p class="music-eyebrow">SOLANA FREQUENCIES / VOL. 01</p><h1>Find your<br><em>frequency.</em></h1><p>A day of market movement.<br>A soundtrack to get lost in.</p><span class="music-source">${rows.length} observed hours · One SOL/USDC pool</span></div>
  <div class="music-stage"><div class="music-stage-top"><span class="music-live">THE LISTENING ROOM</span><button class="music-full" aria-label="Toggle immersive view">Expand ↗</button></div><canvas aria-label="Generative record artwork. Each sector represents an observed hour." role="img"></canvas><div class="music-stage-bottom"><span class="music-edition">ORBIT / 088</span><button class="music-capture">Make this your cover ↗</button></div></div>
  <div class="music-player"><button class="music-play">Enter listening room</button><div class="music-track"><strong>Solana, in Orbit</strong><span class="music-state" role="status">An endless score, shaped by the market.</span></div><label class="music-volume">Volume<input type="range" min="0" max="100" value="55" aria-label="Volume"></label><button class="music-mute" aria-label="Mute audio">Mute</button><button class="music-save">Download WAV ↓</button><label class="music-seek"><span>Journey through the hours</span><input type="range" min="0" step="0.01" value="0" aria-label="Music timeline"></label><output class="music-time"></output></div>
  <div class="music-below"><div class="music-moods"><p class="music-eyebrow">SET YOUR MOOD</p><div class="music-mood-list"></div></div><div class="music-palette"><p class="music-eyebrow">COLOR YOUR SOUND</p><div><button data-color="0" aria-pressed="true">Iris</button><button data-color="1" aria-pressed="false">Ember</button><button data-color="2" aria-pressed="false">Tide</button></div><p class="music-current"></p></div></div>
  <div class="music-explainer"><h2>Every hour.<br><em>A different note.</em></h2><p>Price movement chooses the melody. Volume gives it energy. Your mood sets the tempo. Pads, bells and rhythm weave the observations into a continuous loop.<br><a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">Data by CoinGecko API ↗</a></p></div><details class="music-method"><summary>Inside the composition</summary><p>This is a generative interpretation of ${rows.length} observed hourly candles from one SOL/USDC pool, not the whole Solana market. Returns from −3% to +3% select eleven notes around A3. Relative volume controls note energy. Each observed hour lasts four beats; missing hours are omitted. Mood changes the arrangement, not the observations. Download includes one complete stereo loop.</p></details></section>`
  const wrap=root.querySelector<HTMLElement>('.listening-room')!,q=<T extends HTMLElement=HTMLElement>(s:string)=>wrap.querySelector<T>(s)!
  const stage=q('.music-stage'),canvas=q<HTMLCanvasElement>('canvas'),play=q<HTMLButtonElement>('.music-play'),seek=q<HTMLInputElement>('.music-seek input'),volume=q<HTMLInputElement>('.music-volume input'),status=q('.music-state')
  let mood:ScoreMood='Orbit',score=composeScore(rows,mood),color=0,position=0,epoch=0,playing=false,wanted=true,disposed=false,frame=0,lastFrame=0,coverPosition=0,downloadUrl='',muted=false,lastHour=-1
  let context:AudioContext|undefined,gain:GainNode|undefined,voice:AudioBufferSourceNode|undefined,buffer:AudioBuffer|undefined
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const palettes=[['#d7baff','#b696eb','#69418e'],['#ffc595','#ef907d','#973e61'],['#b9f1de','#77c9cc','#366c92']]
  const seconds=(n:number)=>Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0')
  const hourLabel=(at:number)=>new Date(at<1e11?at*1000:at).toLocaleTimeString('en-GB',{timeZone:'UTC',hour:'2-digit',minute:'2-digit'})+' UTC'
  function artwork(c:CanvasRenderingContext2D,w:number,h:number,pos:number){
    const p=palettes[color],x=w/2,y=h*.50,r=Math.min(w*.34,h*.37),t=pos/Math.max(1,score.duration)*TAU
    c.fillStyle='#100e19';c.fillRect(0,0,w,h)
    const glow=c.createRadialGradient(x,y,r*.1,x,y,r*1.65);glow.addColorStop(0,p[2]+'58');glow.addColorStop(.6,p[2]+'24');glow.addColorStop(1,p[2]+'00');c.fillStyle=glow;c.fillRect(0,0,w,h)
    for(let i=0;i<70;i++){const a=i*2.39996,d=r*(.35+1.2*((i*17%71)/71));c.fillStyle=p[0]+(i%3?'30':'60');c.beginPath();c.arc(x+Math.cos(a)*d,y+Math.sin(a)*d,.6,0,TAU);c.fill()}
    for(let k=0;k<22;k++){const rad=r*(.30+k*.031);c.beginPath();c.ellipse(x,y,rad,rad,0,0,TAU);c.strokeStyle=p[1]+(k%4?'16':'3c');c.lineWidth=.7;c.stroke()}
    rows.forEach((b,i)=>{
      const active=Math.floor(pos/score.hour)===i
      for(let j=0;j<20;j++){
        const a=(i+(j+.5)/20)/rows.length*TAU-Math.PI/2,shape=Math.sin(j/19*Math.PI)**.6
        const outer=r*(.54+(.16+.32*b.strength)*shape),inner=r*.41
        c.strokeStyle=active?p[0]:p[1];c.globalAlpha=active?.95:.30+.35*shape;c.lineWidth=Math.max(.7,r/210)
        c.beginPath();c.moveTo(x+Math.cos(a)*inner,y+Math.sin(a)*inner);c.lineTo(x+Math.cos(a)*outer,y+Math.sin(a)*outer);c.stroke()
      }
      const angle=(i+.5)/rows.length*TAU-Math.PI/2,rr=r*(1.07+Math.min(Math.abs(b.change),6)*.013)
      c.globalAlpha=active?1:.4;c.fillStyle=p[0];c.beginPath();c.arc(x+Math.cos(angle)*rr,y+Math.sin(angle)*rr,active?3.5:1.6,0,TAU);c.fill()
    });c.globalAlpha=1
    c.strokeStyle=p[0]+'50';c.lineWidth=1;c.beginPath();c.arc(x,y,r*.32,0,TAU);c.stroke()
    c.save();c.translate(x,y);c.rotate(reduced.matches?0:t);c.strokeStyle=p[0];c.lineWidth=1.1
    for(let k=0;k<3;k++){c.beginPath();c.ellipse(0,0,r*.14,r*.26,k*Math.PI/3,0,TAU);c.stroke()}c.restore()
    c.fillStyle=p[0];c.beginPath();c.arc(x,y,3,0,TAU);c.fill()

  }
  function draw(){const w=stage.clientWidth,h=stage.clientHeight,d=Math.min(devicePixelRatio||1,2);if(!w||!h)return;if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)}const c=canvas.getContext('2d')!;c.setTransform(d,0,0,d,0,0);artwork(c,w,h,position)}
  function update(){
    play.textContent=playing?'Pause listening':context?.state==='suspended'?'Enter listening room':'Play the room';play.setAttribute('aria-pressed',String(playing))
    status.textContent=playing?'Playing continuously · '+scoreMoods[mood].bpm+' BPM':!rows.length?'Hourly observations are unavailable.':wanted?'One tap to start the sound.':'Paused. Stay a little longer.'
    seek.max=String(score.duration);seek.value=String(position);q('output').textContent=seconds(position)+' / '+seconds(score.duration)+' ↻'
    const i=Math.min(rows.length-1,Math.floor(position/score.hour)),row=rows[i]
    if(row&&i!==lastHour){lastHour=i;q('.music-current').textContent=hourLabel(row.at)+' · '+(row.change>=0?'+':'')+row.change.toFixed(2)+'% · '+Math.round(row.pitch)+' Hz'}
    draw()
  }
  function stop(){if(playing&&context)position=(context.currentTime-epoch)%score.duration;playing=false;if(voice){voice.onended=null;try{voice.stop()}catch{}voice.disconnect();voice=undefined}}
  function startVoice(){if(!context||context.state!=='running'||!gain||!wanted||disposed||!rows.length||voice)return
    if(!buffer){buffer=context.createBuffer(2,score.left.length,SAMPLE_RATE);buffer.getChannelData(0).set(score.left);buffer.getChannelData(1).set(score.right)}
    voice=context.createBufferSource();voice.buffer=buffer;voice.loop=true;voice.connect(gain);epoch=context.currentTime-position;voice.start(0,position%score.duration);playing=true;update()
  }
  function activate(){if(!rows.length)return;wanted=true
    try{if(!context){context=new AudioContext();gain=context.createGain();gain.gain.value=Number(volume.value)/100*.7;gain.connect(context.destination);context.onstatechange=()=>{if(context?.state==='running')startVoice();update()}}
      void context.resume().then(startVoice).catch(()=>{status.textContent='Audio is unavailable. Download the WAV to listen.'});startVoice();update()
    }catch{status.textContent='Audio is unavailable. Download the WAV to listen.'}
  }
  play.onclick=()=>{if(playing){wanted=false;stop();update()}else activate()}
  seek.oninput=()=>{const resume=playing;stop();position=Math.min(Number(seek.value),Math.max(0,score.duration-.001));if(resume)startVoice();update()}
  const setVolume=()=>{if(context&&gain)gain.gain.setTargetAtTime(muted?0:Number(volume.value)/100*.7,context.currentTime,.03)}
  volume.oninput=setVolume
  q<HTMLButtonElement>('.music-mute').onclick=()=>{muted=!muted;setVolume();q('.music-mute').textContent=muted?'Unmute':'Mute';q('.music-mute').setAttribute('aria-pressed',String(muted));q('.music-mute').setAttribute('aria-label',muted?'Unmute audio':'Mute audio')}
  const moodButtons:HTMLButtonElement[]=[]
  for(const name of Object.keys(scoreMoods) as ScoreMood[]){const b=document.createElement('button');b.innerHTML='<span>'+name+'</span><small>'+scoreMoods[name].bpm+' BPM</small><p>'+scoreMoods[name].description+'</p>';b.setAttribute('aria-pressed',String(name===mood));q('.music-mood-list').append(b);moodButtons.push(b)
    b.onclick=()=>{if(mood===name)return;stop();mood=name;score=composeScore(rows,mood);buffer=undefined;position=coverPosition=0;lastHour=-1;moodButtons.forEach(v=>v.setAttribute('aria-pressed',String(v===b)));q('.music-track strong').textContent='Solana, in '+name;q('.music-edition').textContent=name.toUpperCase()+' / '+String(scoreMoods[name].bpm).padStart(3,'0');startVoice();update();share.update()}
  }
  for(const b of wrap.querySelectorAll<HTMLButtonElement>('[data-color]'))b.onclick=()=>{color=Number(b.dataset.color);wrap.style.setProperty('--music-accent',palettes[color][0]);wrap.querySelectorAll('[data-color]').forEach(v=>v.setAttribute('aria-pressed',String(v===b)));draw();share.update()}
  q<HTMLButtonElement>('.music-save').onclick=()=>{if(downloadUrl)URL.revokeObjectURL(downloadUrl);downloadUrl=URL.createObjectURL(scoreWav(score));const a=document.createElement('a');a.href=downloadUrl;a.download='solana-'+mood.toLowerCase()+'.wav';a.click()}
  q<HTMLButtonElement>('.music-full').onclick=()=>{const task=document.fullscreenElement?document.exitFullscreen():stage.requestFullscreen?.();void task?.catch(()=>{status.textContent='Fullscreen is unavailable in this browser.'})}
  const share=mountShareStudio(wrap,{name:'Music',filename:'solana-record',enabled:()=>!!rows.length,get:()=>({title:'This is my frequency.',caption:'Solana, in '+mood+'.',context:'One SOL/USDC pool · '+rows.length+' observed hours · Generative music artwork.',date:market.asOf,accent:palettes[color][0],metrics:[{label:'Mood',value:mood},{label:'Tempo',value:scoreMoods[mood].bpm+' BPM'},{label:'Loop',value:seconds(score.duration)}],draw:(c,w,h)=>artwork(c,w,h,coverPosition)})})
  q<HTMLButtonElement>('.music-capture').onclick=()=>{coverPosition=position;share.update();if(document.fullscreenElement)void document.exitFullscreen().then(()=>share.open());else share.open()}
  if(!rows.length)for(const b of wrap.querySelectorAll<HTMLButtonElement|HTMLInputElement>('.music-player button,.music-player input,.music-mood-list button'))b.disabled=true
  const resize=new ResizeObserver(draw);resize.observe(stage)
  const tick=(now:number)=>{if(disposed)return;if(now-lastFrame>40){lastFrame=now;if(playing&&context)position=(context.currentTime-epoch)%score.duration;if(!document.hidden)update()}frame=requestAnimationFrame(tick)}
  update();activate();frame=requestAnimationFrame(tick)
  return()=>{disposed=true;wanted=false;stop();cancelAnimationFrame(frame);resize.disconnect();share.dispose();if(context){context.onstatechange=null;void context.close()}if(downloadUrl)URL.revokeObjectURL(downloadUrl);wrap.remove()}
}
