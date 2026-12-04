import * as THREE from 'three'

export enum TransitionKind {PORTAL_ZOOM,ORIGAMI_FOLD,OCEAN_WASH,DAYBREAK_BOKEH,SOLARI_FLAPS,PAPER_SLAM,PLASMA_THREAD,SLIDE_SNAP,PAPER_TEAR}

// Both sources are display-ready canvases. Decode once through SRGB textures,
// blend in linear light, then encode exactly once; never tone map the sources again.
const shader=/* glsl */`
uniform sampler2D uTexA,uTexB;
uniform float uProgress,uAspect;
uniform int uMode;
varying vec2 vUv;
float smoother(float x){x=clamp(x,0.,1.);return x*x*x*(x*(x*6.-15.)+10.);}
vec3 at(sampler2D tex,vec2 uv){return texture2D(tex,clamp(uv,vec2(.0001),vec2(.9999))).rgb;}
vec3 blur(sampler2D tex,vec2 uv,float radius){
 vec3 c=at(tex,uv)*.2;
 for(int j=0;j<8;j++){float a=float(j)*.785398; c+=at(tex,uv+vec2(cos(a)/uAspect,sin(a))*radius)*.1;}return c;
}
void main(){
 float p=clamp(uProgress,0.,1.),e=smoother(p),bell=sin(p*3.14159265);
 vec2 uv=vUv,center=vec2(.5);
 vec3 a=at(uTexA,uv),b=at(uTexB,uv),c=mix(a,b,e);
 if(p<=0.)c=a;
 else if(p>=1.)c=b;
 else if(uMode==0){
   // Shared forward motion with a broad optical reveal. No white shockwave.
   vec2 aa=center+(uv-center)/(1.+e*.20),bb=center+(uv-center)/(1.+(1.-e)*.10);
   float radial=length((uv-center)*vec2(uAspect,1.))/length(vec2(uAspect*.5,.5));
   float blend=smoothstep(-.32,.32,e*1.64-radial-.32);
   blend=mix(e,blend,bell*.45);
   c=mix(blur(uTexA,aa,bell*.004),blur(uTexB,bb,bell*.004),blend);
 }else if(uMode==1){
   // Paper turns away, revealing the next world. Anti-aliased fold edge.
   float width=max(.001,1.-e);vec2 paper=vec2((uv.x-e*.5)/width,uv.y);
   float inside=smoothstep(-.002,.003,paper.x)*(1.-smoothstep(.997,1.002,paper.x));
   float shade=1.-sin(e*3.14159)*.16;
   c=mix(b,at(uTexA,paper)*shade,inside*(1.-smoothstep(.86,1.,e)));
 }else if(uMode==2){
   float wave=sin(uv.x*8.+e*3.)*.025*bell+sin(uv.x*19.-e*4.)*.009*bell;
   float edge=e*1.14-.07+wave;
   float blend=1.-smoothstep(edge-.07,edge+.07,uv.y);
   c=mix(a,at(uTexB,uv+vec2(sin(uv.y*18.)*.004*bell,0.)),blend);
 }else if(uMode==3){
   c=mix(blur(uTexA,uv,bell*.008),blur(uTexB,uv,bell*.008),e);
 }else if(uMode==4){
   vec2 cell=floor(uv*vec2(10.,6.));float delay=(cell.x+cell.y)*.009;
   float q=smoother((p-delay)/.87);float crease=sin(q*3.14159);
   c=mix(a,b,q)*(1.-crease*.10);
 }else if(uMode==5){
   float fold=uv.x+uv.y*.12;
   float q=smoothstep(e*1.3-.16,e*1.3+.08,fold);
   c=mix(b,a,q);
 }else if(uMode==6){
   float dist=uv.x*.8+uv.y*.2;
   float q=1.-smoothstep(e*1.18-.09,e*1.18+.09,dist);
   c=mix(a,b,q);
 }else if(uMode==7){
   c=mix(at(uTexA,uv+vec2(e*.04,0.)),at(uTexB,uv-vec2((1.-e)*.04,0.)),e);
 }else if(uMode==8){
   float edge=e*1.3-.15+(sin(uv.y*15.)*.012+sin(uv.y*43.)*.004)*bell;
   float q=1.-smoothstep(edge-.06,edge+.06,uv.x);
   c=mix(a,b,q);
 }
 // Analytic endpoint anchoring prevents even the first/last transition frame from jumping.
 c=mix(a,c,smoother(p/.10));c=mix(c,b,smoother((p-.90)/.10));
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
}`

export class TransitionCompositor {
 private scene=new THREE.Scene()
 private camera=new THREE.Camera()
 private canvasA=document.createElement('canvas')
 private canvasB=document.createElement('canvas')
 private texA=new THREE.CanvasTexture(this.canvasA)
 private texB=new THREE.CanvasTexture(this.canvasB)
 private mat:THREE.ShaderMaterial
 private quad:THREE.Mesh
 constructor(){
  for(const tex of [this.texA,this.texB]){tex.colorSpace=THREE.SRGBColorSpace;tex.minFilter=tex.magFilter=THREE.LinearFilter;tex.generateMipmaps=false}
  this.mat=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,toneMapped:false,uniforms:{uTexA:{value:this.texA},uTexB:{value:this.texB},uProgress:{value:0},uAspect:{value:16/9},uMode:{value:0}},vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:shader})
  this.quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),this.mat);this.quad.frustumCulled=false;this.scene.add(this.quad)
 }
 ensureSize(w:number,h:number){
  if(this.canvasA.width!==w||this.canvasA.height!==h){
   this.canvasA.width=this.canvasB.width=w;this.canvasA.height=this.canvasB.height=h
   this.texA.dispose();this.texB.dispose();this.texA=new THREE.CanvasTexture(this.canvasA);this.texB=new THREE.CanvasTexture(this.canvasB)
   for(const tex of [this.texA,this.texB]){tex.colorSpace=THREE.SRGBColorSpace;tex.minFilter=tex.magFilter=THREE.LinearFilter;tex.generateMipmaps=false}
   this.mat.uniforms.uTexA.value=this.texA;this.mat.uniforms.uTexB.value=this.texB
  }
  return{ctxA:this.canvasA.getContext('2d')!,ctxB:this.canvasB.getContext('2d')!}
 }
 composite(renderer:THREE.WebGLRenderer,ctx:CanvasRenderingContext2D,w:number,h:number,kind:TransitionKind,progress:number){
  this.texA.needsUpdate=this.texB.needsUpdate=true;this.mat.uniforms.uProgress.value=progress;this.mat.uniforms.uAspect.value=w/h;this.mat.uniforms.uMode.value=kind
  const tone=renderer.toneMapping;renderer.toneMapping=THREE.NoToneMapping;renderer.setScissorTest(false)
  try{renderer.render(this.scene,this.camera);ctx.drawImage(renderer.domElement,0,0,w,h)}finally{renderer.toneMapping=tone}
 }
 dispose(){this.quad.geometry.dispose();this.mat.dispose();this.texA.dispose();this.texB.dispose()}
}
