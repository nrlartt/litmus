import * as THREE from 'three'

/**
 * Editorial Dark-Cinema GLSL shaders for Wallet Portrait.
 * Inspired by "The Last Boring Slide" (Cy2d8Vn63CnzCtonA1LSah).
 */

export const CinematicLensShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uShock: { value: 0 },
    uVignette: { value: 0.36 },
    uGrain: { value: 0.012 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uShock;
    uniform float uVignette;
    uniform float uGrain;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);
      vec2 dir = dist > 0.0001 ? centered / dist : vec2(0.0);

      float warp = uShock * 0.022 * sin(dist * 11.0 - uShock * 8.0) * (1.0 - smoothstep(0.0, 0.78, dist));
      vec2 uvBase = clamp(vUv - dir * warp, 0.001, 0.999);

      // Zero chromatic aberration except during shock beats
      float ca = uShock * 0.018 * (dist * dist * 2.0);
      float r = texture2D(tDiffuse, clamp(uvBase + dir * ca, 0.001, 0.999)).r;
      float g = texture2D(tDiffuse, uvBase).g;
      float b = texture2D(tDiffuse, clamp(uvBase - dir * ca, 0.001, 0.999)).b;
      vec3 col = vec3(r, g, b);

      float n = (hash12(vUv * 920.0 + fract(uTime * 17.31) * 100.0) - 0.5) * uGrain;
      col += n * uVignette;

      float vig = smoothstep(1.02, 0.36, dist);
      col *= mix(1.0, 0.66 + 0.34 * vig, uVignette);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
}

const NOISE_GLSL = /* glsl */ `
  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  float noise3(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash31(i + vec3(0,0,0)), hash31(i + vec3(1,0,0)), f.x),
          mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x),
          mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y),
      f.z
    );
  }
  float fbm3(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise3(p);
      p = p * 2.04 + vec3(13.1, 7.7, 5.3);
      a *= 0.5;
    }
    return v;
  }
`

export function createNebulaDomeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uPaletteA: { value: new THREE.Color(0x090b18) },
      uPaletteB: { value: new THREE.Color(0x051c16) },
      uIntensity: { value: 0.38 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uPaletteA;
      uniform vec3 uPaletteB;
      uniform float uIntensity;
      varying vec3 vDir;
      ${NOISE_GLSL}
      void main() {
        vec3 p = vDir * 2.6 + vec3(uTime * 0.018, -uTime * 0.012, uTime * 0.015);
        float n1 = fbm3(p);
        float n2 = fbm3(p * 1.85 + vec3(n1 * 1.3));
        float aurora = pow(max(0.0001, 1.0 - abs(vDir.y * 2.2 - (n1 - 0.5) * 1.1)), 3.5);
        vec3 base = vec3(0.008, 0.010, 0.016);
        vec3 neb = mix(uPaletteA, uPaletteB, smoothstep(0.24, 0.78, n2));
        vec3 col = base + neb * (0.22 + 0.78 * aurora * n1) * uIntensity;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
}

export function createPlasmaCoreMaterial(
  colorInnerHex: number,
  colorOuterHex: number,
  intensity = 0.95,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uInner: { value: new THREE.Color(colorInnerHex) },
      uOuter: { value: new THREE.Color(colorOuterHex) },
      uIntensity: { value: intensity },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocal;
      void main() {
        vLocal = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uInner;
      uniform vec3 uOuter;
      uniform float uIntensity;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocal;
      ${NOISE_GLSL}
      void main() {
        float ndotv = clamp(dot(normalize(vNormalW), normalize(vViewDir)), 0.0, 1.0);
        float fresnel = pow(max(1.0 - ndotv, 0.0001), 3.0);
        float turb = fbm3(normalize(vLocal) * 3.8 + vec3(uTime * 0.35, -uTime * 0.25, uTime * 0.2));
        vec3 col = mix(uInner, uOuter, smoothstep(0.2, 0.8, turb * 0.65 + fresnel * 0.55));
        col *= (0.38 + 0.44 * turb + fresnel * 1.15) * uIntensity;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
}

export function createCloudSeaMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uShadow: { value: new THREE.Color(0x0a1122) },
      uMid: { value: new THREE.Color(0x163948) },
      uHighlight: { value: new THREE.Color(0x28e5a0) },
      uOpacity: { value: 0.78 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uShadow;
      uniform vec3 uMid;
      uniform vec3 uHighlight;
      uniform float uOpacity;
      varying vec2 vUv;
      ${NOISE_GLSL}
      void main() {
        vec2 p = (vUv - 0.5) * 5.2;
        float dist = length(vUv - 0.5);
        float edgeFade = smoothstep(0.5, 0.12, dist);
        float n = fbm3(vec3(p, uTime * 0.11));
        float wisps = smoothstep(0.28, 0.78, n);
        vec3 col = mix(uShadow, uMid, smoothstep(0.28, 0.58, n));
        col = mix(col, uHighlight, smoothstep(0.56, 0.86, n));
        float alpha = wisps * edgeFade * uOpacity;
        if (alpha < 0.008) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  })
}

/**
 * Animated 3D undulating dark-crimson wireframe ocean surface for Act 6 ("The Anchor").
 */
export function createOceanWaveMaterial(
  colorDeepHex = 0x260812,
  colorCrestHex = 0xff3b30,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    wireframe: true,
    uniforms: {
      uTime: { value: 0 },
      uColorDeep: { value: new THREE.Color(colorDeepHex) },
      uColorCrest: { value: new THREE.Color(colorCrestHex) },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying float vWave;
      varying float vDist;
      void main() {
        vec3 pos = position;
        float w1 = sin(pos.x * 0.22 + uTime * 1.4) * cos(pos.z * 0.18 - uTime * 1.1) * 1.25;
        float w2 = sin((pos.x + pos.z) * 0.38 - uTime * 1.9) * 0.45;
        pos.y += w1 + w2;
        vWave = clamp((w1 + w2 + 1.4) / 2.8, 0.0, 1.0);
        vDist = length(pos.xz);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColorDeep;
      uniform vec3 uColorCrest;
      varying float vWave;
      varying float vDist;
      void main() {
        float w = clamp(vWave, 0.0001, 1.0);
        float fade = exp(-vDist * 0.020);
        vec3 col = mix(uColorDeep, uColorCrest, pow(w, 1.45));
        float alpha = (0.38 + 0.62 * w) * fade;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  })
}

export function createEnergyBeamMaterial(colorAHex: number, colorBHex: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 1 },
      uColorA: { value: new THREE.Color(colorAHex) },
      uColorB: { value: new THREE.Color(colorBHex) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uProgress;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        if (vUv.x > uProgress) discard;
        float dh = (uProgress - vUv.x) * 14.0;
        float head = exp(-(dh * dh));
        float pulse = 0.62 + 0.38 * sin(vUv.x * 28.0 - uTime * 7.5);
        float core = abs(dot(normalize(vNormalW), normalize(vViewDir)));
        vec3 col = mix(uColorA, uColorB, clamp(vUv.x * 0.65 + head * 0.55, 0.0, 1.0));
        col *= (0.78 + 0.38 * pulse + 0.95 * head) * (0.45 + 0.6 * core);
        float alpha = smoothstep(0.0, 0.04, vUv.x) * (0.9 + 0.1 * head);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  })
}

export function createSculptureMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uCore: { value: new THREE.Color(0x5522a8) },
      uWarmSpec: { value: new THREE.Color(0x00e599) },
      uCoolRim: { value: new THREE.Color(0x38bdf8) },
      uLightDir: { value: new THREE.Vector3(0.5, 0.75, 0.45).normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uCore;
      uniform vec3 uWarmSpec;
      uniform vec3 uCoolRim;
      uniform vec3 uLightDir;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        vec3 N = normalize(vNormalW);
        if (!gl_FrontFacing) N = -N;
        vec3 V = normalize(vViewDir);
        vec3 L = normalize(uLightDir);
        float diff = max(dot(N, L), 0.0);
        vec3 H = normalize(L + V);
        float spec = pow(max(dot(N, H), 0.0001), 54.0);
        float fresnel = pow(max(1.0 - max(dot(N, V), 0.0), 0.0001), 2.8);

        float ribU = smoothstep(0.86, 0.98, abs(sin(vUv.x * 220.0 * 3.14159)));
        float ribV = smoothstep(0.88, 0.99, abs(sin(vUv.y * 36.0 * 3.14159)));
        float dp = fract(vUv.x * 2.0 - uTime * 0.24) - 0.5;
        float pulse = exp(-(dp * dp) * 65.0);

        vec3 baseCol = mix(uCore, vec3(0.08, 0.05, 0.14), 0.42);
        vec3 col = baseCol * (0.28 + 0.85 * diff) + uWarmSpec * (spec * 0.82 + ribU * 0.14 + pulse * 0.52);
        col += mix(uWarmSpec, uCoolRim, 0.5) * fresnel * 0.86;
        col *= 1.0 - ribV * 0.18;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
}

/**
 * Architectural glass candlestick shader supporting BOTH Mesh and InstancedMesh!
 */
export function createCandleMaterial(colorHex: number, isGhost = false): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: !isGhost,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uIsGhost: { value: isGhost ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocal;
      void main() {
        vUv = uv;
        vLocal = position;
        vec4 localPos = vec4(position, 1.0);
        vec3 localNorm = normal;
        #ifdef USE_INSTANCING
          localPos = instanceMatrix * localPos;
          localNorm = mat3(instanceMatrix) * localNorm;
        #endif
        vec4 wp = modelMatrix * localPos;
        vNormalW = normalize(mat3(modelMatrix) * localNorm);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uIsGhost;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocal;
      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(vViewDir);
        float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float edge = pow(max(1.0 - ndotv, 0.0001), 2.3);

        float scan = 0.86 + 0.14 * sin(vLocal.y * 26.0 - uTime * 3.0);
        float vert = 0.42 + 0.58 * clamp(vLocal.y + 0.5, 0.0, 1.0);
        float flicker = uIsGhost > 0.5 ? (0.64 + 0.36 * sin(uTime * 8.0 + vLocal.y * 10.0)) : 1.0;

        vec3 core = uColor * (0.22 + 0.42 * vert) * scan;
        vec3 rim = uColor * edge * (uIsGhost > 0.5 ? 1.05 : 1.18);
        vec3 col = core + rim;

        float alpha = uIsGhost > 0.5
          ? clamp((0.14 + 0.56 * edge) * flicker, 0.08, 0.72)
          : clamp(0.86 + 0.14 * edge, 0.86, 1.0);

        gl_FragColor = vec4(col, alpha);
      }
    `,
  })
}

export function createWaveformMaterial(colorAHex: number, colorBHex: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color(colorAHex) },
      uColorB: { value: new THREE.Color(colorBHex) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying vec2 vUv;
      void main() {
        float scanX = fract(uTime * 0.28);
        float dist = abs(vUv.x - scanX);
        float wrapDist = min(dist, 1.0 - dist);
        float dw = wrapDist * 16.0;
        float head = exp(-(dw * dw));
        float trail = exp(-fract(scanX - vUv.x) * 4.5);
        vec3 col = mix(uColorA, uColorB, clamp(vUv.x + head * 0.6, 0.0, 1.0));
        col *= 0.42 + 0.55 * trail + 1.1 * head;
        float alpha = 0.42 + 0.58 * clamp(trail + head, 0.0, 1.0);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  })
}
