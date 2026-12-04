import {exitCalendar} from '../core/film-data'
import {insights,usd} from '../core/insights'
import type {WalletProfile,Language} from '../core/types'

type Insights=ReturnType<typeof insights>
const sans='"Segoe UI",Arial,sans-serif',mono='"IBM Plex Mono",monospace'
const clamp=(v:number)=>Math.max(0,Math.min(1,v))
const ease=(v:number)=>{const x=clamp(v);return x*x*x*(x*(x*6-15)+10)}
const num=(n:number|null)=>n===null?'Unavailable':new Intl.NumberFormat('en-US',{maximumFractionDigits:1}).format(n)
const date=(s:number)=>new Date(s*1000).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})
function text(ctx:CanvasRenderingContext2D,value:string,x:number,y:number,size:number,width:number,color='#f4f1e8',weight=400){
  ctx.fillStyle=color;ctx.font=`${weight} ${size}px ${sans}`;const measured=ctx.measureText(value).width
  if(measured>width)ctx.font=`${weight} ${size*width/measured}px ${sans}`
  ctx.fillText(value,x,y)
}
function lines(ctx:CanvasRenderingContext2D,value:string,x:number,y:number,size:number,width:number,color:string,max=3){
  ctx.font=`400 ${size}px ${sans}`;ctx.fillStyle=color;let line='',row=0
  for(const word of value.split(' ')){const next=line?line+' '+word:word;if(ctx.measureText(next).width>width&&line){ctx.fillText(line,x,y+row*size*1.45);line=word;if(++row>=max)return}else line=next}
  if(line)ctx.fillText(line,x,y+row*size*1.45)
}
function footer(ctx:CanvasRenderingContext2D,w:number,h:number,logo:HTMLImageElement,p?:WalletProfile,dark=false){
  const s=Math.min(w/1280,h/720),pad=Math.max(24,w*.055),size=Math.max(11,15*s)
  ctx.save();ctx.shadowBlur=0;ctx.textAlign='left';ctx.textBaseline='alphabetic';ctx.fillStyle=dark?'#27353b':'#ebeee8';ctx.font=`${size}px ${mono}`
  const sourceShade=ctx.createLinearGradient(0,h*.89,0,h)
  sourceShade.addColorStop(0,dark?'#f4f1e900':'#07151a00');sourceShade.addColorStop(1,dark?'#f4f1e9ee':'#07151acc')
  ctx.fillStyle=sourceShade;ctx.fillRect(0,h*.89,w,h*.11);ctx.fillStyle=dark?'#27353b':'#ebeee8'
  const y=h-Math.max(22,h*.04)
  if(logo.complete&&logo.naturalWidth)ctx.drawImage(logo,pad,y-size,size+2,size+2)
  ctx.fillText('Data by CoinGecko API',pad+size+10,y)
  if(p){ctx.textAlign='right';ctx.fillStyle=dark?'#5e686d':'#c2cec9';ctx.fillText((p.sample?'SAMPLE / ':'')+date(p.asOf),w-pad,y)}ctx.restore()
}

/** A quiet opening with actual priced holdings, then one continuous typographic reveal. */
export function renderAct0Opening(ctx:CanvasRenderingContext2D,w:number,h:number,t:number,p:WalletProfile,i:Insights,_lang:Language,hide:boolean,logo:HTMLImageElement){
  const portrait=w/h<.9,pad=w*.075,size=Math.min(w/(portrait?9:15),h*.09),reveal=ease((t-.20)/.40)
  ctx.save();ctx.fillStyle='#f5f3ed';ctx.fillRect(0,0,w,h)
  ctx.fillStyle='#3e5657';ctx.font=`${Math.max(11,size*.19)}px ${mono}`;ctx.fillText('WALLET PORTRAIT  /  SOLANA',pad,h*.11)
  const titleA=1-ease((t-.17)/.12),titleB=ease((t-.24)/.20)
  ctx.save();ctx.globalAlpha=titleA;text(ctx,'Wallet overview.',pad,h*.29,size,w-pad*2,'#1b272a');ctx.restore()
  ctx.save();ctx.globalAlpha=titleB;text(ctx,'There is a story',pad,h*.28,size,w-pad*2,'#1b272a');text(ctx,'inside these numbers.',pad,h*.28+size*1.16,size,w-pad*2,'#1b272a');ctx.restore()
  const rows=i.holdings.filter(h=>h.value!==null&&h.value>0).sort((a,b)=>b.value!-a.value!).slice(0,6),total=rows.reduce((sum,h)=>sum+h.value!,0)
  const chartX=portrait?pad:w*.56,chartY=portrait?h*.52:h*.48,chartW=portrait?w-pad*2:w*.36,chartH=h*(portrait?.24:.30),gap=chartW*.035,bw=(chartW-gap*Math.max(0,rows.length-1))/Math.max(1,rows.length),max=Math.max(1,...rows.map(h=>h.value!))
  rows.forEach((row,index)=>{const ht=chartH*(row.value!/max)*(.25+.75*reveal),x=chartX+index*(bw+gap);ctx.fillStyle=row.blue?'#72978c':'#be8867';ctx.fillRect(x,chartY+chartH-ht,bw,ht);text(ctx,row.symbol,x,chartY+chartH+size*.36,size*.17,bw,'#3e4b4c');})
  if(!rows.length)text(ctx,'Priced holdings unavailable',chartX,chartY+chartH*.5,size*.32,chartW,'#536361')
  const infoY=portrait?h*.86:h*.56,infoW=portrait?w-pad*2:w*.40
  text(ctx,hide?'A public address. A personal story.':p.address.slice(0,6)+'…'+p.address.slice(-5),pad,infoY,size*.25,infoW,'#536361')
  text(ctx,total?usd(total)+' in the largest priced positions.':'Missing data stays missing.',pad,infoY+size*.56,size*.23,infoW,'#536361')
  footer(ctx,w,h,logo,p,true);ctx.restore()
}
export function drawAct0ExtrudedOverlay(ctx:CanvasRenderingContext2D,w:number,h:number,_s:number){
  ctx.save();text(ctx,'YOUR WALLET, IN ANOTHER DIMENSION.',w*.075,h*.18,Math.min(w*.018,h*.027),w*.85,'#5e2919',500);ctx.restore()
}

/** Calendar cells use actual UTC exit dates. Empty dates mean no matched exits, not no wallet activity. */
export function renderAct6WarpingCalendar(ctx:CanvasRenderingContext2D,w:number,h:number,t:number,p:WalletProfile,_i:Insights,_lang:Language,logo:HTMLImageElement){
  const portrait=w/h<.9,pad=w*.07,size=Math.min(w/(portrait?8:22),h*.07)
  const {latest,last,cells}=exitCalendar(p)
  const cols=7,rows=5,gap=Math.max(3,w*.004),gridX=pad,gridY=h*(portrait?.32:.31),gridW=w-pad*2,gridH=h*(portrait?.52:.54),cw=gridW/cols,rh=gridH/rows,max=Math.max(1,...cells.map(c=>Math.abs(c.pnl))),reveal=ease((t-.12)/.52)
  ctx.save();ctx.fillStyle='#f1efe7';ctx.fillRect(0,0,w,h)
  text(ctx,'Your rhythm, day by day.',pad,h*.16,size,w-pad*2,'#192f31')
  lines(ctx,(latest?'35 days ending '+date(last)+'. Bar height = absolute pre-fee result.':'No matched exits in the available history.'),pad,h*.23,size*.34,w-pad*2,'#63716c',2)
  cells.forEach((c,idx)=>{const x=gridX+(idx%7)*cw,y=gridY+Math.floor(idx/7)*rh,bar=Math.abs(c.pnl)/max*(rh*.60)*reveal;ctx.fillStyle='#fbfaf7';ctx.fillRect(x+gap,y+gap,cw-gap*2,rh-gap*2);ctx.fillStyle=c.pnl>=0?'#b6d5c2':'#ddb6a3';ctx.fillRect(x+gap,y+rh-gap-bar,cw-gap*2,bar)
    const label=new Date(c.at*1000).toLocaleDateString('en-US',{day:'2-digit',month:'short',timeZone:'UTC'});text(ctx,label,x+gap*2,y+rh*.22,Math.min(size*.24,cw*.18),cw-gap*4,'#64746a')
    if(c.rows.length){text(ctx,c.rows.length+' '+(c.rows.length===1?'exit':'exits'),x+gap*2,y+rh*.62,Math.min(size*.33,cw*.20),cw-gap*4,'#213e34',500);text(ctx,usd(c.pnl),x+gap*2,y+rh*.84,Math.min(size*.24,cw*.15),cw-gap*4,'#456052')}
  })
  footer(ctx,w,h,logo,p,true);ctx.restore()
}

export function drawAct8SelectAllOverlay(_ctx:CanvasRenderingContext2D,_w:number,_h:number,_t:number,_s:number){}
export function drawAct9NoUndoOverlay(_ctx:CanvasRenderingContext2D,_w:number,_h:number,_t:number,_lang:Language,_s:number){}
export function drawAct10SplitEdge(ctx:CanvasRenderingContext2D,x:number,h:number,s:number){ctx.save();ctx.strokeStyle='#efeee0bb';ctx.lineWidth=Math.max(1,s*2);ctx.beginPath();ctx.moveTo(x,h*.29);ctx.lineTo(x,h*.90);ctx.stroke();ctx.restore()}

export function renderAct11ClosingSlide(ctx:CanvasRenderingContext2D,w:number,h:number,_t:number,p:WalletProfile,i:Insights,_lang:Language,hide:boolean,logo:HTMLImageElement){
  const pad=w*.08,portrait=w/h<.9,size=Math.min(w/(portrait?5.4:9),h*.15)
  ctx.save();ctx.fillStyle='#f4f1e9';ctx.fillRect(0,0,w,h);ctx.fillStyle='#697b72';ctx.font=`${Math.max(12,size*.16)}px ${mono}`;ctx.fillText('YOUR WALLET PORTRAIT',pad,h*.14)
  text(ctx,i.type+'.',pad,h*.40,size,w-pad*2,'#1b3535');lines(ctx,i.identity.en,pad,h*.49,size*.24,w-pad*2,'#597169',3)
  const stats=[['PRICED POSITIONS',String(i.holdings.filter(h=>h.value!==null).length)],['MEDIAN HOLD',i.behavior.value===null?'Unknown':num(Number(i.behavior.value))+' days'],['BLUE-CHIP MIX',i.mix===null?'Unknown':num(i.mix)+'%']]
  stats.forEach(([label,value],idx)=>{const x=portrait?pad:pad+idx*w*.29,y=portrait?h*.65+idx*h*.075:h*.72;ctx.font=`${Math.max(10,size*.13)}px ${mono}`;ctx.fillStyle='#6b7b71';ctx.fillText(label,x,y);text(ctx,value,x,y+size*.42,size*.30,portrait?w*.82:w*.26,'#223d35')})
  if(!hide)text(ctx,p.address.slice(0,6)+'…'+p.address.slice(-5),pad,h*.90,size*.18,w*.5,'#6b7b71')
  footer(ctx,w,h,logo,p,true);ctx.restore()
}

export function drawSceneEditorialText(ctx:CanvasRenderingContext2D,w:number,h:number,scene:number,t:number,p:WalletProfile,i:Insights,_lang:Language,logo:HTMLImageElement){
  const portrait=w/h<.9,pad=w*.065,alpha=ease((t-.055)/.12)*(1-ease((t-.84)/.12)),knownExits=p.trades.filter(r=>r.laterHigh!==null&&r.exitPrice>0)
  const cards:Record<number,{tag:string;title:string[];detail:string;metric?:string;label?:string}>={
    1:{tag:'01 / FIRST LIGHT',title:['Every story has','a first signature.'],detail:i.age.en,metric:p.txCount===null?'Unknown':num(p.txCount)+(p.txCapped?'+':''),label:'OBSERVED SIGNATURES'},
    2:{tag:'02 / THE TRADE RECORD',title:['The moves','you made.'],detail:p.trades.length+' matched exits. Each foreground bar compares its entry and exit price.',metric:String(p.trades.length),label:'MATCHED EXITS'},
    3:{tag:'03 / WHAT REMAINS',title:['Some positions','carry weight.'],detail:i.grave.en,metric:i.loss===null?'Unknown':usd(i.loss),label:'OBSERVED DISTRESSED-TOKEN LOSS'},
    4:{tag:'04 / THE HIGH POINT',title:i.best?['One trade.','An outsized move.']:['Every wallet','has its own pace.'],detail:i.moment.en,metric:i.bestMultiple===null?'Unavailable':num(i.bestMultiple)+'×',label:i.best?.symbol||'BEST MATCHED TRADE'},
    5:{tag:'05 / PROOF OF PRESENCE',title:['One address.','A trail of signatures.'],detail:p.txCount===null?'Signature history is unavailable.':num(p.txCount)+(p.txCapped?'+':'')+' observed signatures. One illuminated block per returned signature, up to 2,500.',metric:p.txCount===null?'Unknown':num(p.txCount)+(p.txCapped?'+':''),label:'OBSERVED SIGNATURES'},
    7:{tag:'07 / YOUR TEMPO',title:['Every holding','has a rhythm.'],detail:i.behavior.en+' The line traces observed holding durations.',metric:i.behavior.value===null?'Unknown':num(Number(i.behavior.value)),label:'MEDIAN HOLD / DAYS'},
    8:{tag:'08 / GRAVITY',title:['Where your','value gathers.'],detail:i.portfolio.en,metric:i.mix===null?'Unknown':num(100-i.mix)+'%',label:'LONG-TAIL SHARE / PRICED VALUE'},
    9:{tag:'09 / AFTER THE EXIT',title:['The market','kept moving.'],detail:i.timing.en+' Each path compares exit price with a later observed high; up to 12 exits shown.',metric:String(knownExits.length),label:'EXITS WITH LATER-PRICE COVERAGE'},
    10:{tag:'10 / ANOTHER PATH',title:['Same capital.','A different path.'],detail:i.paths.en,metric:i.paths.value===null?'Unavailable':usd(Number(i.paths.value)),label:'PORTFOLIO MINUS HOLDING SOL'},
    11:{tag:'11 / YOUR SIGNATURE',title:['This is','your portrait.'],detail:i.identity.en,metric:i.type,label:'DERIVED FROM OBSERVED WALLET BEHAVIOR'},
  }
  const card=cards[scene];if(!card)return
  ctx.save();ctx.textBaseline='alphabetic';ctx.textAlign='left'
  // Stable, generous text-safe area. A restrained scrim keeps the artwork readable.
  const dark=scene===4,ink=dark?'#19302d':'#f5f1e7',dim=dark?'#52675f':'#b7c8c1'
  if(dark){const scrim=ctx.createLinearGradient(0,0,w*.60,0);scrim.addColorStop(0,'#f3eedde8');scrim.addColorStop(1,'#f3eedd00');ctx.fillStyle=scrim;ctx.fillRect(0,0,w,h)}
  if(!dark){const shade=ctx.createLinearGradient(0,0,portrait?0:w*.7,portrait?h*.44:0);shade.addColorStop(0,'#07151ad9');shade.addColorStop(1,'#07151a00');ctx.fillStyle=shade;ctx.fillRect(0,0,w,portrait?h*.48:h)}
  ctx.globalAlpha=alpha
  const size=Math.min(w/(portrait?7.7:20),h*.086),safeW=portrait?w-pad*2:w*.47,y=portrait?h*.15:h*.23
  ctx.font=`${Math.max(10,size*.20)}px ${mono}`;ctx.fillStyle=dim;ctx.fillText(card.tag,pad,y-size*1.18)
  card.title.forEach((line,idx)=>text(ctx,line,pad,y+idx*size*1.12+(1-ease((t-.055-idx*.02)/.15))*size*.25,size,safeW,ink,400))
  lines(ctx,card.detail,pad,y+size*2.1,size*.29,safeW*.96,dim,3)
  const metricY=portrait?h*.82:h*.79
  if(card.metric)text(ctx,card.metric,pad,metricY,size*(scene===11?.85:1.05),portrait?w-pad*2:w*.55,ink,400)
  ctx.font=`${Math.max(9,size*.18)}px ${mono}`;ctx.fillStyle=dim;ctx.fillText(card.label??'',pad,metricY+size*.40,safeW)
  ctx.restore();footer(ctx,w,h,logo,p,dark)
}
