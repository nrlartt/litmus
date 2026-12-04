import './art-direction.css'
export function mountArtDirection(parent:HTMLElement,options:{palettes:string[];change:(index:number)=>void;capture:()=>void}){
  const bar=document.createElement('div');bar.className='art-direction';bar.innerHTML='<div class="art-palettes" role="group" aria-label="Artwork lighting"></div><div class="art-actions"><button class="art-expand">Expand ↗</button><button class="art-capture">Create a postcard ↗</button></div><span class="art-feedback" role="status"></span>'
  parent.append(bar)
  options.palettes.forEach((name,i)=>{const b=document.createElement('button');b.textContent=name;b.setAttribute('aria-pressed',String(i===0));bar.querySelector('.art-palettes')!.append(b);b.onclick=()=>{options.change(i);bar.querySelectorAll('.art-palettes button').forEach(v=>v.setAttribute('aria-pressed',String(v===b)))}})
  const full=bar.querySelector<HTMLButtonElement>('.art-expand')!
  full.onclick=()=>{const task=document.fullscreenElement?document.exitFullscreen():parent.requestFullscreen?.();void task?.catch(()=>{bar.querySelector('.art-feedback')!.textContent='Fullscreen is unavailable in this browser.'})}
  bar.querySelector<HTMLButtonElement>('.art-capture')!.onclick=()=>{if(document.fullscreenElement)void document.exitFullscreen().then(options.capture);else options.capture()}
  const fullscreen=()=>{full.textContent=document.fullscreenElement===parent?'Exit view ↙':'Expand ↗'}
  document.addEventListener('fullscreenchange',fullscreen)
  return()=>{document.removeEventListener('fullscreenchange',fullscreen);bar.remove()}
}
