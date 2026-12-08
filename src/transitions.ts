import * as THREE from 'three'

export enum TransitionKind {
  PORTAL_ZOOM,
  ORIGAMI_FOLD,
  OCEAN_WASH,
  DAYBREAK_BOKEH,
  SOLARI_FLAPS,
  PAPER_SLAM,
  PLASMA_THREAD,
  SLIDE_SNAP,
  PAPER_TEAR,
  SHATTER_PORTAL,
  SLIDE_PULLOUT,
}

const CAMERA_FOV = 42
const CAMERA_Z = 2.65
const VIEW_H = 2 * Math.tan((CAMERA_FOV * Math.PI) / 360) * CAMERA_Z // ~2.0339

const smoother = (x: number) => {
  const c = Math.max(0, Math.min(1, x))
  return c * c * c * (c * (c * 6 - 15) + 10)
}

const quadVert = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`

const bgMatShader = {
  vertexShader: quadVert,
  fragmentShader: /* glsl */ `
    uniform sampler2D uTex;
    uniform float uShadowX;
    uniform float uShadowY;
    uniform float uShadowDir; // 0 = vertical seam around uShadowX, 1 = full ambient, 2 = bottom edge below uShadowY
    uniform float uShadowAmt;
    uniform float uDim;
    varying vec2 vUv;
    void main() {
      vec3 c = texture2D(uTex, vUv).rgb;
      if (uShadowAmt > 0.001) {
        float s = 1.0;
        if (uShadowDir > 1.5) {
          float dy = max(0.0, uShadowY - vUv.y);
          s = 1.0 - uShadowAmt * exp(-dy * 5.0) * step(vUv.y, uShadowY + 0.05);
        } else if (uShadowDir > 0.5) {
          s = 1.0 - uShadowAmt;
        } else {
          float dist = abs(vUv.x - uShadowX);
          s = 1.0 - uShadowAmt * exp(-dist * 4.8);
        }
        c *= s;
      }
      c *= uDim;
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }
  `,
}

// Unified 2D optical & fluid transitions (zero uninitialized locals -> zero HLSL X4000 warnings)
const shader2D = /* glsl */ `
uniform sampler2D uTexA, uTexB;
uniform float uProgress, uAspect;
uniform int uMode;
varying vec2 vUv;

float smoother(float x) {
  x = clamp(x, 0.0, 1.0);
  return x * x * x * (x * (x * 6.0 - 15.0) + 10.0);
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
    mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int k = 0; k < 4; k++) {
    s += a * vnoise(p);
    p = p * 2.03 + vec2(17.1, 31.7);
    a *= 0.5;
  }
  return s;
}

vec3 at(sampler2D tex, vec2 uv) {
  return texture2D(tex, clamp(uv, vec2(0.0005), vec2(0.9995))).rgb;
}

vec3 opticalBokeh(sampler2D tex, vec2 uv, float radius, float hiWeight) {
  vec3 base = at(tex, uv);
  float r = min(radius, 0.036);
  vec3 sum = base;
  float total = 1.0;
  if (r > 0.0005) {
    vec2 inv = vec2(1.0 / max(0.5, uAspect), 1.0);
    sum = vec3(0.0);
    total = 0.0;
    float seedAng = hash12(gl_FragCoord.xy) * 6.28318;
    for (int j = 0; j < 28; j++) {
      float frac = (float(j) + 0.5) / 28.0;
      float ang = float(j) * 2.399963 + seedAng;
      vec2 d = vec2(cos(ang), sin(ang)) * sqrt(frac);
      vec3 samp = at(tex, uv + d * inv * r);
      float lum = dot(samp, vec3(0.2126, 0.7152, 0.0722));
      float w = 1.0 + hiWeight * lum * lum * lum;
      sum += samp * w;
      total += w;
    }
    sum = sum / max(0.0001, total);
  }
  return sum;
}

void main() {
  float p = clamp(uProgress, 0.0, 1.0);
  float e = smoother(p);
  float bell = sin(p * 3.14159265);
  vec2 uv = vUv;
  vec2 center = vec2(0.5);

  vec3 a = at(uTexA, uv);
  vec3 b = at(uTexB, uv);
  vec3 c = mix(a, b, e);

  if (p <= 0.0001) {
    c = a;
  } else if (p >= 0.9999) {
    c = b;
  } else if (uMode == 0) {
    // PORTAL_ZOOM: Seamless continuous camera push-in on Scene A morphing optically into Scene B!
    float zoomA = 1.0 + pow(e, 1.35) * 0.42;
    float zoomB = mix(0.88, 1.0, e);
    vec2 uvA = center + (uv - center) / zoomA;
    vec2 uvB = center + (uv - center) / zoomB;
    float radialBlur = bell * bell * 0.011 * smoothstep(0.18, 0.85, length(uv - center));
    vec3 colA = opticalBokeh(uTexA, uvA, radialBlur, 0.6);
    vec3 colB = opticalBokeh(uTexB, uvB, radialBlur * 0.7, 0.4);
    float fade = smoother(clamp((p - 0.14) / 0.72, 0.0, 1.0));
    c = mix(colA, colB, fade);
  } else if (uMode == 2) {
    // OCEAN_WASH: Diagonal foamy wave sweeps UP over lens, then drains downward like real glass droplets!
    vec2 q = vec2((uv.x - 0.5) * uAspect + 0.5, uv.y);
    float rushK = clamp(p / 0.42, 0.0, 1.0);
    rushK = rushK * (0.52 + 0.48 * rushK);
    vec2 wDir = normalize(vec2(0.32, 1.0));
    float fPos = mix(-0.32, 2.15 + 0.28 * (uAspect - 1.78), rushK);
    float lipDist = fPos - dot(q, wDir) + 0.11 * (fbm(q * 2.4 + vec2(p * 2.1, 0.0)) - 0.5) * 2.0 + 0.026 * sin(q.x * 10.0 + p * 18.0);

    float drainK = smoother(clamp((p - 0.40) / 0.52, 0.0, 1.0));
    float drainLine = mix(1.24, -0.46, drainK);
    float rivulet = 0.28 * (fbm(vec2(q.x * 2.3, 3.0)) - 0.5) * 2.0 + 0.14 * (vnoise(vec2(q.x * 10.0 + 0.3 * sin(q.y * 5.0), 8.0)) - 0.5) * 2.0 * smoothstep(0.40, 0.62, p);
    float clearGlass = q.y - drainLine - rivulet;

    float underWater = smoothstep(-0.04, 0.06, lipDist) * (1.0 - smoothstep(-0.03, 0.04, clearGlass));
    float foam = exp(-pow(lipDist * 11.0, 2.0)) * (0.55 + 0.45 * fbm(q * 18.0 + vec2(0.0, p * 4.0))) * (1.0 - smoothstep(0.38, 0.52, p));
    float lacy = smoothstep(0.56, 0.78, fbm(q * 24.0 - vec2(p * 1.4, p * 2.2))) * underWater * 0.48;
    float beadEdge = exp(-pow(clearGlass * 26.0, 2.0)) * smoothstep(0.38, 0.54, p) * (1.0 - smoothstep(0.88, 0.98, p));

    vec2 distort = vec2(vnoise(q * 11.0 + p * 3.0) - 0.5, vnoise(q * 11.0 + 9.0) - 0.5) * 0.022 * underWater;
    vec3 refractedB = at(uTexB, uv + distort);
    vec3 waterTint = mix(refractedB * vec3(0.76, 0.98, 0.96), vec3(0.08, 0.46, 0.48), 0.34);
    vec3 sceneUnder = mix(at(uTexA, uv + distort * 0.6), waterTint, smoothstep(0.24, 0.52, p));

    vec3 outCol = mix(b, sceneUnder, clamp(underWater + smoothstep(0.0, 0.14, lipDist) * (1.0 - smoothstep(0.35, 0.50, p)), 0.0, 1.0));
    if (p < 0.40 && lipDist < 0.0) {
      outCol = a;
    }
    outCol = mix(outCol, vec3(0.95, 0.98, 1.0), clamp(foam + lacy, 0.0, 0.88));
    outCol += vec3(0.22, 0.30, 0.32) * beadEdge;
    c = outCol;
  } else if (uMode == 3) {
    // DAYBREAK_BOKEH: Genuine 28-tap optical rack-focus bokeh + warm amber sunrise swell!
    float blurAmt = bell * bell * 0.032;
    vec3 bokehA = opticalBokeh(uTexA, uv, blurAmt, 3.2);
    vec3 bokehB = opticalBokeh(uTexB, uv, blurAmt * 0.85, 2.4);
    float fade = smoother(clamp((p - 0.12) / 0.76, 0.0, 1.0));
    float sunWash = exp(-length((uv - vec2(0.50, 0.46)) * vec2(0.85, 1.35)) * 1.9) * bell * bell;
    c = mix(bokehA, bokehB, fade) + vec3(0.45, 0.25, 0.06) * sunWash * 0.38;
  } else if (uMode == 6) {
    // PLASMA_THREAD: Outer columns fold cleanly inward into a blazing horizon filament, then open into Scene B!
    float centerDist = abs(uv.x - 0.5) * 2.0;
    float edgeLead = (1.0 - centerDist) * 0.20;
    if (p < 0.5) {
      float u = smoother(clamp((p * 2.0 - edgeLead) / 0.80, 0.0, 1.0));
      float halfH = mix(0.5, 0.0025, u);
      float dy = abs(uv.y - 0.5);
      float inside = 1.0 - smoothstep(halfH - 0.004, halfH + 0.004, dy);
      vec2 squashUv = vec2(uv.x, 0.5 + (uv.y - 0.5) / max(0.008, halfH * 2.0));
      vec3 bg = mix(vec3(0.012, 0.012, 0.018), at(uTexB, uv) * 0.35, u * 0.65);
      float lineGlow = exp(-dy * (18.0 + u * 45.0)) * u;
      c = mix(bg, at(uTexA, squashUv), inside) + vec3(1.0, 0.90, 0.64) * lineGlow * 0.72;
    } else {
      float u = smoother(clamp(((p - 0.5) * 2.0 - (0.20 - edgeLead)) / 0.80, 0.0, 1.0));
      float halfH = mix(0.0025, 0.5, u);
      float dy = abs(uv.y - 0.5);
      float inside = 1.0 - smoothstep(halfH - 0.004, halfH + 0.004, dy);
      vec2 expandUv = vec2(uv.x, 0.5 + (uv.y - 0.5) / max(0.008, halfH * 2.0));
      vec3 bg = at(uTexB, uv) * (0.35 + 0.65 * u);
      float lineGlow = exp(-dy * (52.0 - u * 34.0)) * (1.0 - u);
      c = mix(bg, at(uTexB, expandUv), inside) + vec3(1.0, 0.92, 0.68) * lineGlow * 0.68;
    }
  } else if (uMode == 7) {
    // SLIDE_SNAP: Crisp lateral keynote slide glide
    float slide = smoother(p);
    float edge = 1.0 - slide;
    float onB = step(edge, uv.x);
    vec2 uvA = vec2(uv.x + slide, uv.y);
    vec2 uvB = vec2(uv.x - edge, uv.y);
    float crease = exp(-abs(uv.x - edge) * 70.0) * bell * 0.22;
    c = mix(at(uTexA, uvA), at(uTexB, uvB), onB) * (1.0 - crease);
  } else if (uMode == 10) {
    // SLIDE_PULLOUT (11 -> 12): Monument pulls smoothly back into a framed viewport card landing on Slide 1!
    float pull = smoother(clamp(p / 0.72, 0.0, 1.0));
    float dissolve = smoother(clamp((p - 0.64) / 0.36, 0.0, 1.0));
    float scaleA = mix(1.0, 0.38, pull);
    vec2 boxHalf = vec2(0.5 * scaleA);
    vec2 d = abs(uv - center);
    float sd = max(d.x - boxHalf.x, d.y - boxHalf.y);
    float inCard = 1.0 - smoothstep(-0.002, 0.002, sd);
    float shadow = exp(-max(0.0, sd) * 32.0) * pull * (1.0 - dissolve) * 0.28;
    vec2 uvA = center + (uv - center) / scaleA;
    vec3 cardCol = mix(at(uTexA, uvA), vec3(1.0), smoothstep(0.55, 0.92, p) * 0.75);
    vec3 bgCol = mix(vec3(0.06, 0.07, 0.09), b, smoothstep(0.32, 0.84, p));
    c = mix(bgCol * (1.0 - shadow), cardCol, inCard * (1.0 - dissolve));
    c = mix(c, b, dissolve);
  }

  c = mix(a, c, smoother(p / 0.06));
  c = mix(c, b, smoother((p - 0.94) / 0.06));
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}
`

export class TransitionCompositor {
  private quadScene = new THREE.Scene()
  private quadCam = new THREE.Camera()

  private cam3D = new THREE.PerspectiveCamera(CAMERA_FOV, 16 / 9, 0.05, 50)
  private tearScene = new THREE.Scene()
  private solariScene = new THREE.Scene()
  private foldScene = new THREE.Scene()
  private slamScene = new THREE.Scene()
  private shatterScene = new THREE.Scene()

  private canvasA = document.createElement('canvas')
  private canvasB = document.createElement('canvas')
  private texA = new THREE.CanvasTexture(this.canvasA)
  private texB = new THREE.CanvasTexture(this.canvasB)

  private mat2D: THREE.ShaderMaterial
  private quad2D: THREE.Mesh

  // PAPER_TEAR handles
  private tearBgMat: THREE.ShaderMaterial
  private tearLeftGeo: THREE.PlaneGeometry
  private tearRightGeo: THREE.PlaneGeometry
  private tearLeftMat: THREE.ShaderMaterial
  private tearRightMat: THREE.ShaderMaterial
  private shredUniforms: { uTexA: { value: THREE.Texture }; uProgress: { value: number }; uAspect: { value: number } }
  private shredMesh: THREE.Mesh

  // SOLARI_FLAPS handles (flush 16x9 hinged board, zero background gaps)
  private solariUniforms: {
    uTexA: { value: THREE.Texture }
    uTexB: { value: THREE.Texture }
    uProgress: { value: number }
    uAspect: { value: number }
  }
  private solariMesh: THREE.Mesh

  // ORIGAMI_FOLD handles (multi-crease paper fold into boat)
  private foldBgMat: THREE.ShaderMaterial
  private foldGeo: THREE.PlaneGeometry
  private foldMat: THREE.ShaderMaterial
  private foldMesh: THREE.Mesh
  private foldGridCols = 40
  private foldGridRows = 32
  private foldBasePos!: Float32Array

  // PAPER_SLAM handles
  private slamBgMat: THREE.ShaderMaterial
  private slamCardMat: THREE.ShaderMaterial
  private slamCardMesh: THREE.Mesh

  // SHATTER_PORTAL handles (0 -> 1 tumbling 3D shard burst)
  private shatterBgMat: THREE.ShaderMaterial
  private shatterUniforms: { uTexA: { value: THREE.Texture }; uProgress: { value: number }; uAspect: { value: number } }
  private shatterMesh: THREE.Mesh

  private aspect = 16 / 9
  private tearGridCols = 36
  private tearGridRows = 72
  private tearBaseLeft!: Float32Array
  private tearBaseRight!: Float32Array

  constructor() {
    this.cam3D.position.set(0, 0, CAMERA_Z)
    this.cam3D.lookAt(0, 0, 0)

    for (const tex of [this.texA, this.texB]) {
      tex.colorSpace = THREE.SRGBColorSpace
      tex.minFilter = tex.magFilter = THREE.LinearFilter
      tex.generateMipmaps = false
    }

    this.mat2D = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      uniforms: {
        uTexA: { value: this.texA },
        uTexB: { value: this.texB },
        uProgress: { value: 0 },
        uAspect: { value: this.aspect },
        uMode: { value: 0 },
      },
      vertexShader: quadVert,
      fragmentShader: shader2D,
    })
    this.quad2D = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat2D)
    this.quad2D.frustumCulled = false
    this.quadScene.add(this.quad2D)

    const makeBgPlane = (tex: THREE.Texture, scene: THREE.Scene) => {
      const mat = new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
        uniforms: {
          uTex: { value: tex },
          uShadowX: { value: 0.5 },
          uShadowY: { value: 0.5 },
          uShadowDir: { value: 0 },
          uShadowAmt: { value: 0 },
          uDim: { value: 1 },
        },
        vertexShader: quadVert,
        fragmentShader: bgMatShader.fragmentShader,
      })
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat)
      mesh.frustumCulled = false
      mesh.renderOrder = -10
      scene.add(mesh)
      return mat
    }

    // 1. 3D PAPER_TEAR
    this.tearBgMat = makeBgPlane(this.texB, this.tearScene)
    const tearShader = (sideSign: number) =>
      new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        toneMapped: false,
        uniforms: {
          uTexA: { value: this.texA },
          uAspect: { value: this.aspect },
          uCurl: { value: 0 },
          uSide: { value: sideSign },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          varying vec3 vNormalV;
          void main() {
            vUv = uv;
            vNormalV = normalize(normalMatrix * normal);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform sampler2D uTexA;
          uniform float uCurl;
          uniform float uSide;
          varying vec2 vUv;
          varying vec3 vNormalV;
          void main() {
            vec3 n = normalize(vNormalV);
            vec3 lightDir = normalize(vec3(-0.35, 0.55, 0.75));
            float frontLit = 0.78 + 0.28 * max(dot(n, lightDir), 0.0);
            vec3 front = texture2D(uTexA, vUv).rgb * mix(1.0, frontLit, uCurl);
            float backLit = 0.68 + 0.34 * max(dot(-n, lightDir), 0.0);
            vec3 back = vec3(0.92, 0.89, 0.84) * backLit;
            float seamDist = uSide < 0.0 ? (0.52 - vUv.x) : (vUv.x - 0.48);
            float edgeFiber = exp(-max(0.0, seamDist) * 140.0) * uCurl;
            vec3 col = gl_FrontFacing ? front : back;
            col = mix(col, vec3(0.96, 0.94, 0.89), edgeFiber * 0.45);
            gl_FragColor = vec4(col, 1.0);
            #include <colorspace_fragment>
          }
        `,
      })

    this.tearLeftGeo = new THREE.PlaneGeometry(1, 1, this.tearGridCols, this.tearGridRows)
    this.tearRightGeo = new THREE.PlaneGeometry(1, 1, this.tearGridCols, this.tearGridRows)
    this.tearBaseLeft = new Float32Array(this.tearLeftGeo.attributes.position.array)
    this.tearBaseRight = new Float32Array(this.tearRightGeo.attributes.position.array)
    this.tearLeftMat = tearShader(-1)
    this.tearRightMat = tearShader(1)
    const tearLeftMesh = new THREE.Mesh(this.tearLeftGeo, this.tearLeftMat)
    const tearRightMesh = new THREE.Mesh(this.tearRightGeo, this.tearRightMat)
    tearLeftMesh.frustumCulled = false
    tearRightMesh.frustumCulled = false
    this.tearScene.add(tearLeftMesh, tearRightMesh)

    const shredCount = 110
    const baseShred = new THREE.PlaneGeometry(1, 0.78)
    const shredInst = new THREE.InstancedBufferGeometry()
    shredInst.index = baseShred.index
    shredInst.attributes.position = baseShred.attributes.position
    shredInst.attributes.uv = baseShred.attributes.uv
    const aSeed = new Float32Array(shredCount * 4)
    for (let i = 0; i < shredCount; i++) {
      const h = (k: number) => {
        let x = Math.imul((i + 1) * 747796405 ^ (k * 2891336453), 0x45d9f3b)
        x = Math.imul(x ^ (x >>> 16), 0x45d9f3b)
        return ((x ^ (x >>> 16)) >>> 0) / 4294967296
      }
      aSeed[i * 4] = h(1)
      aSeed[i * 4 + 1] = h(2)
      aSeed[i * 4 + 2] = h(3)
      aSeed[i * 4 + 3] = h(4)
    }
    shredInst.setAttribute('aSeed', new THREE.InstancedBufferAttribute(aSeed, 4))
    shredInst.instanceCount = shredCount
    this.shredUniforms = {
      uTexA: { value: this.texA },
      uProgress: { value: 0 },
      uAspect: { value: this.aspect },
    }
    const shredMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      uniforms: this.shredUniforms,
      vertexShader: /* glsl */ `
        attribute vec4 aSeed;
        uniform float uProgress;
        uniform float uAspect;
        varying vec2 vQuadUv;
        varying vec2 vSrcUv;
        varying vec4 vSeed;
        varying float vFlip;
        varying float vAlpha;

        void main() {
          vQuadUv = uv;
          vSeed = aSeed;
          float viewH = ${VIEW_H.toFixed(5)};
          float viewW = viewH * uAspect;
          float yFrac = 0.96 - aSeed.x * 1.92;
          float t0 = 0.03 + ((0.96 - yFrac) / 1.92) * 0.44 + aSeed.y * 0.04;
          float t = max(0.0, uProgress - t0);
          float alpha = step(0.001, t) * (1.0 - smoothstep(0.30, 0.52, t)) * (1.0 - smoothstep(0.82, 0.95, uProgress));
          vAlpha = alpha;
          vFlip = 1.0;
          vSrcUv = vec2(0.5);
          if (alpha <= 0.01) {
            gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
          } else {
            float drag = 1.0 - exp(-t * 4.5);
            float side = aSeed.z > 0.5 ? 1.0 : -1.0;
            float xJitter = (sin(yFrac * 8.0) * 0.022 + cos(yFrac * 19.0) * 0.010);
            float cx = xJitter * (viewW * 0.5) + side * (0.04 + aSeed.w * 0.42) * drag * (viewW * 0.5);
            float cy = yFrac * (viewH * 0.5) + (0.08 * aSeed.y - 0.52 * t * t) * viewH;
            float cz = 0.04 + 0.45 * drag * (0.4 + 0.6 * aSeed.y);

            float sz = mix(0.018, 0.050, aSeed.y * aSeed.z);
            float a1 = t * (6.0 + 11.0 * aSeed.z) * side + aSeed.x * 6.28;
            float a2 = t * (7.0 + 9.0 * aSeed.w) + aSeed.y * 6.28;
            vec2 p = position.xy * sz;
            float c1 = cos(a1), s1 = sin(a1);
            vec3 q = vec3(p.x * c1 - p.y * s1, p.x * s1 + p.y * c1, 0.0);
            float c2 = cos(a2), s2 = sin(a2);
            vec3 world = vec3(cx + q.x, cy + q.y * c2, cz + q.y * s2);
            vFlip = c2;
            vSrcUv = vec2(0.5 + xJitter, clamp((yFrac + 1.0) * 0.5, 0.02, 0.98));
            gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
          }
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTexA;
        varying vec2 vQuadUv;
        varying vec2 vSrcUv;
        varying vec4 vSeed;
        varying float vFlip;
        varying float vAlpha;
        void main() {
          vec2 d = (vQuadUv - 0.5) * 2.0;
          float ang = atan(d.y, d.x);
          float boxD = max(abs(d.x) * (1.10 + 0.25 * vSeed.z), abs(d.y) * (1.45 - 0.25 * vSeed.w));
          float jag = 0.16 * sin(ang * 4.0 + vSeed.x * 6.28) + 0.09 * cos(ang * 7.0 + vSeed.y * 6.28);
          float al = (1.0 - smoothstep(0.76, 0.88, boxD + jag)) * vAlpha;
          if (al < 0.02) discard;
          vec3 paper = vec3(0.92, 0.89, 0.84);
          vec3 front = mix(texture2D(uTexA, vSrcUv).rgb, paper, 0.35);
          vec3 c = gl_FrontFacing ? front : paper * 0.92;
          c *= 0.68 + 0.32 * abs(vFlip);
          gl_FragColor = vec4(c, al);
          #include <colorspace_fragment>
        }
      `,
    })
    this.shredMesh = new THREE.Mesh(shredInst, shredMat)
    this.shredMesh.frustumCulled = false
    this.shredMesh.renderOrder = 5
    this.tearScene.add(this.shredMesh)

    // 2. 3D SOLARI_FLAPS (Flush 16x9 split-flap board: ZERO checkerboard gaps, silky flip wave)
    const cols = 16
    const rows = 9
    const flapCount = cols * rows
    const tileGeo = new THREE.PlaneGeometry(1, 1)
    const solariInst = new THREE.InstancedBufferGeometry()
    solariInst.index = tileGeo.index
    solariInst.attributes.position = tileGeo.attributes.position
    solariInst.attributes.uv = tileGeo.attributes.uv
    const aTile = new Float32Array(flapCount * 2)
    const aDelay = new Float32Array(flapCount)
    let ti = 0
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        aTile[ti * 2] = c
        aTile[ti * 2 + 1] = r
        aDelay[ti] = (c / (cols - 1)) * 0.34 + ((rows - 1 - r) / (rows - 1)) * 0.18
        ti++
      }
    }
    solariInst.setAttribute('aTile', new THREE.InstancedBufferAttribute(aTile, 2))
    solariInst.setAttribute('aDelay', new THREE.InstancedBufferAttribute(aDelay, 1))
    solariInst.instanceCount = flapCount
    this.solariUniforms = {
      uTexA: { value: this.texA },
      uTexB: { value: this.texB },
      uProgress: { value: 0 },
      uAspect: { value: this.aspect },
    }
    const solariMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      toneMapped: false,
      uniforms: this.solariUniforms,
      vertexShader: /* glsl */ `
        attribute vec2 aTile;
        attribute float aDelay;
        uniform float uProgress;
        uniform float uAspect;
        varying vec2 vCellUv;
        varying vec2 vTile;
        varying float vAngle;
        varying float vActive;

        float smoother(float x) {
          x = clamp(x, 0.0, 1.0);
          return x * x * x * (x * (x * 6.0 - 15.0) + 10.0);
        }

        void main() {
          float cols = 16.0;
          float rows = 9.0;
          float q = smoother((uProgress - aDelay) / 0.46);
          float angle = q * 3.14159265;
          vAngle = angle;
          vTile = aTile;
          vCellUv = uv;
          vActive = sin(angle);

          float viewH = ${VIEW_H.toFixed(5)};
          float viewW = viewH * uAspect;
          float cellW = viewW / cols;
          float cellH = viewH / rows;

          float margin = 1.0 - 0.015 * vActive;
          float px = position.x * cellW * margin;
          float py = position.y * cellH * margin;

          float ca = cos(angle);
          float sa = sin(angle);
          float ry = py * ca;
          float rz = py * sa;

          float cx = ((aTile.x + 0.5) / cols - 0.5) * viewW;
          float cy = ((aTile.y + 0.5) / rows - 0.5) * viewH;
          vec3 world = vec3(cx + px, cy + ry, rz);
          gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTexA, uTexB;
        varying vec2 vCellUv;
        varying vec2 vTile;
        varying float vAngle;
        varying float vActive;
        void main() {
          float cols = 16.0;
          float rows = 9.0;
          float showB = step(1.5707963, vAngle);
          vec2 localUv = showB > 0.5 ? vec2(vCellUv.x, 1.0 - vCellUv.y) : vCellUv;
          vec2 globalUv = (vTile + localUv) / vec2(cols, rows);
          vec3 colA = texture2D(uTexA, globalUv).rgb;
          vec3 colB = texture2D(uTexB, globalUv).rgb;
          vec3 c = showB > 0.5 ? colB : colA;

          float hingeLine = exp(-abs(vCellUv.y - 0.5) * 90.0) * vActive * 0.25;
          float rim = exp(-min(min(vCellUv.x, 1.0 - vCellUv.x), min(vCellUv.y, 1.0 - vCellUv.y)) * 45.0) * vActive * 0.14;
          c *= 0.80 + 0.20 * abs(cos(vAngle));
          c *= 1.0 - hingeLine - rim;
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }
      `,
    })
    this.solariMesh = new THREE.Mesh(solariInst, solariMat)
    this.solariMesh.frustumCulled = false
    this.solariScene.add(this.solariMesh)

    // 3. 3D ORIGAMI_FOLD Scene (symmetrical upper-corner creases -> boat hull over Ocean B)
    this.foldBgMat = makeBgPlane(this.texB, this.foldScene)
    this.foldGeo = new THREE.PlaneGeometry(1, 1, this.foldGridCols, this.foldGridRows)
    this.foldBasePos = new Float32Array(this.foldGeo.attributes.position.array)
    this.foldMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      transparent: true,
      toneMapped: false,
      uniforms: {
        uTexA: { value: this.texA },
        uFoldAmt: { value: 0 },
        uOpacity: { value: 1 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vNormalV;
        void main() {
          vUv = uv;
          vNormalV = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTexA;
        uniform float uFoldAmt;
        uniform float uOpacity;
        varying vec2 vUv;
        varying vec3 vNormalV;
        void main() {
          vec3 n = normalize(vNormalV);
          float lit = 0.78 + 0.26 * max(dot(n, normalize(vec3(-0.35, 0.55, 0.75))), 0.0);
          vec3 front = texture2D(uTexA, vUv).rgb * mix(1.0, lit, uFoldAmt);
          vec3 back = vec3(0.95, 0.94, 0.91) * (0.76 + 0.28 * max(dot(-n, normalize(vec3(-0.3, 0.5, 0.8))), 0.0));
          vec3 c = gl_FrontFacing ? front : back;
          // Crisp origami fold crease shading toward clean white paper
          c = mix(c, vec3(0.94, 0.94, 0.93), uFoldAmt * 0.52);
          gl_FragColor = vec4(c, uOpacity);
          #include <colorspace_fragment>
        }
      `,
    })
    this.foldMesh = new THREE.Mesh(this.foldGeo, this.foldMat)
    this.foldMesh.frustumCulled = false
    this.foldScene.add(this.foldMesh)

    // 4. 3D PAPER_SLAM Scene
    this.slamBgMat = makeBgPlane(this.texA, this.slamScene)
    this.slamCardMat = new THREE.ShaderMaterial({
      toneMapped: false,
      uniforms: {
        uTexB: { value: this.texB },
        uAspect: { value: this.aspect },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTexB;
        varying vec2 vUv;
        void main() {
          vec3 c = texture2D(uTexB, vUv).rgb;
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }
      `,
    })
    this.slamCardMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.slamCardMat)
    this.slamCardMesh.frustumCulled = false
    this.slamScene.add(this.slamCardMesh)

    // 5. 3D SHATTER_PORTAL Scene (0 -> 1: 480 tumbling geometric shard tiles exploding smoothly toward lens over Scene B)
    this.shatterBgMat = makeBgPlane(this.texB, this.shatterScene)
    const sCols = 24
    const sRows = 14
    const shardCount = sCols * sRows
    const shardBase = new THREE.PlaneGeometry(1, 1)
    const shardInst = new THREE.InstancedBufferGeometry()
    shardInst.index = shardBase.index
    shardInst.attributes.position = shardBase.attributes.position
    shardInst.attributes.uv = shardBase.attributes.uv
    const aShardTile = new Float32Array(shardCount * 2)
    const aShardSeed = new Float32Array(shardCount * 4)
    let si = 0
    for (let r = 0; r < sRows; r++) {
      for (let c = 0; c < sCols; c++) {
        aShardTile[si * 2] = c
        aShardTile[si * 2 + 1] = r
        const h = (k: number) => {
          let x = Math.imul((si + 17) * 747796405 ^ (k * 2891336453), 0x45d9f3b)
          x = Math.imul(x ^ (x >>> 16), 0x45d9f3b)
          return ((x ^ (x >>> 16)) >>> 0) / 4294967296
        }
        aShardSeed[si * 4] = h(1)
        aShardSeed[si * 4 + 1] = h(2)
        aShardSeed[si * 4 + 2] = h(3)
        aShardSeed[si * 4 + 3] = h(4)
        si++
      }
    }
    shardInst.setAttribute('aTile', new THREE.InstancedBufferAttribute(aShardTile, 2))
    shardInst.setAttribute('aSeed', new THREE.InstancedBufferAttribute(aShardSeed, 4))
    shardInst.instanceCount = shardCount
    this.shatterUniforms = {
      uTexA: { value: this.texA },
      uProgress: { value: 0 },
      uAspect: { value: this.aspect },
    }
    const shatterMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      transparent: true,
      toneMapped: false,
      uniforms: this.shatterUniforms,
      vertexShader: /* glsl */ `
        attribute vec2 aTile;
        attribute vec4 aSeed;
        uniform float uProgress;
        uniform float uAspect;
        varying vec2 vGlobalUv;
        varying vec2 vCellUv;
        varying vec4 vSeed;
        varying float vAlpha;
        varying float vTilt;

        float smoother(float x) {
          x = clamp(x, 0.0, 1.0);
          return x * x * x * (x * (x * 6.0 - 15.0) + 10.0);
        }

        void main() {
          float cols = 24.0;
          float rows = 14.0;
          vCellUv = uv;
          vSeed = aSeed;
          vGlobalUv = (aTile + uv) / vec2(cols, rows);

          vec2 cellCenterNorm = (aTile + 0.5) / vec2(cols, rows) - 0.5;
          float radial = length(cellCenterNorm);
          float delay = clamp(0.45 * (1.0 - radial * 1.15) + aSeed.x * 0.16, 0.0, 0.48);
          float q = smoother((uProgress - delay) / 0.52);

          vAlpha = 1.0 - smoothstep(0.68, 0.98, q);
          float viewH = ${VIEW_H.toFixed(5)};
          float viewW = viewH * uAspect;
          float cellW = viewW / cols;
          float cellH = viewH / rows;

          float rx = q * (2.6 + 3.8 * aSeed.y) * (aSeed.z > 0.5 ? 1.0 : -1.0);
          float ry = q * (2.1 + 3.2 * aSeed.w) * (aSeed.x > 0.5 ? 1.0 : -1.0);
          vTilt = abs(cos(rx) * cos(ry));

          float px = position.x * cellW * (1.0 + 0.02 * (1.0 - q));
          float py = position.y * cellH * (1.0 + 0.02 * (1.0 - q));

          float cx = cos(rx), sx = sin(rx);
          float cy = cos(ry), sy = sin(ry);
          vec3 p1 = vec3(px * cy, py * cx, -py * sx);
          vec3 p2 = vec3(p1.x + p1.z * sy, p1.y, p1.z * cy - px * sy);

          vec2 flyDir = normalize(cellCenterNorm + vec2(0.0001));
          float spread = pow(q, 1.4) * (0.45 + aSeed.y * 1.15);
          vec3 centerW = vec3(
            cellCenterNorm.x * viewW + flyDir.x * spread * 1.8,
            cellCenterNorm.y * viewH + flyDir.y * spread * 1.3 - q * q * 0.35,
            q * (1.4 + 0.9 * aSeed.w)
          );

          gl_Position = projectionMatrix * viewMatrix * vec4(centerW + p2, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTexA;
        varying vec2 vGlobalUv;
        varying vec2 vCellUv;
        varying vec4 vSeed;
        varying float vAlpha;
        varying float vTilt;
        void main() {
          if (vAlpha < 0.01) discard;
          vec3 tex = texture2D(uTexA, vGlobalUv).rgb;
          vec3 col = gl_FrontFacing ? tex : mix(tex, vec3(0.96, 0.92, 0.85), 0.55);
          col *= 0.65 + 0.35 * vTilt;
          gl_FragColor = vec4(col, vAlpha);
          #include <colorspace_fragment>
        }
      `,
    })
    this.shatterMesh = new THREE.Mesh(shardInst, shatterMat)
    this.shatterMesh.frustumCulled = false
    this.shatterScene.add(this.shatterMesh)
  }

  ensureSize(w: number, h: number) {
    if (this.canvasA.width !== w || this.canvasA.height !== h) {
      this.canvasA.width = this.canvasB.width = w
      this.canvasA.height = this.canvasB.height = h
      this.texA.dispose()
      this.texB.dispose()
      this.texA = new THREE.CanvasTexture(this.canvasA)
      this.texB = new THREE.CanvasTexture(this.canvasB)
      for (const tex of [this.texA, this.texB]) {
        tex.colorSpace = THREE.SRGBColorSpace
        tex.minFilter = tex.magFilter = THREE.LinearFilter
        tex.generateMipmaps = false
      }
      this.mat2D.uniforms.uTexA.value = this.texA
      this.mat2D.uniforms.uTexB.value = this.texB
      this.tearBgMat.uniforms.uTex.value = this.texB
      this.tearLeftMat.uniforms.uTexA.value = this.texA
      this.tearRightMat.uniforms.uTexA.value = this.texA
      this.shredUniforms.uTexA.value = this.texA
      this.solariUniforms.uTexA.value = this.texA
      this.solariUniforms.uTexB.value = this.texB
      this.foldBgMat.uniforms.uTex.value = this.texB
      this.foldMat.uniforms.uTexA.value = this.texA
      this.slamBgMat.uniforms.uTex.value = this.texA
      this.slamCardMat.uniforms.uTexB.value = this.texB
      this.shatterBgMat.uniforms.uTex.value = this.texB
      this.shatterUniforms.uTexA.value = this.texA
    }
    return { ctxA: this.canvasA.getContext('2d')!, ctxB: this.canvasB.getContext('2d')! }
  }

  private updatePaperTearGeometry(p: number) {
    const viewH = VIEW_H
    const viewW = viewH * this.aspect
    const zip = smoother(Math.min(1, Math.max(0, (p - 0.02) / 0.50)))
    const curl = smoother(Math.min(1, Math.max(0, (p - 0.06) / 0.76)))
    const openSpread = Math.pow(curl, 1.25) * (viewW * 0.78)

    const updateHalf = (geo: THREE.PlaneGeometry, base: Float32Array, side: -1 | 1) => {
      const pos = geo.attributes.position
      const uv = geo.attributes.uv
      const count = pos.count
      for (let i = 0; i < count; i++) {
        const bx = base[i * 3] + 0.5
        const by = base[i * 3 + 1]
        const uFrac = by + 0.5
        const tearX =
          Math.sin(by * 16.0) * 0.014 +
          Math.sin(by * 41.0) * 0.006 +
          Math.cos(by * 89.0) * 0.0025

        const fromTop = 1 - uFrac
        const unzipped = Math.max(0, Math.min(1, (zip - fromTop * 0.70) / 0.30))

        const u = side < 0 ? bx * (0.5 + tearX) : 0.5 + tearX + bx * (0.5 - tearX)
        uv.setXY(i, u, uFrac)

        const seamProximity = side < 0 ? bx : 1 - bx
        const curlAngle = unzipped * Math.pow(seamProximity, 1.55) * 1.48 * curl
        const swingX = side * unzipped * Math.pow(seamProximity, 1.05) * openSpread
        const liftZ = unzipped * Math.sin(curlAngle) * 0.55 + unzipped * Math.pow(seamProximity, 1.35) * 0.30 * curl
        const rollBackX = -side * (1 - Math.cos(curlAngle)) * 0.28 * openSpread

        const x = (u - 0.5) * viewW + swingX + rollBackX
        const y = by * viewH
        pos.setXYZ(i, x, y, liftZ)
      }
      pos.needsUpdate = true
      uv.needsUpdate = true
      geo.computeVertexNormals()
    }

    updateHalf(this.tearLeftGeo, this.tearBaseLeft, -1)
    updateHalf(this.tearRightGeo, this.tearBaseRight, 1)

    this.tearLeftMat.uniforms.uCurl.value = curl
    this.tearRightMat.uniforms.uCurl.value = curl
    this.tearBgMat.uniforms.uShadowX.value = 0.5
    this.tearBgMat.uniforms.uShadowDir.value = 0
    this.tearBgMat.uniforms.uShadowAmt.value = 0.42 * Math.sin(p * Math.PI)
    this.shredUniforms.uProgress.value = p
    this.shredUniforms.uAspect.value = this.aspect
  }

  private updateOrigamiFoldGeometry(p: number) {
    // 2-Stage 3D Origami Crease: folds diagonally inward from top-left/right into a sculpted triangle over Ocean B!
    const viewH = VIEW_H
    const viewW = viewH * this.aspect
    const f1 = smoother(Math.min(1, p / 0.52)) // symmetrical side flaps fold inward
    const f2 = smoother(Math.max(0, Math.min(1, (p - 0.34) / 0.50))) // triangular wing/keel tuck + pitch into depth

    const pos = this.foldGeo.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const nx = this.foldBasePos[i * 3] * 2 // -1..1
      const ny = this.foldBasePos[i * 3 + 1] * 2 // -1..1

      let outX = nx * (viewW * 0.5)
      let outY = ny * (viewH * 0.5)
      let outZ = 0

      // Stage 1: Left & right upper triangular wings fold symmetrically across diagonal creases toward center peak
      const dLeft = -(nx + 0.12 - ny * 0.72)
      const dRight = nx - 0.12 - ny * 0.72
      if (dLeft > 0) {
        const theta = f1 * Math.PI * 0.92
        const nX = 0.78
        const nY = -0.62
        const shift = dLeft * 0.85
        outX += nX * shift * (1 - Math.cos(theta))
        outY += nY * shift * (1 - Math.cos(theta))
        outZ += shift * Math.sin(theta) * 0.65
      } else if (dRight > 0) {
        const theta = f1 * Math.PI * 0.92
        const nX = -0.78
        const nY = -0.62
        const shift = dRight * 0.85
        outX += nX * shift * (1 - Math.cos(theta))
        outY += nY * shift * (1 - Math.cos(theta))
        outZ += shift * Math.sin(theta) * 0.65
      }

      // Stage 2: Lower cuff folds cleanly upward + compresses horizontally toward sculptural boat silhouette
      if (ny < -0.35) {
        const cuff = -0.35 - ny
        const ang2 = f2 * Math.PI * 0.88
        outY += cuff * (viewH * 0.35) * (1 - Math.cos(ang2))
        outZ += cuff * Math.sin(ang2) * 0.45
      }

      // Scale down and pitch gently forward onto the ocean horizon to match Scene 2 boat pose
      const shrink = 1 - f2 * 0.52
      outX *= shrink
      outY = outY * shrink - f2 * 0.08
      const pitch = f2 * 0.24
      const py = outY * Math.cos(pitch) - outZ * Math.sin(pitch)
      const pz = outY * Math.sin(pitch) + outZ * Math.cos(pitch)

      pos.setXYZ(i, outX, py, pz)
    }
    pos.needsUpdate = true
    this.foldGeo.computeVertexNormals()

    this.foldMat.uniforms.uFoldAmt.value = Math.min(1, f1 * 0.75 + f2 * 0.5)
    this.foldMat.uniforms.uOpacity.value = 1 - smoother((p - 0.78) / 0.22)
    this.foldBgMat.uniforms.uShadowDir.value = 1
    this.foldBgMat.uniforms.uShadowAmt.value = 0.24 * Math.sin(p * Math.PI)
  }

  composite(
    renderer: THREE.WebGLRenderer,
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    kind: TransitionKind,
    progress: number,
  ) {
    const aspect = w / Math.max(1, h)
    if (Math.abs(aspect - this.aspect) > 0.001) {
      this.aspect = aspect
      this.cam3D.aspect = aspect
      this.cam3D.updateProjectionMatrix()
    }
    this.texA.needsUpdate = this.texB.needsUpdate = true

    const p = Math.max(0, Math.min(1, progress))
    const tone = renderer.toneMapping
    renderer.toneMapping = THREE.NoToneMapping
    renderer.setScissorTest(false)

    try {
      if (kind === TransitionKind.SHATTER_PORTAL && p > 0.001 && p < 0.999) {
        this.shatterUniforms.uProgress.value = p
        this.shatterUniforms.uAspect.value = aspect
        renderer.render(this.shatterScene, this.cam3D)
      } else if (kind === TransitionKind.PAPER_TEAR && p > 0.001 && p < 0.999) {
        this.updatePaperTearGeometry(p)
        renderer.render(this.tearScene, this.cam3D)
      } else if (kind === TransitionKind.SOLARI_FLAPS && p > 0.001 && p < 0.999) {
        this.solariUniforms.uProgress.value = p
        this.solariUniforms.uAspect.value = aspect
        renderer.render(this.solariScene, this.cam3D)
      } else if (kind === TransitionKind.ORIGAMI_FOLD && p > 0.001 && p < 0.999) {
        this.updateOrigamiFoldGeometry(p)
        renderer.render(this.foldScene, this.cam3D)
      } else if (kind === TransitionKind.PAPER_SLAM && p > 0.001 && p < 0.999) {
        const drop = smoother(Math.min(1, p / 0.72))
        const dt = Math.max(0, p - 0.72) / 0.28
        const bounce = p > 0.72 ? Math.exp(-dt * 4.5) * Math.sin(dt * Math.PI * 2.2) * 0.032 : 0
        const viewH = VIEW_H
        const viewW = viewH * aspect
        const yOff = (1 - drop) * viewH * 1.12 + bounce
        this.slamCardMesh.scale.set(viewW, viewH, 1)
        this.slamCardMesh.position.set(0, yOff, (1 - drop) * 0.92 + Math.max(0, bounce) * 1.4)
        this.slamCardMesh.rotation.set((1 - drop) * -0.40, 0, (1 - drop) * 0.06)
        this.slamBgMat.uniforms.uShadowDir.value = 2
        this.slamBgMat.uniforms.uShadowY.value = Math.min(1, Math.max(0, yOff / viewH + 0.08))
        this.slamBgMat.uniforms.uShadowAmt.value = 0.42 * drop
        renderer.render(this.slamScene, this.cam3D)
      } else {
        this.mat2D.uniforms.uProgress.value = p
        this.mat2D.uniforms.uAspect.value = aspect
        this.mat2D.uniforms.uMode.value = kind
        renderer.render(this.quadScene, this.quadCam)
      }
      ctx.drawImage(renderer.domElement, 0, 0, w, h)
    } finally {
      renderer.toneMapping = tone
    }
  }

  dispose() {
    this.quad2D.geometry.dispose()
    this.mat2D.dispose()
    this.tearLeftGeo.dispose()
    this.tearRightGeo.dispose()
    this.tearLeftMat.dispose()
    this.tearRightMat.dispose()
    this.tearBgMat.dispose()
    this.shredMesh.geometry.dispose()
    ;(this.shredMesh.material as THREE.Material).dispose()
    this.solariMesh.geometry.dispose()
    ;(this.solariMesh.material as THREE.Material).dispose()
    this.foldGeo.dispose()
    this.foldMat.dispose()
    this.foldBgMat.dispose()
    this.slamCardMesh.geometry.dispose()
    this.slamCardMat.dispose()
    this.slamBgMat.dispose()
    this.shatterMesh.geometry.dispose()
    ;(this.shatterMesh.material as THREE.Material).dispose()
    this.shatterBgMat.dispose()
    this.texA.dispose()
    this.texB.dispose()
  }
}
