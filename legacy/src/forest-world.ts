import * as THREE from 'three'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
import {forestLayout,type ForestPlot} from '../core/forest-map'
import type {Tree} from '../core/market'

// One palette, one tone curve. Warm key / cool fill; matte terrain; no bloom.
const LOOK={sky:0x152c35,water:0x183d45,land:0x637d55,edge:0xbca779,rock:0x354b45,
  deep:0x69be8a,thin:0xd5b66b,low:0xbf8268,unknown:0xaabac2,fov:42,exposure:1.15}
export function createForestWorld(host:HTMLElement,trees:Tree[],onSelect:(mint:string)=>void,onFailure:()=>void){
  const {islands,plots,extent}=forestLayout(trees)
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:false})
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));renderer.outputColorSpace=THREE.SRGBColorSpace
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=LOOK.exposure
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap
  const canvas=renderer.domElement;canvas.className='fw-canvas';canvas.tabIndex=0;canvas.setAttribute('aria-label','Interactive token map. Drag to orbit, scroll to zoom, arrow keys to pan. Use the token selector for accessible inspection.');host.prepend(canvas)
  const scene=new THREE.Scene();scene.background=new THREE.Color(LOOK.sky);scene.fog=new THREE.Fog(LOOK.sky,extent*2.5,extent*7)
  const camera=new THREE.PerspectiveCamera(LOOK.fov,1,.1,extent*12)
  const controls=new OrbitControls(camera,canvas);controls.enableDamping=false;controls.minDistance=5;controls.maxDistance=extent*5;controls.maxPolarAngle=Math.PI*.47;controls.minPolarAngle=.18
  controls.screenSpacePanning=false;controls.target.set(0,0,0)
  const hemi=new THREE.HemisphereLight(0xc5ecf2,0x526444,2);scene.add(hemi)
  const sun=new THREE.DirectionalLight(0xffe3ad,3.2);sun.position.set(-extent*.7,extent*1.8,extent*.8);sun.castShadow=true
  sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-extent,right:extent,top:extent,bottom:-extent,near:.5,far:extent*5});sun.shadow.bias=-.0004;sun.shadow.normalBias=.06;scene.add(sun)
  const geometries=new Set<THREE.BufferGeometry>(),materials=new Set<THREE.Material>(),textures:THREE.Texture[]=[]
  const geo=<T extends THREE.BufferGeometry>(g:T)=>{geometries.add(g);return g}
  const mat=<T extends THREE.Material>(m:T)=>{materials.add(m);return m}
  const standard=(color:number)=>mat(new THREE.MeshStandardMaterial({color,roughness:.94,metalness:0,flatShading:true}))
  const land=standard(LOOK.land),edge=standard(LOOK.edge),rock=standard(LOOK.rock)
  const water=new THREE.Mesh(geo(new THREE.PlaneGeometry(extent*18,extent*18)),standard(LOOK.water));water.rotation.x=-Math.PI/2;water.position.y=-2;water.receiveShadow=true;scene.add(water)
  const grid=new THREE.GridHelper(extent*12,60,0x426368,0x2e5056);grid.position.y=-1.98;scene.add(grid);geometries.add(grid.geometry);(Array.isArray(grid.material)?grid.material:[grid.material]).forEach(m=>materials.add(m))
  function cylinder(radius:number,height:number,y:number,material:THREE.Material,x:number,z:number,ratio=1){
    const mesh=new THREE.Mesh(geo(new THREE.CylinderGeometry(radius*ratio,radius,height,12)),material);mesh.position.set(x,y,z);mesh.receiveShadow=true;mesh.castShadow=true;scene.add(mesh)
  }
  for(const i of islands){
    cylinder(i.radius,1.8,-1.1,rock,i.x,i.z,.92);cylinder(i.radius*.94,.3,-.23,edge,i.x,i.z);cylinder(i.radius*.89,.18,-.01,land,i.x,i.z)
    const c=document.createElement('canvas');c.width=768;c.height=152;const ctx=c.getContext('2d')!
    ctx.fillStyle='#11262cee';ctx.beginPath();ctx.roundRect(3,3,762,146,24);ctx.fill();ctx.strokeStyle='#718b7b';ctx.lineWidth=2;ctx.stroke()
    ctx.textAlign='center';ctx.fillStyle='#f4ecd9';ctx.font='500 45px system-ui';ctx.fillText(i.venue||'Unidentified',384,65,710);ctx.fillStyle='#b1c6bd';ctx.font='26px monospace';ctx.fillText(i.count+' OBSERVED TOKENS',384,112)
    const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;textures.push(texture)
    const label=new THREE.Sprite(mat(new THREE.SpriteMaterial({map:texture,depthTest:true,toneMapped:false})));label.position.set(i.x,1.3,i.z+i.radius+1.5);label.scale.set(10.5,2.08,1);scene.add(label)
  }
  const sphere=geo(new THREE.IcosahedronGeometry(.6,0)),trunk=geo(new THREE.CylinderGeometry(.1,.18,1,5)),crown=geo(new THREE.ConeGeometry(1,1,6)),disc=geo(new THREE.CylinderGeometry(.7,.7,.05,12))
  const trunkMat=standard(0xa88766),crownMat=standard(0xffffff),discMat=standard(0xffffff),unknownMat=mat(new THREE.MeshBasicMaterial({color:LOOK.unknown,wireframe:true}))
  const pickables:THREE.InstancedMesh[]=[],batches:{mesh:THREE.InstancedMesh;plots:ForestPlot[];transform:(p:ForestPlot)=>void}[]=[]
  const dummy=new THREE.Object3D()
  function batch(g:THREE.BufferGeometry,m:THREE.Material,rows:ForestPlot[],transform:(p:ForestPlot)=>void,colored=false){
    const mesh=new THREE.InstancedMesh(g,m,Math.max(rows.length,1));mesh.count=rows.length;mesh.castShadow=true;mesh.receiveShadow=true;mesh.userData.mints=rows.map(p=>p.tree.mint)
    rows.forEach((p,j)=>{dummy.position.set(p.x,.1,p.z);dummy.rotation.set(0,0,0);dummy.scale.set(1,1,1);transform(p);dummy.updateMatrix();mesh.setMatrixAt(j,dummy.matrix);if(colored)mesh.setColorAt(j,new THREE.Color(LOOK[p.band]))})
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.computeBoundingSphere();scene.add(mesh);pickables.push(mesh);batches.push({mesh,plots:rows,transform});return mesh
  }
  batch(disc,discMat,plots,()=>{},true)
  const known=plots.filter(p=>p.band!=='unknown'),foliage=plots.filter(p=>p.band==='deep'||p.band==='thin')
  batch(trunk,trunkMat,known,p=>{dummy.position.y=.1+p.height/2;dummy.scale.set(1,p.height,1)})
  for(let tier=0;tier<3;tier++)batch(crown,crownMat,foliage,p=>{const h=p.height;dummy.position.y=.1+h*(.44+tier*.22);dummy.rotation.y=p.x*.8;dummy.scale.set(.83-tier*.18,h*.47,.83-tier*.18)},true)
  batch(sphere,unknownMat,plots.filter(p=>p.band==='unknown'),()=>{dummy.position.y=1.1})
  const ringGeo=geo(new THREE.TorusGeometry(.95,.055,6,32))
  const selectedRing=new THREE.Mesh(ringGeo,mat(new THREE.MeshBasicMaterial({color:0xf4f0cf})));selectedRing.rotation.x=-Math.PI/2;selectedRing.visible=false;scene.add(selectedRing)
  const ownedRings=new THREE.InstancedMesh(geo(new THREE.TorusGeometry(.83,.06,6,24)),mat(new THREE.MeshBasicMaterial({color:0xb6a1ff})),Math.max(1,plots.length));ownedRings.count=0;scene.add(ownedRings)
  let visible=new Set(trees.map(t=>t.mint)),owned=new Set<string>(),selected='',disposed=false,lost=false,raf=0
  let tween:{start:number;from:THREE.Vector3;to:THREE.Vector3;targetFrom:THREE.Vector3;targetTo:THREE.Vector3}|null=null
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  function render(){if(!disposed&&!lost){renderer.render(scene,camera)}}
  function tick(now:number){raf=0;if(disposed||lost)return;if(tween){const t=Math.min(1,(now-tween.start)/650),e=1-Math.pow(1-t,3);camera.position.lerpVectors(tween.from,tween.to,e);controls.target.lerpVectors(tween.targetFrom,tween.targetTo,e);controls.update();if(t===1)tween=null}render();if(tween)raf=requestAnimationFrame(tick)}
  function invalidate(){if(!raf&&!disposed&&!lost&&!document.hidden)raf=requestAnimationFrame(tick)}
  function move(target:THREE.Vector3,offset:THREE.Vector3){
    const to=target.clone().add(offset)
    if(reduced.matches){camera.position.copy(to);controls.target.copy(target);controls.update();invalidate();return}
    tween={start:performance.now(),from:camera.position.clone(),to,targetFrom:controls.target.clone(),targetTo:target};invalidate()
  }
  function overview(instant=false){
    const target=new THREE.Vector3(0,1,0),direction=new THREE.Vector3(.8,1.05,1.1).normalize(),probe=camera.clone()
    const points=islands.flatMap(i=>Array.from({length:16},(_,j)=>new THREE.Vector3(i.x+Math.cos(j*Math.PI/8)*(i.radius+3),j%2?6:0,i.z+Math.sin(j*Math.PI/8)*(i.radius+3))))
    let near=8,far=extent*8
    for(let step=0;step<24;step++){const d=(near+far)/2;probe.position.copy(target).addScaledVector(direction,d);probe.lookAt(target);probe.updateMatrixWorld();const fits=points.every(p=>{const v=p.clone().project(probe);return Math.abs(v.x)<.86&&Math.abs(v.y)<.78});if(fits)far=d;else near=d}
    const offset=direction.multiplyScalar(far)
    if(instant){camera.position.copy(target).add(offset);controls.target.copy(target);controls.update();invalidate()}else move(target,offset)
  }
  function focus(mint:string){const p=plots.find(p=>p.tree.mint===mint);if(p)move(new THREE.Vector3(p.x,p.height*.3,p.z),new THREE.Vector3(9,11,13))}
  function select(mint:string){selected=mint;const p=plots.find(p=>p.tree.mint===mint);selectedRing.visible=!!p&&visible.has(mint);if(p)selectedRing.position.set(p.x,.18,p.z);canvas.dataset.selected=mint;invalidate()}
  function updateOwned(){let n=0;for(const p of plots)if(owned.has(p.tree.mint)&&visible.has(p.tree.mint)){dummy.position.set(p.x,.19,p.z);dummy.rotation.set(-Math.PI/2,0,0);dummy.scale.set(1,1,1);dummy.updateMatrix();ownedRings.setMatrixAt(n++,dummy.matrix)}ownedRings.count=n;ownedRings.instanceMatrix.needsUpdate=true;ownedRings.computeBoundingSphere();invalidate()}
  function setVisible(mints:Set<string>){visible=mints;for(const b of batches){b.plots.forEach((p,j)=>{dummy.position.set(p.x,.1,p.z);dummy.rotation.set(0,0,0);dummy.scale.set(1,1,1);b.transform(p);if(!visible.has(p.tree.mint))dummy.scale.setScalar(0);dummy.updateMatrix();b.mesh.setMatrixAt(j,dummy.matrix)});b.mesh.instanceMatrix.needsUpdate=true;b.mesh.computeBoundingSphere()}select(selected);updateOwned();invalidate()}
  const ray=new THREE.Raycaster(),pointer=new THREE.Vector2();let down:{x:number;y:number}|null=null
  const hover=document.createElement('div');hover.className='fw-hover';hover.hidden=true;host.append(hover)
  const hoverName=document.createElement('strong'),hoverReserve=document.createElement('span');hover.append(hoverName,hoverReserve)
  const onLeave=()=>{hover.hidden=true;canvas.style.cursor='grab'}
  const onMove=(e:PointerEvent)=>{
    if(down||e.pointerType==='touch'||lost){hover.hidden=true;return}
    const rect=canvas.getBoundingClientRect();pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);ray.setFromCamera(pointer,camera)
    const hit=ray.intersectObjects(pickables).find(hit=>visible.has(hit.object.userData.mints?.[hit.instanceId!]))
    if(!hit){onLeave();return}
    const t=plots.find(p=>p.tree.mint===hit.object.userData.mints[hit.instanceId!])!.tree
    hover.hidden=false;hoverName.textContent=t.symbol||t.mint.slice(0,7);hoverReserve.textContent=t.liquidity!==null&&Number.isFinite(t.liquidity)&&t.liquidity>=0?new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(t.liquidity)+' reserve':'Reserve unavailable'
    hover.style.left=Math.min(rect.width-190,Math.max(12,e.clientX-rect.left+14))+'px';hover.style.top=Math.max(12,e.clientY-rect.top-65)+'px';canvas.style.cursor='pointer'
  }
  const onDown=(e:PointerEvent)=>{down={x:e.clientX,y:e.clientY};tween=null;hover.hidden=true}
  const onUp=(e:PointerEvent)=>{if(!down||Math.hypot(e.clientX-down.x,e.clientY-down.y)>6){down=null;return}down=null;const rect=canvas.getBoundingClientRect();pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);ray.setFromCamera(pointer,camera);const hits=ray.intersectObjects(pickables);for(const hit of hits){const mint=hit.object.userData.mints?.[hit.instanceId!];if(mint&&visible.has(mint)){onSelect(mint);break}}}
  const onKey=(e:KeyboardEvent)=>{if(e.altKey||e.ctrlKey||e.metaKey)return;const key=e.key.toLowerCase();if(!['arrowup','arrowdown','arrowleft','arrowright','w','a','s','d','+','-','='].includes(key))return;e.preventDefault();tween=null;if(['+','-','='].includes(key)){zoom(key==='-'?1.18:.85);return}const forward=controls.target.clone().sub(camera.position);forward.y=0;forward.normalize();const right=new THREE.Vector3().crossVectors(forward,camera.up);const vector=['arrowup','w'].includes(key)?forward:['arrowdown','s'].includes(key)?forward.negate():['arrowright','d'].includes(key)?right:right.negate();vector.multiplyScalar(camera.position.distanceTo(controls.target)*.045);camera.position.add(vector);controls.target.add(vector);controls.update();invalidate()}
  function zoom(factor:number){const offset=camera.position.clone().sub(controls.target);offset.setLength(THREE.MathUtils.clamp(offset.length()*factor,controls.minDistance,controls.maxDistance));move(controls.target.clone(),offset)}
  const resize=()=>{const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);invalidate()}
  const observer=new ResizeObserver(resize);observer.observe(host);resize();overview(true)
  const change=()=>invalidate(),start=()=>{tween=null},visibility=()=>{if(document.hidden){cancelAnimationFrame(raf);raf=0;tween=null}else invalidate()}
  const contextLost=(e:Event)=>{e.preventDefault();lost=true;onFailure()},contextRestored=()=>{lost=false;invalidate()}
  controls.addEventListener('change',change);controls.addEventListener('start',start)
  canvas.addEventListener('pointerdown',onDown);canvas.addEventListener('pointerup',onUp);canvas.addEventListener('keydown',onKey);canvas.addEventListener('webglcontextlost',contextLost);canvas.addEventListener('webglcontextrestored',contextRestored);document.addEventListener('visibilitychange',visibility)
  canvas.addEventListener('pointermove',onMove);canvas.addEventListener('pointerleave',onLeave)
  // The capture uses the same renderer and lens, at export resolution. Restore it immediately.
  function capture(w:number,h:number,source=camera){
    if(lost)throw Error('The 3D context is unavailable')
    const size=renderer.getSize(new THREE.Vector2()),ratio=renderer.getPixelRatio(),aspect=source.aspect,fov=source.fov,shot=source.clone()
    const copy=document.createElement('canvas');copy.width=w;copy.height=h
    try{renderer.setPixelRatio(1);renderer.setSize(w,h,false);shot.aspect=w/h;if(shot.aspect<aspect)shot.fov=THREE.MathUtils.radToDeg(2*Math.atan(Math.tan(THREE.MathUtils.degToRad(fov/2))*aspect/shot.aspect));shot.updateProjectionMatrix();renderer.render(scene,shot);copy.getContext('2d')!.drawImage(canvas,0,0)}
    finally{renderer.setPixelRatio(ratio);renderer.setSize(size.x,size.y,false);render()}
    return copy
  }
  if(import.meta.env.DEV){(canvas as HTMLCanvasElement&{projectToken?:(mint:string)=>{x:number;y:number}|null}).projectToken=(mint)=>{const p=plots.find(p=>p.tree.mint===mint);if(!p)return null;const point=new THREE.Vector3(p.x,p.height*.65,p.z).project(camera);return {x:(point.x+1)*canvas.clientWidth/2,y:(1-point.y)*canvas.clientHeight/2}}}
  return {select,setVisible,focus,overview:()=>overview(),zoom,setOwned:(m:Set<string>)=>{owned=m;updateOwned()},capture,freeze:()=>{const saved=camera.clone();return(w:number,h:number)=>capture(w,h,saved)},
    dispose:()=>{disposed=true;cancelAnimationFrame(raf);observer.disconnect();controls.dispose();document.removeEventListener('visibilitychange',visibility);canvas.removeEventListener('pointerdown',onDown);canvas.removeEventListener('pointerup',onUp);canvas.removeEventListener('pointermove',onMove);canvas.removeEventListener('pointerleave',onLeave);canvas.removeEventListener('keydown',onKey);canvas.removeEventListener('webglcontextlost',contextLost);canvas.removeEventListener('webglcontextrestored',contextRestored);geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());renderer.dispose();renderer.forceContextLoss();hover.remove();canvas.remove()}}
}
