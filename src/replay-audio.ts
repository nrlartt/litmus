import type {MarketReplay} from '../core/market-replay'
export const REPLAY_RATE=24000
export const replayLayers=['price','volume','magnitude'] as const
export type ReplayLayer=typeof replayLayers[number]
export function composeReplay(replay:MarketReplay,secondsPerHour=2){
  const duration=replay.slots.length*secondsPerHour,size=Math.round(duration*REPLAY_RATE)
  const layers={price:new Float32Array(size),volume:new Float32Array(size),magnitude:new Float32Array(size)}
  const largest=Math.max(.001,...replay.rows.map(r=>Math.abs(r.change)))
  replay.slots.forEach((row,i)=>{
    if(!row)return
    const start=Math.round(i*secondsPerHour*REPLAY_RATE),length=Math.round(secondsPerHour*.76*REPLAY_RATE)
    const endPitch=220*2**(Math.max(-5,Math.min(5,row.change))/5)
    let phase=0
    for(let n=0;n<length;n++){
      const u=n/length,t=n/REPLAY_RATE,env=Math.min(1,t/.025)*Math.min(1,(length-n)/REPLAY_RATE/.12)
      phase+=2*Math.PI*(220+(endPitch-220)*u)/REPLAY_RATE
      layers.price[start+n]=.18*env*(Math.sin(phase)+.12*Math.sin(phase*2))
      layers.volume[start+n]=.32*Math.sqrt(row.relativeVolume)*Math.sin(2*Math.PI*82.4*t)*Math.min(1,t/.015)*Math.exp(-t*5)*env
    }
    const ticks=Math.abs(row.change)<.00001?0:Math.max(1,Math.ceil(Math.abs(row.change)/largest*8))
    for(let k=0;k<ticks;k++){
      const offset=start+Math.round((k+.2)/8*secondsPerHour*REPLAY_RATE)
      for(let n=0;n<Math.min(.045*REPLAY_RATE,size-offset);n++){const t=n/REPLAY_RATE;layers.magnitude[offset+n]+=.075*Math.sin(2*Math.PI*1320*t)*Math.min(1,t/.002)*Math.exp(-t*100)}
    }
  })
  return {layers,duration,secondsPerHour}
}
export function replayWav(score:ReturnType<typeof composeReplay>,enabled:Record<ReplayLayer,boolean>){
  const size=score.layers.price.length,bytes=new ArrayBuffer(44+size*2),v=new DataView(bytes)
  const tag=(o:number,s:string)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))}
  tag(0,'RIFF');v.setUint32(4,bytes.byteLength-8,true);tag(8,'WAVE');tag(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,REPLAY_RATE,true);v.setUint32(28,REPLAY_RATE*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);tag(36,'data');v.setUint32(40,size*2,true)
  for(let i=0;i<size;i++){const sample=replayLayers.reduce((sum,key)=>sum+(enabled[key]?score.layers[key][i]:0),0)*.72;v.setInt16(44+i*2,Math.max(-1,Math.min(1,sample))*32767,true)}
  return new Blob([bytes],{type:'audio/wav'})
}
