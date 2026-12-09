import type {Tree} from './market'
import {DAY} from './market'

export type ReserveBand='deep'|'thin'|'low'|'unknown'
export const measured=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)&&n>=0
export const reserveBand=(n:unknown):ReserveBand=>!measured(n)?'unknown':n<1000?'low':n<25000?'thin':'deep'
/** Fixed logarithmic scale, capped at $10m. Never rescaled when filtering. */
export const treeHeight=(n:number|null)=>measured(n)?1.1+Math.log10(1+Math.min(n,10_000_000)/100)*.95:1.8
export function forestCohort(trees:Tree[],asOf:number){
  const unique=new Map<string,Tree>()
  for(const t of [...trees].sort((a,b)=>a.created-b.created||a.mint.localeCompare(b.mint))){
    if(t.mint&&Number.isFinite(t.created)&&t.created<=asOf&&t.created>=asOf-30*DAY&&!unique.has(t.mint))unique.set(t.mint,t)
  }
  return [...unique.values()]
}
export interface ForestPlot {tree:Tree;x:number;z:number;height:number;band:ReserveBand}
export interface ForestIsland {venue:string;x:number;z:number;radius:number;count:number}
export function forestLayout(trees:Tree[]){
  const venues=[...new Set(trees.map(t=>t.venue))].sort()
  const groups=venues.map(venue=>{
    const rows=trees.filter(t=>t.venue===venue).sort((a,b)=>a.created-b.created||a.mint.localeCompare(b.mint))
    const cols=Math.ceil(Math.sqrt(rows.length)),depth=Math.ceil(rows.length/cols)
    return {venue,rows,cols,depth,radius:Math.max(5,(Math.hypot((cols-1)*1.4,(depth-1)*1.4)+1.6)/.89+1)}
  })
  const islands:ForestIsland[]=[],plots:ForestPlot[]=[]
  groups.sort((a,b)=>b.radius-a.radius||a.venue.localeCompare(b.venue)).forEach(g=>{
    let x=0,z=0
    search:for(let radius=0;radius<10000;radius+=1.5)for(let angle=0;angle<32;angle++){
      const px=Math.cos(angle*Math.PI/16)*radius,pz=Math.sin(angle*Math.PI/16)*radius
      if(islands.every(i=>Math.hypot(px-i.x,pz-i.z)>i.radius+g.radius+5)){x=px;z=pz;break search}
    }
    islands.push({venue:g.venue,x,z,radius:g.radius,count:g.rows.length})
    g.rows.forEach((tree,j)=>plots.push({tree,x:x+(j%g.cols-(g.cols-1)/2)*2.8,z:z+(Math.floor(j/g.cols)-(g.depth-1)/2)*2.8,height:treeHeight(tree.liquidity),band:reserveBand(tree.liquidity)}))
  })
  if(islands.length){
    const cx=(Math.min(...islands.map(i=>i.x-i.radius))+Math.max(...islands.map(i=>i.x+i.radius)))/2
    const cz=(Math.min(...islands.map(i=>i.z-i.radius))+Math.max(...islands.map(i=>i.z+i.radius)))/2
    islands.forEach(i=>{i.x-=cx;i.z-=cz});plots.forEach(p=>{p.x-=cx;p.z-=cz})
  }
  const extent=Math.max(10,...islands.map(i=>Math.hypot(i.x,i.z)+i.radius))
  return {islands,plots,extent}
}
export function sortForest(trees:Tree[],sort:string){
  return [...trees].sort((a,b)=>{
    if(sort==='newest')return b.created-a.created||a.mint.localeCompare(b.mint)
    if(!measured(a.liquidity))return measured(b.liquidity)?1:a.mint.localeCompare(b.mint)
    if(!measured(b.liquidity))return -1
    return (a.liquidity-b.liquidity)*(sort==='lowest'?1:-1)||a.mint.localeCompare(b.mint)
  })
}
const csvText=(s:string)=>'"'+(/^[\s]*[=+@-]/.test(s)?"'"+s:s).replaceAll('"','""')+'"'
export function forestCSV(trees:Tree[],asOf:number){
  return 'snapshot_utc,mint,symbol,launchpad,token_reserve_usd,pool_indexed_utc,pool_age_days,reserve_band,day_7_usd,day_14_usd,day_21_usd,day_28_usd\r\n'+trees.map(t=>[
    csvText(new Date(asOf*1000).toISOString()),csvText(t.mint),csvText(t.symbol),csvText(t.venue),measured(t.liquidity)?t.liquidity:'',csvText(new Date(t.created*1000).toISOString()),((asOf-t.created)/DAY).toFixed(3),reserveBand(t.liquidity),...Array.from({length:4},(_,i)=>measured(t.weeks[i])?t.weeks[i]:'')
  ].join(',')).join('\r\n')
}
