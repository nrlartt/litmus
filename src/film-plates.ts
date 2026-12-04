import * as THREE from 'three'

/** Original environmental matte paintings; data and subjects stay independently rendered. */
export function plateMaterial(texture:THREE.Texture,mode:'ocean'|'bay',night=false){
 return new THREE.ShaderMaterial({depthTest:false,depthWrite:false,toneMapped:false,uniforms:{uImage:{value:texture},uTime:{value:0},uAspect:{value:16/9},uMode:{value:mode==='ocean'?0:1},uNight:{value:night?1:0}},vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,.999,1.);}',fragmentShader:/*glsl*/`
 uniform sampler2D uImage;uniform float uTime,uAspect;uniform int uMode,uNight;varying vec2 vUv;
 void main(){
  vec2 uv=vUv;float imageAspect=1672./941.;
  if(uAspect<imageAspect)uv.x=.58+(uv.x-.5)*uAspect/imageAspect;
  else uv.y=.5+(uv.y-.5)*imageAspect/uAspect;
  // Minute water refraction, fixed horizon and fixed architectural edges.
  float water=uMode==0?1.-smoothstep(.57,.61,uv.y):smoothstep(.21,.30,uv.y)*(1.-smoothstep(.47,.52,uv.y))*smoothstep(.12,.27,uv.x)*(1.-smoothstep(.75,.85,uv.x));
  uv.x+=sin(uv.y*150.+uTime*.8)*.00065*water;
  uv.y+=sin(uv.x*34.+uTime*.45)*.0005*water;
  vec3 color=texture2D(uImage,uv).rgb;
  if(uNight==1){float l=dot(color,vec3(.2126,.7152,.0722));color=mix(color,vec3(l)*vec3(.62,.77,1.),.65)*.38;}
  gl_FragColor=vec4(color,1.);
  #include <colorspace_fragment>
 }`})
}
