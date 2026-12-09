import type {MarketReplay} from '../core/market-replay'
export function drawReplay(c:CanvasRenderingContext2D,w:number,h:number,data:MarketReplay,selected:number){
  c.fillStyle='#11181d';c.fillRect(0,0,w,h)
  const left=w<500?53:75,right=24,top=48,bottom=h-39,priceBottom=h*.62,volumeTop=h*.73,pw=w-left-right,step=pw/24
  const prices=data.rows.flatMap(r=>[r.open,r.close]),low=Math.min(...prices),high=Math.max(...prices),pad=Math.max((high-low)*.12,high*.001,.001),min=low-pad,max=high+pad
  const x=(i:number)=>left+(i+.5)*step,y=(price:number)=>priceBottom-(price-min)/(max-min)*(priceBottom-top)
  c.font=(w<500?'9':'11')+'px "IBM Plex Mono",monospace';c.textBaseline='middle'
  c.fillStyle='#92a9b4';c.fillText('HOURLY CLOSE · USD',left,22)
  if(!data.rows.length){c.fillStyle='#b8c6ce';c.textAlign='center';c.fillText('No completed hourly observations',w/2,h/2);c.textAlign='left';c.textBaseline='alphabetic';return}
  c.fillStyle='#b4e0d20c';c.fillRect(left+selected*step,top-10,step,bottom-top+10)
  for(let i=0;i<4;i++){const p=min+(max-min)*i/3,yy=y(p);c.strokeStyle='#ffffff0d';c.beginPath();c.moveTo(left,yy);c.lineTo(w-right,yy);c.stroke();c.fillStyle='#8396a0';c.textAlign='right';c.fillText(p.toFixed(p<10?3:2),left-10,yy)}c.textAlign='left'
  c.fillStyle='#81949f';c.fillText('HOURLY VOLUME · USD',left,volumeTop-15)
  const maxV=Math.max(1,...data.rows.map(r=>r.volume))
  c.textAlign='right';c.fillText(new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:1}).format(maxV)+' max',w-right,volumeTop-15);c.textAlign='left'
  data.slots.forEach((row,i)=>{
    if(!row){c.strokeStyle='#77808840';c.setLineDash([2,4]);c.beginPath();c.moveTo(x(i),top);c.lineTo(x(i),bottom);c.stroke();c.setLineDash([]);return}
    const color=row.change>=0?'#a8dbbf':'#e7a293',prev=data.slots[i-1]
    if(prev){c.strokeStyle='#bdddd7';c.lineWidth=w>800?2.5:1.8;c.beginPath();c.moveTo(x(i-1),y(prev.close));c.lineTo(x(i),y(row.close));c.stroke()}
    c.fillStyle=i===selected?'#f3e7bf':color;c.beginPath();c.arc(x(i),y(row.close),i===selected?4:2,0,Math.PI*2);c.fill()
    c.fillStyle=i===selected?'#e2c98c':color+'7a';const bar=(bottom-volumeTop)*row.volume/maxV;c.fillRect(x(i)-step*.3,bottom-bar,Math.max(1,step*.6),Math.max(row.volume?1:0,bar))
  })
  const sx=x(selected);c.strokeStyle='#e8d49e80';c.setLineDash([3,4]);c.lineWidth=1;c.beginPath();c.moveTo(sx,top-8);c.lineTo(sx,bottom);c.stroke();c.setLineDash([])
  c.fillStyle='#91a4ae';c.textAlign='center';for(const i of [0,6,12,18,23])c.fillText(new Date((data.start+i*3600)*1000).toISOString().slice(11,16),x(i),h-17)
  c.textAlign='left';c.textBaseline='alphabetic'
}
