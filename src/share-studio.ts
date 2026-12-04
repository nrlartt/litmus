import './share-studio.css'

type Snapshot = {
  title:string; caption:string; context:string; date:number; accent:string;
  metrics:{label:string;value:string}[];
  draw:(ctx:CanvasRenderingContext2D,w:number,h:number)=>void;
}
type Options={name:string;filename:string;get:()=>Snapshot;enabled?:()=>boolean}
const sizes={'Square':[1080,1080],'Portrait':[1080,1350],'Story':[1080,1920]} as const

function lines(ctx:CanvasRenderingContext2D,text:string,x:number,y:number,width:number,height:number,max=3){
  const words=text.split(/\s+/);let line='',row=0
  for(const word of words){
    const next=line?line+' '+word:word
    if(ctx.measureText(next).width>width&&line){ctx.fillText(line,x,y+row*height);line=word;if(++row>=max)return}
    else line=next
  }
  if(line)ctx.fillText(line,x,y+row*height)
}

export function mountShareStudio(parent:HTMLElement,options:Options){
  const section=document.createElement('section');section.className='share-studio'
  section.innerHTML=`<div class="share-art"><canvas role="img" aria-label="Your shareable image preview"></canvas><span class="share-preview-label">YOUR TAKEAWAY</span></div>
  <div class="share-copy"><span class="share-eyebrow">MADE TO LEAVE THE TAB</span><h2>Keep the moment.<br><em>Share the feeling.</em></h2><p>A little piece of Solana, made yours. Export a ready-to-post image with the observation date and source included.</p>
  <fieldset class="share-formats"><legend>Choose your canvas</legend><div></div></fieldset>
  <label class="share-caption">Make it yours <span>Optional headline</span><input maxlength="52" placeholder="Give your image a title" autocomplete="off"></label>
  <div class="share-buttons"><button class="share-download">Download image</button><button class="share-native">Share image</button></div>
  <div class="share-links"><button class="share-link">Copy page link</button><a class="share-x" target="_blank" rel="noreferrer">Post on X</a></div>
  <p class="share-feedback" role="status" aria-live="polite"></p></div>`
  parent.append(section)
  const preview=section.querySelector('canvas')!,input=section.querySelector('input')!,feedback=section.querySelector<HTMLElement>('.share-feedback')!
  const download=section.querySelector<HTMLButtonElement>('.share-download')!,share=section.querySelector<HTMLButtonElement>('.share-native')!
  let format:keyof typeof sizes='Square',disposed=false,busy=false,frame=0
  const logo=new Image();logo.src='/brand/coingecko.svg'
  const buttons:HTMLButtonElement[]=[]
  for(const [key,ratio] of [['Square','1:1'],['Portrait','4:5'],['Story','9:16']] as const){
    const b=document.createElement('button');b.type='button';b.innerHTML='<span class="format-shape format-'+key.toLowerCase()+'"></span>'+key+'<small>'+ratio+'</small>'
    b.onclick=()=>{format=key;update()};section.querySelector('.share-formats div')!.append(b);buttons.push(b)
  }
  function render(canvas:HTMLCanvasElement){
    const data=options.get();const [w,h]=sizes[format];canvas.width=w;canvas.height=h
    const c=canvas.getContext('2d')!,pad=64,story=h>1400
    c.fillStyle='#101519';c.fillRect(0,0,w,h)
    const glow=c.createRadialGradient(w*.9,0,0,w*.8,h*.3,w);glow.addColorStop(0,data.accent+'20');glow.addColorStop(1,'#10151900');c.fillStyle=glow;c.fillRect(0,0,w,h)
    c.fillStyle=data.accent;c.font='18px "IBM Plex Mono",monospace';c.fillText('WALLET PORTRAIT / '+options.name.toUpperCase(),pad,68)
    c.textAlign='right';c.fillStyle='#b4bcc3';c.font='17px "IBM Plex Mono",monospace';c.fillText(new Date(data.date*1000).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).toUpperCase(),w-pad,68);c.textAlign='left'
    c.fillStyle='#f5f1e8';c.font=(story?'92':'79')+'px "Instrument Serif",Georgia'
    lines(c,input.value.trim()||data.title,pad,story?205:176,w-pad*2,story?93:82,2)
    const artY=story?370:300,artH=h-artY-265
    c.save();c.beginPath();c.roundRect(26,artY,w-52,artH,16);c.clip();c.translate(26,artY);data.draw(c,w-52,artH);c.restore()
    const metricY=artY+artH+51,cell=(w-pad*2)/Math.max(data.metrics.length,1)
    data.metrics.slice(0,3).forEach((m,i)=>{
      c.fillStyle='#a7b4bd';c.font='16px "IBM Plex Mono",monospace';c.fillText(m.label.toUpperCase(),pad+i*cell,metricY)
      c.fillStyle=data.accent;c.font='48px "Instrument Serif",Georgia';c.fillText(m.value,pad+i*cell,metricY+53,cell-20)
    })
    c.fillStyle='#aab4bc';c.font='17px "IBM Plex Mono",monospace';lines(c,data.context,pad,h-92,w-pad*2,23,2)
    c.strokeStyle='#ffffff20';c.beginPath();c.moveTo(pad,h-55);c.lineTo(w-pad,h-55);c.stroke()
    if(logo.complete&&logo.naturalWidth)c.drawImage(logo,pad,h-38,21,21)
    c.fillStyle='#c7d0d5';c.font='16px "IBM Plex Mono",monospace';c.fillText('Data by CoinGecko API',pad+31,h-21)
    c.textAlign='right';c.fillStyle='#89969f';c.fillText('walletportrait / solana',w-pad,h-21)
  }
  function update(){
    if(disposed)return
    buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.textContent?.startsWith(format))))
    const enabled=options.enabled?.()??true;download.disabled=share.disabled=!enabled||busy
    section.style.setProperty('--share-accent',options.get().accent)
    render(preview)
    const data=options.get(),x=section.querySelector<HTMLAnchorElement>('.share-x')!
    x.href='https://twitter.com/intent/tweet?text='+encodeURIComponent((input.value.trim()||data.title)+' · '+data.caption+' @coingecko_api')+'&url='+encodeURIComponent(location.href)
  }
  async function file(){
    await document.fonts.ready;await logo.decode().catch(()=>{});const c=document.createElement('canvas');render(c)
    const blob=await new Promise<Blob>((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('Image export failed')),'image/png'))
    return new File([blob],options.filename+'-'+format.toLowerCase()+'.png',{type:'image/png'})
  }
  async function save(native:boolean){
    if(busy||disposed)return
    busy=true;update();feedback.textContent='Preparing your image…'
    try{
      const image=await file();if(disposed)return
      if(native&&navigator.canShare?.({files:[image]})){await navigator.share({files:[image],title:options.get().title});feedback.textContent='Shared.'}
      else{
        const url=URL.createObjectURL(image),a=document.createElement('a');a.href=url;a.download=image.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
        feedback.textContent=native?'Image downloaded. Attach it to your post.':'Your image is ready. Take it anywhere.'
      }
    }catch(e){feedback.textContent=(e as Error).name==='AbortError'?'Sharing cancelled.':'Could not create the image. Please try again.'}
    finally{busy=false;update()}
  }
  download.onclick=()=>void save(false);share.onclick=()=>void save(true)
  input.oninput=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(update)}
  section.querySelector<HTMLButtonElement>('.share-link')!.onclick=async()=>{
    try{await navigator.clipboard.writeText(location.href);feedback.textContent='Link copied.'}catch{feedback.textContent='Copy the page address from your browser to share this view.'}
  }
  logo.onload=update;void document.fonts.ready.then(update);update()
  return {update,open:()=>section.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'center'}),dispose:()=>{disposed=true;cancelAnimationFrame(frame);section.remove()}}
}
