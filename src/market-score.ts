export type Note={change:number;strength:number;pitch:number}
export type ScoreMood='Drift'|'Orbit'|'Pulse'
export const scoreMoods:Record<ScoreMood,{bpm:number;description:string}>={Drift:{bpm:64,description:'Weightless pads & distant bells'},Orbit:{bpm:88,description:'Warm keys & a steady heartbeat'},Pulse:{bpm:112,description:'Arpeggios & midnight percussion'}}
export const SAMPLE_RATE=24000
const TAU=Math.PI*2
export function composeScore(rows:Note[],mood:ScoreMood){
  const beat=60/scoreMoods[mood].bpm,hour=beat*4,duration=rows.length*hour
  const left=new Float32Array(Math.ceil(duration*SAMPLE_RATE)),right=new Float32Array(left.length)
  if(!left.length)return {left,right,duration,hour}
  const add=(at:number,length:number,hz:number,amp:number,pan:number,kind:'bell'|'pad'|'bass'|'hat'|'kick')=>{
    const start=Math.floor(at*SAMPLE_RATE),count=Math.floor(length*SAMPLE_RATE),gl=Math.sqrt((1-pan)*.5),gr=Math.sqrt((1+pan)*.5)
    let noise=(start+Math.round(hz)*71)|0
    for(let n=0;n<count;n++){
      const t=n/SAMPLE_RATE,u=t/length,phase=TAU*hz*t
      let sample=0
      if(kind==='pad'){const env=Math.sin(Math.PI*u)**1.6;sample=env*(Math.sin(phase)+.3*Math.sin(phase*1.002)+.13*Math.sin(phase*2))*.38}
      else if(kind==='bell')sample=Math.min(1,t/.012)*Math.exp(-t*3.8)*(Math.sin(phase)+.3*Math.sin(phase*2)+.11*Math.sin(phase*3))*(1-u)
      else if(kind==='bass')sample=Math.min(1,t/.02)*Math.exp(-t*3)*(Math.sin(phase)+.15*Math.sin(phase*2))*(1-u)
      else if(kind==='kick')sample=Math.sin(TAU*(48*t+7*(1-Math.exp(-t*22))))*Math.exp(-t*15)*(1-u)
      else{noise^=noise<<13;noise^=noise>>>17;noise^=noise<<5;sample=(noise/2147483648)*Math.exp(-t*55)*(1-u)}
      const index=(start+n)%left.length
      left[index]+=sample*amp*gl;right[index]+=sample*amp*gr
    }
  }
  rows.forEach((row,i)=>{
    const at=i*hour,root=row.pitch*.5,energy=.35+.65*row.strength
    for(const [j,ratio] of [1,1.5,2].entries())add(at,hour*1.7,root*ratio,(mood==='Drift'?.15:.08)*energy,(j-1)*.45,'pad')
    const pattern=mood==='Drift'?[0,2]:mood==='Orbit'?[0,1.5,2,3.5]:[0,.5,1,1.5,2,2.5,3,3.5]
    pattern.forEach((offset,j)=>{
      const ratio=[1,1.5,2,1.5][j%4],pan=Math.sin((i+j)*1.7)*.65
      add(at+offset*beat,beat*1.7,row.pitch*ratio,.12*energy,pan,'bell')
      add(at+(offset+.75)*beat,beat*1.4,row.pitch*ratio,.032*energy,-pan,'bell')
    })
    if(mood!=='Drift'){
      add(at,hour*.6,root*.5,.2*energy,0,'bass')
      for(let k=0;k<4;k++){
        if(k%2===0||mood==='Pulse')add(at+k*beat,.25,50,.17*energy,0,'kick')
        add(at+(k+.5)*beat,.1,7000,.055*energy,k%2?.5:-.5,'hat')
      }
    }
  })
  // Bound every exported sample, with wrap-around reverb tails at the loop boundary.
  for(let i=0;i<left.length;i++){left[i]=Math.tanh(left[i]*1.4)*.8;right[i]=Math.tanh(right[i]*1.4)*.8}
  return {left,right,duration,hour}
}
export function scoreWav(score:ReturnType<typeof composeScore>){
  const bytes=new ArrayBuffer(44+score.left.length*4),v=new DataView(bytes)
  const tag=(o:number,s:string)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))}
  tag(0,'RIFF');v.setUint32(4,bytes.byteLength-8,true);tag(8,'WAVE');tag(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,2,true);v.setUint32(24,SAMPLE_RATE,true);v.setUint32(28,SAMPLE_RATE*4,true);v.setUint16(32,4,true);v.setUint16(34,16,true);tag(36,'data');v.setUint32(40,bytes.byteLength-44,true)
  for(let i=0;i<score.left.length;i++){v.setInt16(44+i*4,score.left[i]*32767,true);v.setInt16(46+i*4,score.right[i]*32767,true)}
  return new Blob([bytes],{type:'audio/wav'})
}
