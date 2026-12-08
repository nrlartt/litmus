import * as THREE from 'three'

/**
 * Multi-biome photorealistic & procedural GLSL shaders for Wallet Portrait.
 * Covers Low-Earth-Orbit curved cloudscapes, 50/50 split-waterline underwater caustics,
 * golden-hour atmospheric skies, boiling solar granulation, and sunlit orbital ring-world skies.
 * Every pow() call is strictly guarded against <= 0 bases to prevent NaN propagation.
 */

const NOISE_GLSL = /* glsl */ `
  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  float noise2(vec2 x) {
    vec2 i = floor(x);
    vec2 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash12(i + vec2(0.0, 0.0)), hash12(i + vec2(1.0, 0.0)), f.x),
      mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }
  float fbm2(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 5; i++) {
      v += a * noise2(p);
      p = rot * p * 2.03 + vec2(17.1, 9.3);
      a *= 0.5;
    }
    return v;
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

/**
 * ACT 1: Full-screen Low-Earth-Orbit Curved Planet, Rayleigh Limb & Sunlit Cumulus Cloud Deck.
 */
export function createOrbitalEarthBackdropMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uClimb: { value: 1.0 },
      uAspect: { value: 16 / 9 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.999, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uClimb;
      uniform float uAspect;
      varying vec2 vUv;
      ${NOISE_GLSL}

      void main() {
        vec2 p = vec2((vUv.x - 0.5) * uAspect, vUv.y - 0.5);

        // Curved Earth sphere positioned below the viewport so its dramatic arc spans the frame
        float earthR = 2.15;
        vec2 earthC = vec2(0.12, -1.92 - (1.0 - uClimb) * 0.25);
        float d = length(p - earthC);
        float rimDist = d - earthR;

        // Deep space + crisp stars above limb
        vec3 spaceCol = vec3(0.008, 0.013, 0.028);
        vec2 starGrid = floor(vUv * vec2(520.0, 300.0));
        float starSeed = hash12(starGrid);
        if (starSeed > 0.9965 && rimDist > 0.01) {
          float tw = 0.65 + 0.35 * sin(uTime * 3.0 + starSeed * 90.0);
          spaceCol += vec3(0.85, 0.9, 1.0) * tw * smoothstep(0.01, 0.09, rimDist);
        }

        // Rayleigh atmospheric blue limb glow
        float atmoOuter = exp(-max(0.0, rimDist) * 18.0);
        vec3 atmoCol = mix(vec3(0.08, 0.32, 0.78), vec3(0.52, 0.80, 1.0), exp(-max(0.0, rimDist) * 42.0));

        if (rimDist > 0.0) {
          vec3 col = spaceCol + atmoCol * atmoOuter * 0.95;
          gl_FragColor = vec4(col, 1.0);
          return;
        }

        // Point on curved Earth sphere
        vec2 rel = (p - earthC) / earthR;
        float z = sqrt(max(0.0001, 1.0 - dot(rel, rel)));
        vec3 N = normalize(vec3(rel.x, rel.y, z));
        vec3 sunDir = normalize(vec3(0.55, 0.42, 0.72));
        float ndotl = clamp(dot(N, sunDir), 0.0, 1.0);
        float fresnel = pow(max(0.0001, 1.0 - z), 2.8);

        // Spherical cloud & ocean UV with slow orbital drift
        vec2 sphereUv = vec2(atan(N.x, N.z) * 2.6, asin(clamp(N.y, -1.0, 1.0)) * 3.2);
        sphereUv += vec2(uTime * 0.008, -uTime * 0.005);

        // Deep sapphire ocean + subtle landmass warmth
        float land = smoothstep(0.54, 0.62, fbm2(sphereUv * 1.4 + vec2(3.1, 7.4)));
        vec3 ocean = mix(vec3(0.015, 0.065, 0.18), vec3(0.05, 0.19, 0.42), ndotl);
        vec3 surface = mix(ocean, vec3(0.14, 0.16, 0.14) * (0.4 + 0.6 * ndotl), land * 0.45);

        // Sunlit volumetric cumulus cloud deck with 5-octave puff contrast & shadow offset
        vec2 cloudUv = sphereUv * 3.8;
        float cShadow = fbm2(cloudUv - vec2(0.045, 0.035));
        surface *= 1.0 - smoothstep(0.40, 0.72, cShadow) * 0.52;

        float cMain = fbm2(cloudUv);
        float cDetail = fbm2(cloudUv * 2.9 + vec2(uTime * 0.012, 0.0));
        float density = smoothstep(0.36, 0.72, cMain * 0.70 + cDetail * 0.36);

        // Directional cloud self-lighting (warm sunlit cream tops, deep slate-cobalt undersides)
        float cLight = fbm2(cloudUv + vec2(0.025, 0.022));
        float slope = clamp((cMain - cLight) * 4.8 + 0.54, 0.0, 1.0);
        vec3 cloudDark = vec3(0.18, 0.30, 0.48);
        vec3 cloudWarm = vec3(1.00, 0.95, 0.86);
        // Soft diagonal shadow cast across the cloud deck by the rising paper monolith
        vec2 shVec = p - vec2(-0.18, -0.34);
        float shProj = dot(shVec, normalize(vec2(-0.82, 0.56)));
        float shPerp = dot(shVec, normalize(vec2(0.56, 0.82)));
        float castBand = exp(-shProj * shProj * 320.0) * smoothstep(-0.35, 0.15, shPerp) * (1.0 - smoothstep(0.15, 0.85, shPerp));

        vec3 cloudCol = mix(cloudDark, cloudWarm, smoothstep(0.2, 0.85, slope) * (0.35 + 0.65 * ndotl));
        cloudCol *= 1.0 - castBand * 0.42;

        vec3 planet = mix(surface * (1.0 - castBand * 0.25), cloudCol, density * 0.95);
        // Atmospheric aerial scatter toward curved horizon
        planet = mix(planet, vec3(0.32, 0.62, 0.95), fresnel * 0.78);
        planet *= 0.25 + 0.85 * smoothstep(-0.15, 0.55, dot(N, sunDir));

        gl_FragColor = vec4(planet, 1.0);
      }
    `,
  })
}

/**
 * ACT 3: True 3D Split-Level Sunset Sky, Specular Ocean, Thin Refractive Meniscus & Underwater God-Rays.
 * Eliminates thick 2D neon bands in favor of an authentic optical camera-in-water cross-section!
 */
export function createSplitWaterlineMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uSnap: { value: 0 },
      uAspect: { value: 16 / 9 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.999, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uSnap;
      uniform float uAspect;
      varying vec2 vUv;
      ${NOISE_GLSL}

      void main() {
        float x = vUv.x;
        float y = vUv.y;

        // Natural gentle ocean swell at y ~ 0.62 (plenty of sky headroom above origami boat peak!)
        float swell = 0.011 * sin(x * 6.2 + uTime * 1.35)
                    + 0.005 * sin(x * 14.5 - uTime * 2.05)
                    + 0.0025 * cos(x * 29.0 + uTime * 1.6);
        float wl = 0.615 + swell;
        float horizon = 0.675;
        vec2 sunPos = vec2(0.435, 0.745);

        // 1. ABOVE WATERLINE: Dramatic moody golden-hour sky & specular dark-teal ocean swell
        if (y > wl + 0.0035) {
          if (y >= horizon) {
            float sy = clamp((y - horizon) / (1.0 - horizon), 0.0, 1.0);
            vec3 skyZen = vec3(0.09, 0.12, 0.17);
            vec3 skyMid = vec3(0.32, 0.36, 0.42);
            vec3 skyHor = vec3(0.94, 0.86, 0.70);
            vec3 sky = mix(skyHor, skyMid, smoothstep(0.0, 0.46, sy));
            sky = mix(sky, skyZen, smoothstep(0.36, 1.0, sy));

            // Perspective overcast storm cloud deck catching sunset undersides
            vec2 cUv = vec2((x - 0.5) * (2.6 / max(0.10, sy + 0.10)) + uTime * 0.014, sy * 5.2);
            float cl = fbm2(cUv);
            float cl2 = fbm2(cUv * 2.3 + vec2(4.1, 1.7));
            vec3 cloudDark = vec3(0.13, 0.15, 0.20);
            vec3 cloudGold = vec3(0.96, 0.80, 0.58);
            vec3 cloudTint = mix(cloudGold, cloudDark, smoothstep(0.05, 0.55, sy));
            sky = mix(sky, cloudTint, smoothstep(0.42, 0.78, cl * 0.7 + cl2 * 0.3) * 0.72);

            // Physical solar disc + Mie atmospheric scatter
            vec2 ds = vec2((x - sunPos.x) * uAspect, y - sunPos.y);
            float sunDist = length(ds);
            sky += vec3(1.0, 0.82, 0.50) * exp(-sunDist * 7.5) * 0.68;
            sky += vec3(1.0, 0.94, 0.80) * exp(-sunDist * 28.0) * 0.85;
            sky = mix(sky, vec3(1.0, 0.98, 0.92), smoothstep(0.025, 0.016, sunDist));
            gl_FragColor = vec4(sky, 1.0);
            return;
          } else {
            // Perspective ocean surface between front waterline and distant horizon
            float oy = clamp((horizon - y) / max(0.004, horizon - wl), 0.0, 1.0);
            float zPersp = 1.0 / max(0.06, oy);
            vec2 wUv = vec2((x - 0.5) * zPersp * 2.6, zPersp * 2.2 - uTime * 1.15);
            float wn = fbm2(wUv);
            float wn2 = fbm2(wUv * 2.7 + vec2(uTime * 0.4, 0.0));
            vec3 seaBase = mix(vec3(0.14, 0.21, 0.25), vec3(0.04, 0.10, 0.14), oy);
            float sunTrack = exp(-abs(x - sunPos.x) * (12.0 - oy * 6.5));
            float spec = smoothstep(0.48, 0.78, wn * 0.6 + wn2 * 0.4) * sunTrack;
            vec3 sea = seaBase + vec3(1.0, 0.88, 0.62) * spec * 1.35;
            sea += vec3(0.55, 0.68, 0.72) * smoothstep(0.60, 0.84, wn) * 0.20;
            gl_FragColor = vec4(sea, 1.0);
            return;
          }
        }

        // 2. RAZOR-THIN NATURAL REFRACTIVE MENISCUS LINE (only 0.007 tall — never a thick cartoon tube!)
        if (y >= wl - 0.0035) {
          float m = (y - (wl - 0.0035)) / 0.007;
          float rip = fbm2(vec2(x * 38.0 + uTime * 0.8, m * 4.0));
          vec3 lip = mix(vec3(0.12, 0.46, 0.44), vec3(0.78, 0.94, 0.90), sin(m * 3.14159) * (0.65 + 0.35 * rip));
          gl_FragColor = vec4(lip, 1.0);
          return;
        }

        // 3. UNDERWATER VOLUME: Beer-Lambert emerald-teal light absorption + soft organic FBM sunbeams
        float depth = clamp((wl - 0.0035 - y) / max(0.01, wl - 0.0035), 0.0, 1.0);
        vec3 shallowCol = vec3(0.13, 0.54, 0.49);
        vec3 midCol = vec3(0.05, 0.33, 0.31);
        vec3 deepCol = vec3(0.018, 0.14, 0.15);
        vec3 water = mix(shallowCol, midCol, smoothstep(0.0, 0.52, depth));
        water = mix(water, deepCol, smoothstep(0.42, 1.0, depth));

        // Soft FBM-modulated volumetric god-rays (organic dappled curtains, never uniform laser stripes!)
        vec2 rayVec = vUv - vec2(sunPos.x, wl + 0.24);
        float rayAng = atan(rayVec.x * uAspect, -rayVec.y);
        float curtain1 = fbm2(vec2(rayAng * 6.5 + uTime * 0.18, depth * 1.2));
        float curtain2 = fbm2(vec2(rayAng * 14.0 - uTime * 0.24, depth * 1.8 + 3.1));
        float shafts = smoothstep(0.36, 0.78, curtain1 * 0.65 + curtain2 * 0.35);
        float shaftAtten = (1.0 - depth * 0.80) * exp(-abs(x - 0.48) * 1.25);
        water += vec3(0.32, 0.84, 0.74) * shafts * shaftAtten * 0.38;

        // 4. PERSPECTIVE SANDY SEABED WITH VORONOI CAUSTICS, ROCK BOULDERS & SWAYING SEAGRASS
        float floorHorizon = 0.44;
        if (y < floorHorizon) {
          float fy = clamp((floorHorizon - y) / floorHorizon, 0.0, 1.0);
          float fz = 1.0 / max(0.08, fy + 0.06);
          vec2 floorUv = vec2((x - 0.5) * fz * 3.6, fz * 2.8 + uTime * 0.05);

          float sandRipple = 0.5 + 0.5 * sin(floorUv.y * 9.0 + fbm2(floorUv * 2.0) * 3.5);
          float sandTex = fbm2(floorUv * 3.2);

          // Organic multi-wave refractive caustic web
          vec2 cUv1 = floorUv * 1.65 + vec2(uTime * 0.28, -uTime * 0.21);
          vec2 cUv2 = floorUv * 2.15 - vec2(uTime * 0.19, uTime * 0.26);
          float w1 = abs(fbm2(cUv1) - 0.5);
          float w2 = abs(fbm2(cUv2) - 0.5);
          float caustic = pow(max(0.0001, 1.0 - clamp((w1 + w2) * 3.2, 0.0, 1.0)), 3.2);

          vec3 sandCol = vec3(0.06, 0.38, 0.34) * (0.72 + 0.28 * sandTex + 0.12 * sandRipple);
          sandCol += vec3(0.45, 0.96, 0.84) * caustic * 0.58 * fy;

          // Natural submerged rock outcrops
          float rockField = fbm2(floorUv * 0.72 + vec2(9.4, 3.8));
          if (rockField > 0.62) {
            float rockShade = fbm2(floorUv * 4.5);
            vec3 rockCol = vec3(0.025, 0.13, 0.13) * (0.65 + 0.7 * rockShade);
            rockCol += vec3(0.25, 0.70, 0.62) * caustic * 0.25;
            sandCol = mix(sandCol, rockCol, smoothstep(0.62, 0.70, rockField));
          }

          // Clusters of swaying underwater seagrass
          float clump = fbm2(vec2(x * 12.0, 2.5));
          if (clump > 0.48) {
            float gx = x * 82.0 + sin(y * 22.0 + uTime * 2.1) * 0.75;
            float bid = floor(gx);
            float bh = (0.04 + hash12(vec2(bid, 7.3)) * 0.14) * fy * smoothstep(0.48, 0.68, clump);
            if (hash12(vec2(bid, 2.9)) > 0.45 && y < bh) {
              float taper = 1.0 - y / max(bh, 0.001);
              float blade = smoothstep(0.42 * taper + 0.06, 0.05, abs(fract(gx) - 0.5));
              vec3 kelpCol = mix(vec3(0.02, 0.18, 0.11), vec3(0.10, 0.42, 0.24), y / max(bh, 0.001));
              sandCol = mix(sandCol, kelpCol, blade * 0.88);
            }
          }

          // Smooth Beer-Lambert distance fog into deep turquoise horizon
          water = mix(water, sandCol, smoothstep(0.0, 0.42, fy));
        }

        // Chain-snap underwater shockwave ring!
        if (uSnap > 0.001 && uSnap < 0.99) {
          vec2 sc = vec2((x - 0.54) * uAspect, y - 0.42);
          float sd = length(sc);
          float dr = (sd - uSnap * 0.68) * 20.0;
          float ring = exp(-(dr * dr));
          float flash = exp(-sd * 7.5) * exp(-uSnap * 5.5);
          water += vec3(0.48, 1.0, 0.92) * (ring * (1.0 - uSnap) * 1.35 + flash * 1.5);
        }

        gl_FragColor = vec4(water, 1.0);
      }
    `,
  })
}

/**
 * ACT 3: Translucent Backlit Folded Paper-Fiber & Faint Chart-Grid Shader for the Origami Boat!
 */
export function createOrigamiPaperMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying vec3 vLocal;
      void main() {
        vLocal = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying vec3 vLocal;
      ${NOISE_GLSL}
      void main() {
        vec3 N = normalize(vNormalW);
        if (!gl_FrontFacing) N = -N;
        vec3 sunDir = normalize(vec3(-0.45, 0.52, -0.72));
        float diff = max(dot(N, sunDir), 0.0);
        float backLit = max(dot(-N, sunDir), 0.0);

        // Subtle paper grain + faint printed corporate chart gridlines & bar silhouettes on the folded sheet!
        float fiber = fbm2(vLocal.xy * 18.0) * 0.06 + noise2(vLocal.xy * 95.0) * 0.03;
        float gridX = smoothstep(0.025, 0.0, abs(fract(vLocal.x * 2.8) - 0.5) - 0.47);
        float gridY = smoothstep(0.025, 0.0, abs(fract(vLocal.y * 3.2) - 0.5) - 0.47);
        float chartBars = step(0.35, fract(vLocal.x * 3.4)) * step(vLocal.y, 0.35 + 0.25 * sin(floor(vLocal.x * 3.4)));

        vec3 paperBase = vec3(0.91, 0.89, 0.85) + fiber * 0.7;
        paperBase = mix(paperBase, vec3(0.72, 0.76, 0.81), clamp(gridX + gridY, 0.0, 1.0) * 0.34);
        paperBase = mix(paperBase, vec3(0.74, 0.78, 0.83), chartBars * 0.22);

        // Crisp matte paper facet contrast so fold edges read sharply without bloom washout
        vec3 lit = paperBase * (vec3(0.56, 0.64, 0.70) * 0.82 + vec3(1.0, 0.94, 0.82) * diff * 0.38);
        lit += paperBase * vec3(0.95, 0.86, 0.68) * backLit * 0.18;

        // Natural waterline submergence shading on the lower keel
        float submerge = smoothstep(0.76, 0.54, vWorldPos.y);
        lit = mix(lit, lit * vec3(0.26, 0.74, 0.70), submerge * 0.82);

        gl_FragColor = vec4(clamp(lit, 0.0, 0.92), 1.0);
      }
    `,
  })
}

/**
 * ACT 4: 8-Octave Ridged FBM Displaced Mountain Range Shader (replaces low-poly pyramid cones!).
 */
export function createRidgedMountainMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      varying float vElev;
      ${NOISE_GLSL}

      float ridgedHeight(vec2 p) {
        float amp = 1.0;
        float freq = 0.042;
        float sum = 0.0;
        for (int i = 0; i < 6; i++) {
          float n = noise2(p * freq + vec2(float(i) * 3.7, float(i) * 5.1));
          float ridge = 1.0 - abs(n * 2.0 - 1.0);
          ridge = ridge * ridge;
          sum += ridge * amp;
          freq *= 2.08;
          amp *= 0.48;
        }
        float backProfile = smoothstep(-44.0, -68.0, p.y);
        float valleyNotch = 1.0 - 0.32 * exp(-pow((p.x - 3.0) * 0.055, 2.0));
        return sum * 16.5 * backProfile * valleyNotch;
      }

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float h = ridgedHeight(wp.xz);
        float hx = ridgedHeight(wp.xz + vec2(0.8, 0.0));
        float hz = ridgedHeight(wp.xz + vec2(0.0, 0.8));
        vNormalW = normalize(vec3(h - hx, 0.8, h - hz));
        wp.y += h;
        vElev = h;
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      varying float vElev;
      ${NOISE_GLSL}
      void main() {
        vec3 N = normalize(vNormalW);
        vec3 sunDir = normalize(vec3(-0.62, 0.55, 0.56));
        float ndotl = clamp(dot(N, sunDir), 0.0, 1.0);

        float contour = smoothstep(0.09, 0.0, abs(fract(vElev * 0.72) - 0.5) - 0.43);

        vec3 shadowSlope = vec3(0.62, 0.68, 0.76);
        vec3 sunlitLimestone = vec3(0.98, 0.95, 0.89);
        vec3 col = mix(shadowSlope, sunlitLimestone, 0.24 + 0.76 * ndotl);
        col *= 1.0 - contour * 0.18;

        float dist = length(vWorldPos - cameraPosition);
        vec3 hazeCol = vec3(0.90, 0.86, 0.78);
        col = mix(col, hazeCol, clamp(1.0 - exp(-max(0.0, dist - 75.0) * 0.008), 0.0, 0.42));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
}

/**
 * ACT 4: World-Space fwidth() Anti-Aliased Architectural Building & Skyscraper Shader!
 * - Zero UV stretching on tall skyscrapers (windows are computed in real world meters!)
 * - Clean gravel/concrete rooftops with parapet trim (NEVER windows on roofs!)
 * - Smooth ground & monolith ambient occlusion (no sawtooth shadow-map aliasing!)
 */
export function createDaylightCityBuildingMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      varying vec3 vLocal;
      varying vec3 vInstCol;
      void main() {
        vLocal = position;
        vec4 lp = vec4(position, 1.0);
        vec3 ln = normal;
        vInstCol = vec3(0.94, 0.92, 0.88);
        #ifdef USE_INSTANCING
          lp = instanceMatrix * lp;
          ln = mat3(instanceMatrix) * ln;
        #endif
        #ifdef USE_INSTANCING_COLOR
          vInstCol = instanceColor;
        #endif
        vec4 wp = modelMatrix * lp;
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * ln);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      varying vec3 vLocal;
      varying vec3 vInstCol;
      ${NOISE_GLSL}
      void main() {
        vec3 N = normalize(vNormalW);
        vec3 sunDir = normalize(vec3(-0.62, 0.65, 0.44));
        float ndotl = max(dot(N, sunDir), 0.0);
        float hemi = 0.5 + 0.5 * N.y;

        vec3 wallColor = vInstCol;

        if (abs(N.y) > 0.72) {
          // ROOFTOP: Clean sunlit architectural gravel/concrete + perimeter parapet rim (NO WINDOWS!)
          float rim = max(abs(vLocal.x), abs(vLocal.z));
          float gravel = noise2(vWorldPos.xz * 18.0) * 0.06;
          wallColor = vInstCol * (0.88 + gravel);
          if (rim > 0.43) wallColor *= 1.06;
        } else {
          // VERTICAL WALLS: True metric world-space window grid with fwidth() anti-aliasing!
          float horizCoord = abs(N.x) > 0.5 ? vWorldPos.z : vWorldPos.x;
          vec2 winUv = vec2(horizCoord / 0.46, vWorldPos.y / 0.44);
          vec2 fw = fwidth(winUv);
          float lodFade = 1.0 - smoothstep(0.22, 0.65, max(fw.x, fw.y));

          if (lodFade > 0.01 && vWorldPos.y > 0.28) {
            vec2 f = fract(winUv);
            float wx = smoothstep(0.20, 0.20 + fw.x + 0.02, f.x) * (1.0 - smoothstep(0.76 - fw.x - 0.02, 0.76, f.x));
            float wy = smoothstep(0.24, 0.24 + fw.y + 0.02, f.y) * (1.0 - smoothstep(0.78 - fw.y - 0.02, 0.78, f.y));
            float winMask = wx * wy * lodFade;

            vec2 cell = floor(winUv);
            float shadeVar = 0.85 + 0.30 * hash12(cell);
            vec3 glassCol = vec3(0.32, 0.36, 0.40) * shadeVar;
            wallColor = mix(wallColor, glassCol, winMask * 0.78);
          }
        }

        // Ground bounce + analytical soft shadow cast by Monolith #30 at (4.2, -12.5) toward +X/-Z!
        float ao = 0.68 + 0.32 * smoothstep(0.0, 2.2, vWorldPos.y);
        vec2 relMono = vWorldPos.xz - vec2(5.8, -13.5);
        float monoShadow = 1.0 - 0.48 * exp(-dot(relMono * vec2(0.14, 0.22), relMono * vec2(0.14, 0.22))) * step(4.2, vWorldPos.x);

        vec3 sunLight = vec3(1.02, 0.94, 0.82) * ndotl * 0.88 * monoShadow;
        vec3 ambLight = mix(vec3(0.68, 0.63, 0.58), vec3(0.78, 0.84, 0.92), hemi) * 0.56 * ao;
        vec3 col = wallColor * (ambLight + sunLight);

        // Warm golden-hour distance haze
        float dist = length(vWorldPos - cameraPosition);
        col = mix(col, vec3(0.90, 0.85, 0.76), clamp(1.0 - exp(-max(0.0, dist - 28.0) * 0.013), 0.0, 0.84));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
}

/**
 * ACT 4: Warm Golden-Hour Architectural Daylight Sky (matching 05-domino-30.jpg).
 */
export function createDaylightSkyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.999, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      ${NOISE_GLSL}
      void main() {
        float y = clamp(vUv.y, 0.0, 1.0);
        vec3 zenith = vec3(0.46, 0.62, 0.80);
        vec3 midSky = vec3(0.76, 0.81, 0.84);
        vec3 horizon = vec3(0.95, 0.88, 0.78);
        vec3 col = mix(horizon, midSky, smoothstep(0.18, 0.64, y));
        col = mix(col, zenith, smoothstep(0.54, 1.0, y));
        // Subtle sunlit diagonal cirrus wisps in the upper blue sky
        float cirrus = fbm2(vec2(vUv.x * 3.8 + vUv.y * 1.6, vUv.y * 11.0));
        col = mix(col, vec3(0.98, 0.95, 0.90), smoothstep(0.52, 0.82, cirrus) * smoothstep(0.50, 0.92, y) * 0.34);
        // Warm afternoon sun wash from left
        float sunGlow = exp(-length(vUv - vec2(0.18, 0.76)) * 2.2);
        col += vec3(0.18, 0.12, 0.05) * sunGlow;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
}

/**
 * ACT 8: Churning 3D Solar Granulation Surface + Radial Corona Light Shafts (matching 06-select-all-sun.jpg).
 */
export function createSolarStarMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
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
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocal;
      ${NOISE_GLSL}
      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(vViewDir);
        float ndotv = clamp(dot(N, V), 0.0, 1.0);
        float limb = pow(max(0.0001, ndotv), 0.42);

        vec3 p = normalize(vLocal) * 4.6;
        float g1 = fbm3(p + vec3(uTime * 0.18, -uTime * 0.14, uTime * 0.11));
        float g2 = fbm3(p * 2.4 - vec3(uTime * 0.26, uTime * 0.19, -uTime * 0.15));
        float cells = clamp(g1 * 0.62 + g2 * 0.48, 0.0, 1.0);

        vec3 spot = vec3(0.24, 0.02, 0.002);
        vec3 orange = vec3(0.94, 0.28, 0.01);
        vec3 gold = vec3(1.0, 0.66, 0.10);
        vec3 hot = vec3(1.0, 0.94, 0.74);

        vec3 col = mix(spot, orange, smoothstep(0.16, 0.44, cells));
        col = mix(col, gold, smoothstep(0.42, 0.72, cells));
        col = mix(col, hot, smoothstep(0.72, 0.94, cells));
        col *= 0.42 + 0.60 * limb;
        gl_FragColor = vec4(col * 0.95, 1.0);
      }
    `,
  })
}

export function createCoronaRaysMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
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
      varying vec2 vUv;
      ${NOISE_GLSL}
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;
        float ang = atan(p.y, p.x);
        float rays = fbm2(vec2(ang * 4.5, r * 1.4 - uTime * 0.16));
        float fineRays = sin(ang * 38.0 + uTime * 0.4) * 0.5 + 0.5;
        float radial = exp(-r * 3.1) * smoothstep(1.0, 0.15, r);
        float intensity = radial * (0.55 + 0.55 * rays + 0.18 * fineRays);
        vec3 col = mix(vec3(0.95, 0.58, 0.18), vec3(1.0, 0.90, 0.65), exp(-r * 2.4));
        gl_FragColor = vec4(col * intensity * 1.05, intensity);
      }
    `,
  })
}

/**
 * ACT 10: Photorealistic Panoramic Orbital Ring-World Valley, Forested Cliffs, White Village,
 * Sparkling Turquoise Bay, Multi-Arch Bridge & Colossal White Lattice Arches (matching 08-not-decided-yet.jpg).
 */
export function createOasisSkyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uAspect: { value: 16 / 9 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.999, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uAspect;
      varying vec2 vUv;
      ${NOISE_GLSL}
      void main() {
        float x = vUv.x;
        float y = clamp(vUv.y, 0.0, 1.0);

        // 1. SKY: Crisp azure-cerulean gradient + sunlit cumulus + colossal Ring-World arches
        vec3 top = vec3(0.14, 0.37, 0.73);
        vec3 mid = vec3(0.38, 0.62, 0.89);
        vec3 hor = vec3(0.88, 0.93, 0.98);
        vec3 col = mix(hor, mid, smoothstep(0.36, 0.72, y));
        col = mix(col, top, smoothstep(0.65, 1.0, y));

        if (y > 0.44) {
          float archCurve = (y - 0.44) * (y - 0.44) * 0.085;
          float ax1 = 0.542 - archCurve;
          float w1 = 0.014 + (y - 0.44) * 0.011;
          if (abs(x - ax1) < w1) {
            float u = (x - (ax1 - w1)) / (2.0 * w1);
            float d1 = abs(sin(u * 3.14159 * 2.0 + y * 95.0));
            float d2 = abs(sin(u * 3.14159 * 2.0 - y * 95.0));
            float rails = smoothstep(0.11, 0.02, min(u, 1.0 - u));
            float lattice = smoothstep(0.14, 0.02, min(d1, d2)) * 0.85;
            float alpha = clamp(max(rails, lattice), 0.0, 1.0) * smoothstep(0.44, 0.56, y) * 0.90;
            col = mix(col, vec3(0.96, 0.98, 1.0), alpha);
          }
          float ax2 = 0.595 - archCurve * 0.68;
          float w2 = 0.008 + (y - 0.44) * 0.006;
          if (abs(x - ax2) < w2) {
            col = mix(col, vec3(0.98, 0.97, 0.94), 0.82 * smoothstep(0.44, 0.56, y));
          }
        }

        // Soft sunlit cumulus clouds
        float cn = fbm2(vec2(x * 4.4 + uTime * 0.008, y * 5.6));
        float cloud = smoothstep(0.48, 0.78, cn) * exp(-((y - 0.69) * (y - 0.69)) * 22.0);
        col = mix(col, vec3(0.99, 0.99, 1.0), cloud * 0.78);

        // Blazing sun disc above central bay pass
        vec2 ds = vec2((x - 0.485) * uAspect, y - 0.725);
        float sd = length(ds);
        col += vec3(1.0, 0.95, 0.82) * exp(-sd * 6.2) * 0.58;
        col = mix(col, vec3(1.0, 0.99, 0.95), smoothstep(0.034, 0.020, sd));

        // 2. DISTANT SNOW-CAPPED ALPINE MOUNTAINS
        float valleyDip = 0.50 + 0.50 * pow(abs(x - 0.52) * 2.0, 1.4);
        float alpineN = fbm2(vec2(x * 7.5 + 2.1, 1.4));
        float alpineH = 0.44 + valleyDip * (0.12 + 0.16 * alpineN);
        if (y < alpineH) {
          float slope = fbm2(vec2(x * 24.0, y * 24.0));
          float snow = smoothstep(alpineH - 0.08, alpineH - 0.01, y + (slope - 0.5) * 0.04);
          vec3 rockCol = vec3(0.46, 0.54, 0.66);
          vec3 snowCol = vec3(0.93, 0.95, 0.98);
          vec3 mtn = mix(rockCol, snowCol, snow);
          // Aerial perspective haze
          col = mix(mtn, vec3(0.76, 0.85, 0.95), 0.42);
        }

        // 3. LUSH FORESTED VALLEY WALLS & MEDITERRANEAN WHITE CLIFFSIDE VILLAGE
        float leftWall = clamp((0.44 - x) * 2.3, 0.0, 1.0);
        float rightWall = clamp((x - 0.56) * 2.25, 0.0, 1.0);
        float fbmCanopy = fbm2(vec2(x * 18.0, y * 18.0));
        float forestH = 0.39 + (pow(leftWall, 1.25) * 0.33 + pow(rightWall, 1.18) * 0.31) * (0.82 + 0.28 * fbmCanopy);

        if (y < forestH && y > 0.37) {
          float treeDetail = fbm2(vec2(x * 75.0, y * 75.0));
          float sunlit = smoothstep(0.38, 0.68, treeDetail) * (x < 0.5 ? 0.85 : 0.95);
          vec3 darkPine = vec3(0.16, 0.28, 0.13);
          vec3 oliveSun = vec3(0.38, 0.54, 0.22);
          vec3 forestCol = mix(darkPine, oliveSun, sunlit);

          // Cascading white Mediterranean village houses on right hillside (x: 0.62..0.90) & left terraced slope
          if ((x > 0.61 && x < 0.91 && y < forestH - 0.03 && y > 0.41) || (x < 0.16 && y < 0.50 && y > 0.39)) {
            vec2 cell = floor(vec2(x * 115.0, y * 85.0));
            vec2 fuv = fract(vec2(x * 115.0, y * 85.0));
            float hPick = hash12(cell);
            if (hPick > 0.56 && fuv.x > 0.12 && fuv.x < 0.88 && fuv.y > 0.10 && fuv.y < 0.86) {
              vec3 wall = fuv.y > 0.72 ? vec3(0.76, 0.48, 0.36) : vec3(0.95, 0.94, 0.91);
              // Tiny dark window dots
              if (fuv.y < 0.65 && abs(fuv.x - 0.5) < 0.14 && abs(fuv.y - 0.42) < 0.12) {
                wall = vec3(0.25, 0.28, 0.32);
              }
              forestCol = wall;
            }
          }

          // Silvery mountain waterfall on right cliff (x ~ 0.845)
          float wfX = 0.845 + (0.52 - y) * 0.14;
          if (y < 0.54 && y > 0.38 && abs(x - wfX) < 0.0055) {
            forestCol = mix(forestCol, vec3(0.94, 0.97, 1.0), 0.88);
          }

          col = mix(forestCol, vec3(0.68, 0.79, 0.90), clamp((1.0 - abs(x - 0.5) * 1.8) * 0.35, 0.0, 0.35));
        }

        // 4. SPARKLING TURQUOISE BAY WATER (y <= 0.40) + ISLAND + WHITE ARCH BRIDGE
        float shoreline = 0.40 - 0.02 * sin(x * 12.0);
        if (y <= shoreline) {
          float wy = clamp((shoreline - y) / shoreline, 0.0, 1.0);
          float wz = 1.0 / max(0.06, wy + 0.05);
          vec2 waterUv = vec2((x - 0.5) * wz * 3.8, wz * 3.2 - uTime * 0.45);
          float r1 = fbm2(waterUv * 2.4);
          float r2 = fbm2(waterUv * 6.2 + vec2(uTime * 0.3, 0.0));

          vec3 bayDeep = vec3(0.09, 0.41, 0.60);
          vec3 bayTurq = vec3(0.18, 0.59, 0.68);
          vec3 waterCol = mix(bayDeep, bayTurq, r1);

          // Dazzling sun-glint corridor beneath the sun (x ~ 0.485)
          float sunPath = exp(-abs(x - 0.49) * (9.0 - wy * 5.0));
          float glint = smoothstep(0.56, 0.80, r2) * sunPath;
          waterCol += vec3(0.98, 0.99, 1.0) * glint * 0.95;
          waterCol += vec3(0.80, 0.92, 0.97) * smoothstep(0.60, 0.80, r1) * 0.25;

          // Lush wooded island in right-center bay (x: 0.64..0.74, y: 0.31..0.39)
          vec2 islD = vec2((x - 0.69) / 0.052, (y - 0.335) / 0.048);
          float islN = fbm2(vec2(x * 60.0, y * 60.0));
          if (length(islD) < 1.0 + (islN - 0.5) * 0.35 && y > 0.31) {
            waterCol = mix(vec3(0.18, 0.31, 0.14), vec3(0.42, 0.56, 0.22), smoothstep(0.35, 0.68, islN));
          }

          // White multi-arch stone bridge spanning x: 0.73..0.95 at y ~ 0.305
          if (x > 0.73 && x < 0.96) {
            float brY = 0.308 - (x - 0.73) * 0.045;
            if (y < brY && y > brY - 0.032) {
              float archX = fract((x - 0.73) * 24.0) - 0.5;
              float archH = brY - 0.032 + sqrt(max(0.0, 0.16 - archX * archX)) * 0.048;
              if (y > archH || y > brY - 0.008) {
                waterCol = vec3(0.95, 0.96, 0.98);
              }
            }
          }

          col = waterCol;
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
}

export function createOasisWaterMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      ${NOISE_GLSL}
      void main() {
        vec2 wUv = vWorldPos.xz * 0.35 + vec2(uTime * 0.12, -uTime * 0.18);
        float r1 = fbm2(wUv * 2.2);
        float r2 = fbm2(wUv * 5.4 - vec2(uTime * 0.25, 0.0));
        vec3 deep = vec3(0.08, 0.38, 0.58);
        vec3 turq = vec3(0.14, 0.56, 0.66);
        vec3 col = mix(deep, turq, r1);
        // Sparkling sun glints down the center of the bay
        float sunCorridor = exp(-abs(vWorldPos.x + 1.0) * 0.09);
        float sparkle = smoothstep(0.62, 0.84, r2) * sunCorridor;
        col += vec3(0.95, 0.97, 1.0) * sparkle * 0.88;
        col += vec3(0.75, 0.88, 0.95) * smoothstep(0.58, 0.78, r1) * 0.24;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
}

export function createNebulaDomeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uPaletteA: { value: new THREE.Color(0x090b18) },
      uPaletteB: { value: new THREE.Color(0x051c16) },
      uIntensity: { value: 0.32 },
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
        vec3 p = vDir * 2.6 + vec3(uTime * 0.016, -uTime * 0.011, uTime * 0.014);
        float n1 = fbm3(p);
        float n2 = fbm3(p * 1.85 + vec3(n1 * 1.3));
        float aurora = pow(max(0.0001, 1.0 - abs(vDir.y * 2.2 - (n1 - 0.5) * 1.1)), 3.5);
        vec3 base = vec3(0.007, 0.009, 0.015);
        vec3 neb = mix(uPaletteA, uPaletteB, smoothstep(0.24, 0.78, n2));
        vec3 col = base + neb * (0.20 + 0.80 * aurora * n1) * uIntensity;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
}

export function createEnergyBeamMaterial(colorAHex: number, colorBHex: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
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
        float pulse = 0.72 + 0.28 * sin(vUv.x * 24.0 - uTime * 6.5);
        float core = abs(dot(normalize(vNormalW), normalize(vViewDir)));
        vec3 col = mix(uColorA, uColorB, clamp(vUv.x * 0.7 + head * 0.5, 0.0, 1.0));
        col *= (0.85 + 0.35 * pulse + 1.15 * head) * (0.48 + 0.62 * core);
        float alpha = smoothstep(0.0, 0.03, vUv.x) * (0.92 + 0.08 * head);
        gl_FragColor = vec4(col * 1.15, alpha);
      }
    `,
  })
}

export function createSculptureMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uCore: { value: new THREE.Color(0x4f22a6) },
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

        vec3 baseCol = mix(uCore, vec3(0.08, 0.05, 0.14), 0.40);
        vec3 col = baseCol * (0.30 + 0.85 * diff) + uWarmSpec * (spec * 0.85 + ribU * 0.14 + pulse * 0.52);
        col += mix(uWarmSpec, uCoolRim, 0.5) * fresnel * 0.88;
        col *= 1.0 - ribV * 0.18;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
}

export function createCandleMaterial(colorHex: number, isGhost = false): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: isGhost,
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
      varying vec3 vWorldPos;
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
        vWorldPos = wp.xyz;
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
      varying vec3 vWorldPos;
      varying vec3 vLocal;
      ${NOISE_GLSL}
      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(vViewDir);
        vec3 L = normalize(vec3(0.45, 0.82, 0.42));
        float diff = 0.35 + 0.65 * max(dot(N, L), 0.0);
        float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float fresnel = pow(max(1.0 - ndotv, 0.0001), 2.5);

        // Architectural glass skyscraper trading-floor windows on side faces!
        bool isTop = abs(N.y) > 0.75;
        vec2 winGrid = vec2(vUv.x * 6.0, (vWorldPos.y + 8.0) * 2.2);
        vec2 cell = floor(winGrid);
        vec2 f = fract(winGrid);
        float frame = step(0.14, f.x) * step(f.x, 0.86) * step(0.18, f.y) * step(f.y, 0.84);
        float roomSeed = hash12(cell + floor(vWorldPos.xz * 0.5));
        float roomLit = step(0.32, roomSeed) * (0.55 + 0.45 * sin(uTime * 1.5 + roomSeed * 30.0));

        // Glowing corner mullions
        float corner = smoothstep(0.42, 0.495, abs(vLocal.x)) * smoothstep(0.42, 0.495, abs(vLocal.z));
        float heightGrad = clamp((vWorldPos.y + 7.5) / 18.0, 0.0, 1.0);

        vec3 glassDark = uColor * 0.14 + vec3(0.02, 0.03, 0.05);
        vec3 winCol = mix(uColor, vec3(1.0, 0.98, 0.90), 0.38) * (0.85 + 0.65 * heightGrad);
        vec3 col = glassDark * diff;
        if (!isTop) {
          col = mix(col, winCol, frame * roomLit * 0.82);
        } else {
          col = uColor * 0.95;
        }
        col += uColor * (fresnel * 1.15 + corner * 1.35 + heightGrad * 0.24);

        // Atmospheric city depth haze
        float dist = length(cameraPosition - vWorldPos);
        col = mix(col, vec3(0.03, 0.05, 0.10), clamp(1.0 - exp(-dist * 0.014), 0.0, 0.82));

        float alpha = uIsGhost > 0.5 ? clamp(0.22 + 0.55 * fresnel, 0.12, 0.76) : 1.0;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  })
}

/**
 * ACT 2: Rain-slicked wet obsidian boulevard with procedural asphalt reflections & lane guides.
 */
export function createWetStreetMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      ${NOISE_GLSL}
      void main() {
        vec2 xz = vWorldPos.xz;
        float grain = fbm2(xz * 2.2);
        float puddle = smoothstep(0.38, 0.72, fbm2(xz * 0.28 + vec2(2.1, 5.4)));

        vec3 asphalt = vec3(0.012, 0.016, 0.028) * (0.78 + 0.44 * grain);

        // Sleek domain-warped rain-slicked reflections (emerald / violet / subtle crimson)
        float warp = fbm2(vec2(xz.x * 0.16, xz.y * 0.035 - uTime * 0.08));
        float streak = smoothstep(0.32, 0.78, fbm2(vec2(xz.x * 0.34 + warp * 1.4, xz.y * 0.045 - uTime * 0.10)));
        float sideGlow = smoothstep(2.0, 11.0, abs(xz.x)) * exp(-abs(xz.x - sign(xz.x) * 8.5) * 0.16);
        vec3 emeraldRef = vec3(0.078, 0.945, 0.584);
        vec3 violetRef = vec3(0.486, 0.227, 0.929);
        vec3 crimsonRef = vec3(0.86, 0.22, 0.26);
        vec3 spectrum = mix(emeraldRef, violetRef, smoothstep(0.30, 0.65, warp));
        spectrum = mix(spectrum, crimsonRef, smoothstep(0.68, 0.88, fbm2(xz * 0.12 + vec2(4.7, 1.9))) * 0.45);
        float refStrength = min(0.24, sideGlow * streak * (0.28 + 0.72 * puddle) * 0.30);
        vec3 neonRef = spectrum * refStrength;

        // Subtle center avenue dividing lines
        float centerLine = smoothstep(0.08, 0.025, abs(abs(xz.x) - 0.35)) * step(0.42, fract(xz.y * 0.25));
        vec3 col = asphalt + neonRef + vec3(0.18, 0.28, 0.42) * centerLine * 0.24;

        float dist = length(cameraPosition - vWorldPos);
        col = mix(col, vec3(0.020, 0.027, 0.055), clamp(1.0 - exp(-dist * 0.020), 0.0, 0.94));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
}

/**
 * ACT 5: Instanced Solana Validator Tower shader with live concentric Proof-of-History light waves!
 */
export function createValidatorTowerMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      varying vec3 vInstCol;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 lp = vec4(position, 1.0);
        vec3 ln = normal;
        vInstCol = vec3(0.12, 0.18, 0.28);
        #ifdef USE_INSTANCING
          lp = instanceMatrix * lp;
          ln = mat3(instanceMatrix) * ln;
        #endif
        #ifdef USE_INSTANCING_COLOR
          vInstCol = instanceColor;
        #endif
        vec4 wp = modelMatrix * lp;
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * ln);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      varying vec3 vInstCol;
      varying vec2 vUv;
      void main() {
        vec3 N = normalize(vNormalW);
        vec3 L = normalize(vec3(0.4, 0.85, 0.5));
        float diff = 0.28 + 0.72 * max(dot(N, L), 0.0);

        // Live Proof-of-History concentric wave radiating from Genesis block at (0,0)!
        float radial = length(vWorldPos.xz);
        float pohWave = pow(max(0.0001, 0.5 + 0.5 * sin(radial * 0.28 - uTime * 3.8)), 6.0);

        // Horizontal server-rack telemetry LEDs on vertical tower faces
        float rack = abs(N.y) < 0.5 ? smoothstep(0.65, 0.92, sin(vWorldPos.y * 14.0)) : 0.0;
        float capGlow = smoothstep(0.45, 0.5, vUv.y) * step(0.5, N.y);

        vec3 base = vInstCol * diff * 0.55;
        vec3 pulseCol = mix(vInstCol, vec3(0.10, 0.96, 0.68), 0.55);
        vec3 col = base + vInstCol * (rack * 0.45 + capGlow * 0.85) + pulseCol * pohWave * 0.78;

        float dist = length(cameraPosition - vWorldPos);
        col = mix(col, vec3(0.02, 0.03, 0.07), clamp(1.0 - exp(-dist * 0.011), 0.0, 0.88));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
}

/**
 * ACT 10: Rich sunlit pastoral meadow & translucent olive/emerald tree foliage (zero blocky facets!).
 */
export function createSunlitMeadowMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      ${NOISE_GLSL}
      void main() {
        vec2 uv = vWorldPos.xz;
        float wind = fbm2(uv * 0.45 + vec2(uTime * 0.22, uTime * 0.12));
        float blades = fbm2(uv * 6.5 + vec2(wind * 0.8, 0.0));
        float fine = noise2(uv * 28.0);

        vec3 deepGrass = vec3(0.14, 0.29, 0.08);
        vec3 sunGrass = vec3(0.42, 0.62, 0.16);
        vec3 goldenTip = vec3(0.68, 0.78, 0.26);

        float lit = clamp(dot(normalize(vNormalW), normalize(vec3(-0.2, 0.88, -0.45))), 0.0, 1.0);
        vec3 col = mix(deepGrass, sunGrass, smoothstep(0.25, 0.75, blades) * (0.45 + 0.55 * lit));
        col = mix(col, goldenTip, smoothstep(0.65, 0.92, wind * blades * 1.6) * 0.55);

        // Dappled tree shadow under foreground oak at (-2.35, 4.2)
        float treeDist = length((uv - vec2(-1.8, 4.6)) * vec2(0.75, 1.15));
        float treeShadow = 1.0 - 0.56 * smoothstep(2.6, 0.8, treeDist);
        col *= treeShadow;

        // Tiny rare sunlit meadow wildflowers in foreground
        float flowerSeed = hash12(floor(uv * 16.0));
        if (flowerSeed > 0.993 && treeShadow > 0.65) {
          col = mix(col, flowerSeed > 0.997 ? vec3(1.0, 0.94, 0.52) : vec3(0.96, 0.98, 0.92), 0.72);
        }
        col *= 0.88 + 0.24 * fine;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
}

export function createLushCanopyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying vec3 vViewDir;
      void main() {
        vec4 lp = vec4(position, 1.0);
        vec3 ln = normal;
        #ifdef USE_INSTANCING
          lp = instanceMatrix * lp;
          ln = mat3(instanceMatrix) * ln;
        #endif
        vec4 wp = modelMatrix * lp;
        // Subtle breeze rustle in tree crown
        wp.x += sin(uTime * 1.8 + wp.y * 2.5 + wp.z * 2.0) * 0.025;
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * ln);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying vec3 vViewDir;
      ${NOISE_GLSL}
      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(vViewDir);
        vec3 sunDir = normalize(vec3(-0.15, 0.72, -0.68));

        float leafMicro = fbm3(vWorldPos * 7.5);
        if (leafMicro < 0.26) discard; // Airy sunlit leaf gaps!

        float ndotl = dot(N, sunDir) * 0.5 + 0.5;
        float crownHeight = clamp((vWorldPos.y + 0.8) / 2.6, 0.0, 1.0);
        // Subsurface sunlit leaf translucency when backlit by the bay sun!
        float sss = pow(max(0.0001, dot(-V, sunDir) * 0.5 + 0.5), 3.0) * crownHeight;

        vec3 shadeLeaf = vec3(0.11, 0.22, 0.07);
        vec3 midLeaf = vec3(0.28, 0.46, 0.13);
        vec3 sunLeaf = vec3(0.58, 0.76, 0.22);

        vec3 col = mix(shadeLeaf, midLeaf, smoothstep(0.22, 0.68, ndotl * 0.7 + crownHeight * 0.45));
        col = mix(col, sunLeaf, smoothstep(0.52, 0.88, leafMicro * 0.65 + sss * 0.65));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
}

/**
 * Optical Depth-of-Field Bokeh Motes (floating dust, embers, underwater plankton).
 */
export function createDofBokehMaterial(colorHex: number, sizeScale = 18.0): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uSize: { value: sizeScale },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uSize;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        p.y += sin(uTime * 0.7 + position.x * 1.3 + position.z * 0.9) * 0.35;
        p.x += cos(uTime * 0.5 + position.y * 1.1) * 0.25;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float dist = max(1.0, -mv.z);
        float coc = 1.0 + abs(dist - 12.0) * 0.14;
        gl_PointSize = clamp((uSize * coc) / dist, 2.0, 28.0);
        vAlpha = clamp(1.2 / (coc * 0.65), 0.12, 0.75) * smoothstep(65.0, 8.0, dist);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vAlpha;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float r = length(c) * 2.0;
        if (r > 1.0) discard;
        float softDisc = smoothstep(1.0, 0.62, r) * (0.72 + 0.28 * smoothstep(0.4, 0.85, r));
        gl_FragColor = vec4(uColor * softDisc * vAlpha, softDisc * vAlpha);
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
        col *= 0.45 + 0.55 * trail + 1.1 * head;
        float alpha = 0.45 + 0.55 * clamp(trail + head, 0.0, 1.0);
        gl_FragColor = vec4(col * 1.15, alpha);
      }
    `,
  })
}

/**
 * Zero-blur Filmic Color Grade + Warm Highlight Halation + Vignette + Blue-Noise Dither Pass.
 * Runs on the 3D scene AFTER UnrealBloomPass and BEFORE crisp 2D vector typography!
 */
export const FilmicGradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uContrast: { value: 1.07 },
    uSaturation: { value: 1.09 },
    uVignette: { value: 0.20 },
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
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uVignette;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = tex.rgb;

      // Subtle warm highlight halation (4-tap wide highlight bleed without blurring dark/mid edges)
      vec3 hSum = (
        texture2D(tDiffuse, clamp(vUv + vec2(0.0035, 0.002), 0.001, 0.999)).rgb +
        texture2D(tDiffuse, clamp(vUv - vec2(0.0035, 0.002), 0.001, 0.999)).rgb +
        texture2D(tDiffuse, clamp(vUv + vec2(-0.002, 0.0035), 0.001, 0.999)).rgb +
        texture2D(tDiffuse, clamp(vUv + vec2(0.002, -0.0035), 0.001, 0.999)).rgb
      ) * 0.25;
      float hiLuma = max(0.0, dot(hSum, vec3(0.2126, 0.7152, 0.0722)) - 0.72);
      col += vec3(1.0, 0.62, 0.36) * hiLuma * 0.22;

      // Crisp contrast & saturation
      col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 1.0);
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = clamp(mix(vec3(luma), col, uSaturation), 0.0, 1.0);

      // Gentle cinema lens falloff
      float d = length((vUv - 0.5) * vec2(1.15, 0.95));
      col *= 1.0 - uVignette * smoothstep(0.32, 0.92, d);

      // Triangular dither to banish 8-bit sky gradient banding
      float n1 = hash12(vUv * 1024.0 + fract(uTime * 11.7) * 64.0);
      float n2 = hash12(vUv * 1024.0 + vec2(19.1, 7.3) + fract(uTime * 11.7) * 64.0);
      col += (n1 + n2 - 1.0) * (1.5 / 255.0);

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
}

/**
 * SCENE 2 ('boat'): Vertex-animated instanced school of silver-turquoise underwater fish!
 */
export function createSwimmingFishMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vec3 p = position;
        float id = 0.0;
        #ifdef USE_INSTANCING
          id = instanceMatrix[3][0] * 3.7 + instanceMatrix[3][1] * 5.1;
        #endif
        float tailFactor = clamp((0.15 - p.x) * 3.2, 0.0, 1.0);
        p.z += sin(uTime * 9.5 + id + p.x * 12.0) * tailFactor * tailFactor * 0.09;

        vec4 lp = vec4(p, 1.0);
        vec3 ln = normal;
        #ifdef USE_INSTANCING
          lp = instanceMatrix * lp;
          ln = mat3(instanceMatrix) * ln;
        #endif
        vec4 wp = modelMatrix * lp;
        wp.x += sin(uTime * 0.85 + id * 0.2) * 0.55;
        wp.y += cos(uTime * 1.15 + id * 0.3) * 0.14;
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * ln);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vec3 N = normalize(vNormalW);
        vec3 L = normalize(vec3(-0.3, 0.85, 0.45));
        float glisten = pow(max(0.0001, dot(N, L) * 0.5 + 0.5), 1.8);
        vec3 darkBack = vec3(0.14, 0.48, 0.46);
        vec3 silverFlank = vec3(0.78, 0.98, 0.94);
        vec3 col = mix(darkBack, silverFlank, glisten);
        float alpha = 0.52 + 0.30 * glisten;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  })
}

/**
 * SCENE 7 ('lamp' / 'How far you can see'): Monumental Nested Cosmic Stone Arches & Warm Lantern Floor!
 */
export function createLanternArchMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uLanternPos: { value: new THREE.Vector3(0, -1.8, 6) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uLanternPos;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      ${NOISE_GLSL}
      void main() {
        vec3 N = normalize(vNormalW);
        float stoneTex = fbm3(vWorldPos * 0.85) * 0.35 + fbm3(vWorldPos * 3.8) * 0.18;
        vec3 basalt = vec3(0.16, 0.15, 0.18) * (0.72 + stoneTex);

        // Warm golden lantern pool + cosmic emerald/violet rim light on nested outer arches!
        vec3 toLantern = uLanternPos - vWorldPos;
        float dL = length(toLantern);
        float atten = 1.0 / (1.0 + dL * dL * 0.018);
        float diffL = max(dot(N, normalize(toLantern)), 0.0);

        vec3 cosmicDir = normalize(vec3(0.35, 0.65, -0.65));
        float rim = max(dot(N, cosmicDir), 0.0);

        vec3 col = basalt * (
          vec3(1.4, 0.92, 0.45) * (diffL * 2.8 + 0.45) * atten * 6.5 +
          vec3(0.24, 0.58, 0.88) * rim * 0.55 +
          vec3(0.08, 0.09, 0.14)
        );

        float dist = length(vWorldPos - cameraPosition);
        col = mix(col, vec3(0.015, 0.02, 0.04), clamp(1.0 - exp(-dist * 0.010), 0.0, 0.88));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
}

export function createLanternFloorMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uRadius: { value: 5.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uRadius;
      varying vec3 vWorldPos;
      ${NOISE_GLSL}
      void main() {
        vec2 xz = vWorldPos.xz;
        float grain = fbm2(xz * 1.8);
        float r = length(xz - vec2(0.0, 6.0));
        float pool = exp(-(r * r) / max(1.0, uRadius * uRadius));

        vec3 basalt = vec3(0.055, 0.052, 0.060) * (0.72 + 0.56 * grain);
        vec3 fireGlow = mix(vec3(0.60, 0.29, 0.08), vec3(1.0, 0.85, 0.61), pow(pool, 0.65));
        vec3 col = basalt * (0.14 + fireGlow * pool * 2.1);
        float dist = length(vWorldPos - cameraPosition);
        col = mix(col, vec3(0.012, 0.015, 0.028), clamp(1.0 - exp(-max(0.0, dist - 22.0) * 0.022), 0.0, 0.95));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
}

/**
 * SCENE 9 ('aim' / 'Miss by 1 degree'): Procedural Cratered 3D Moon with Mare Plains & Ejecta Rays!
 */
export function createCrateredMoonMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vLocal;
      varying vec3 vViewDir;
      void main() {
        vLocal = normalize(position);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vLocal;
      varying vec3 vViewDir;
      ${NOISE_GLSL}
      void main() {
        vec3 p = normalize(vLocal);
        float mare = smoothstep(0.46, 0.62, fbm3(p * 2.2 + vec3(1.7, 3.1, 5.9)));
        float craters1 = abs(fbm3(p * 9.5) - 0.5);
        float craters2 = abs(fbm3(p * 24.0) - 0.5);
        float rim = smoothstep(0.12, 0.02, craters1) * 0.25 + smoothstep(0.10, 0.01, craters2) * 0.18;

        // Perturb surface normal slightly for crisp terminator crater relief!
        vec3 N = normalize(vNormalW + vec3(craters1 - 0.25, craters2 - 0.25, 0.0) * 0.32);
        vec3 sunDir = normalize(vec3(-0.65, 0.38, 0.65));
        float nl = max(dot(N, sunDir), 0.0) * smoothstep(-0.08, 0.14, dot(vNormalW, sunDir));

        float albedo = mix(0.64, 0.28, mare) + rim;
        vec3 col = vec3(1.0, 0.96, 0.90) * albedo * (0.025 + 1.45 * nl);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
}

/**
 * SCENE 10 ('futures' LEFT SIDE): Exact Same Coastal Bay Geometry Rendered as Bleak Concrete Dystopia!
 * Paired with createOasisSkyMaterial() so dragging the blue PowerPoint split line transforms the SAME bay!
 */
export function createDystopianBayMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uAspect: { value: 16 / 9 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.999, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uAspect;
      varying vec2 vUv;
      ${NOISE_GLSL}
      void main() {
        float x = vUv.x;
        float y = clamp(vUv.y, 0.0, 1.0);

        // Overcast smoggy industrial ash-slate sky
        vec3 top = vec3(0.19, 0.21, 0.24);
        vec3 mid = vec3(0.34, 0.36, 0.39);
        vec3 hor = vec3(0.52, 0.53, 0.55);
        vec3 col = mix(hor, mid, smoothstep(0.36, 0.72, y));
        col = mix(col, top, smoothstep(0.65, 1.0, y));

        // Same orbital arches — cold dark industrial steel monoliths in smog!
        if (y > 0.44) {
          float archCurve = (y - 0.44) * (y - 0.44) * 0.085;
          float ax1 = 0.542 - archCurve;
          float w1 = 0.014 + (y - 0.44) * 0.011;
          if (abs(x - ax1) < w1) {
            col = mix(col, vec3(0.24, 0.26, 0.29), 0.78 * smoothstep(0.44, 0.56, y));
          }
          float ax2 = 0.595 - archCurve * 0.68;
          float w2 = 0.008 + (y - 0.44) * 0.006;
          if (abs(x - ax2) < w2) {
            col = mix(col, vec3(0.22, 0.24, 0.27), 0.75 * smoothstep(0.44, 0.56, y));
          }
        }

        float smog = fbm2(vec2(x * 3.8 - uTime * 0.015, y * 4.8));
        col = mix(col, vec3(0.28, 0.29, 0.31), smoothstep(0.42, 0.82, smog) * 0.55);

        // Same mountain silhouette — barren grey quarry rock
        float valleyDip = 0.50 + 0.50 * pow(abs(x - 0.52) * 2.0, 1.4);
        float alpineN = fbm2(vec2(x * 7.5 + 2.1, 1.4));
        float alpineH = 0.44 + valleyDip * (0.12 + 0.16 * alpineN);
        if (y < alpineH) {
          float rock = fbm2(vec2(x * 24.0, y * 24.0));
          col = mix(vec3(0.32, 0.34, 0.36) * (0.8 + 0.35 * rock), hor, 0.48);
        }

        // Same valley walls — brutalist concrete terraces & grey industrial blocks
        float leftWall = clamp((0.44 - x) * 2.3, 0.0, 1.0);
        float rightWall = clamp((x - 0.56) * 2.25, 0.0, 1.0);
        float fbmCanopy = fbm2(vec2(x * 18.0, y * 18.0));
        float wallH = 0.39 + (pow(leftWall, 1.25) * 0.33 + pow(rightWall, 1.18) * 0.31) * (0.82 + 0.28 * fbmCanopy);

        if (y < wallH && y > 0.37) {
          float conc = fbm2(vec2(x * 55.0, y * 55.0));
          vec3 slabCol = mix(vec3(0.22, 0.23, 0.25), vec3(0.35, 0.36, 0.38), conc);

          // Brutalist grey concrete blocks where the white village was
          if ((x > 0.61 && x < 0.91 && y < wallH - 0.03 && y > 0.41) || (x < 0.16 && y < 0.50 && y > 0.39)) {
            vec2 cell = floor(vec2(x * 95.0, y * 70.0));
            vec2 fuv = fract(vec2(x * 95.0, y * 70.0));
            if (hash12(cell) > 0.42 && fuv.x > 0.08 && fuv.x < 0.92 && fuv.y > 0.08 && fuv.y < 0.90) {
              slabCol = vec3(0.42, 0.43, 0.45);
            }
          }
          col = mix(slabCol, vec3(0.44, 0.46, 0.48), 0.28);
        }

        // Same bay shoreline — cold stagnant leaden grey water + concrete seawall island + brutalist overpass
        float shoreline = 0.40 - 0.02 * sin(x * 12.0);
        if (y <= shoreline) {
          float wy = clamp((shoreline - y) / shoreline, 0.0, 1.0);
          float wz = 1.0 / max(0.06, wy + 0.05);
          vec2 waterUv = vec2((x - 0.5) * wz * 3.8, wz * 3.2 - uTime * 0.15);
          float r1 = fbm2(waterUv * 2.0);
          vec3 leadWater = mix(vec3(0.15, 0.17, 0.19), vec3(0.24, 0.26, 0.29), r1);

          vec2 islD = vec2((x - 0.69) / 0.052, (y - 0.335) / 0.048);
          if (length(islD) < 1.0 && y > 0.31) {
            leadWater = vec3(0.28, 0.29, 0.31);
          }
          if (x > 0.73 && x < 0.96) {
            float brY = 0.308 - (x - 0.73) * 0.045;
            if (y < brY && y > brY - 0.022) {
              leadWater = vec3(0.38, 0.39, 0.41);
            }
          }
          col = leadWater;
        }

        // Foreground barren grey concrete embankment (matching the sunlit green meadow on the right!)
        float meadowLine = 0.28 - (x - 0.3) * 0.14 + 0.015 * sin(x * 8.0);
        if (y < meadowLine) {
          float seam = smoothstep(0.015, 0.0, abs(fract(x * 18.0) - 0.5) - 0.46);
          float stain = fbm2(vec2(x * 32.0, y * 32.0));
          col = vec3(0.31, 0.32, 0.34) * (0.82 + 0.28 * stain) * (1.0 - seam * 0.25);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
}

/**
 * ACT 2 (3D Seabed): Caustic sandy seafloor mesh with dual-layer animated light caustics.
 */
export function createCausticSeabedMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      ${NOISE_GLSL}
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float dune = fbm2(wp.xz * 0.28) * 0.55 + sin(wp.z * 0.9 + wp.x * 0.35) * 0.12;
        wp.y += dune;
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      ${NOISE_GLSL}
      void main() {
        vec2 p = vWorldPos.xz;
        float grain = fbm2(p * 3.8);
        vec2 cUv1 = p * 0.58 + vec2(uTime * 0.22, -uTime * 0.16);
        vec2 cUv2 = p * 0.76 - vec2(uTime * 0.15, uTime * 0.21);
        float w1 = abs(fbm2(cUv1) - 0.5);
        float w2 = abs(fbm2(cUv2) - 0.5);
        float caustic = pow(max(0.0001, 1.0 - clamp((w1 + w2) * 3.0, 0.0, 1.0)), 3.0);

        vec3 base = vec3(0.055, 0.35, 0.31) * (0.72 + 0.34 * grain);
        vec3 col = base + vec3(0.46, 0.96, 0.84) * caustic * 0.62;
        float dist = length(vWorldPos - cameraPosition);
        col = mix(col, vec3(0.025, 0.18, 0.18), clamp(1.0 - exp(-max(0.0, dist - 7.5) * 0.075), 0.0, 0.92));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
}

/**
 * ACT 2 (3D Underwater Kelp): Gentle ocean-current swaying dark emerald seagrass blades.
 */
export function createKelpMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying float vTip;
      void main() {
        vec3 pos = position;
        vTip = clamp(pos.y / 0.78, 0.0, 1.0);
        vec4 world = modelMatrix * instanceMatrix * vec4(pos, 1.0);
        float sway = sin(uTime * 1.9 + world.x * 0.9 + world.z * 0.7) * 0.16 * vTip * vTip;
        world.x += sway;
        world.z += sway * 0.45;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vTip;
      void main() {
        vec3 root = vec3(0.010, 0.075, 0.055);
        vec3 tip = vec3(0.038, 0.21, 0.13);
        gl_FragColor = vec4(mix(root, tip, vTip), 1.0);
      }
    `,
  })
}

/**
 * ACT 9: Sepia-Charcoal Cosmic Dust & Radial Relativistic Speed-Lines Backdrop (07-no-undo-menu.jpg).
 */
export function createRelativisticSpaceMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uAspect: { value: 16 / 9 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.999, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uAspect;
      varying vec2 vUv;
      ${NOISE_GLSL}
      void main() {
        vec2 p = vec2((vUv.x - 0.12) * uAspect, vUv.y - 0.36);
        float ang = atan(p.y, p.x);
        float r = length(p);

        // Deep cosmos void + delicate warm galactic dust veil
        vec3 base = vec3(0.015, 0.016, 0.020);
        float cloud = fbm2(p * 2.4 + vec2(0.0, uTime * 0.015));
        vec3 dust = vec3(0.11, 0.095, 0.08) * smoothstep(0.38, 0.90, cloud) * exp(-r * 0.65);

        // Fine speedlines radiating outward from the 1° origin point
        float streak = fbm2(vec2(ang * 42.0, r * 3.0 - uTime * 0.25));
        float lines = pow(smoothstep(0.56, 0.94, streak), 4.0) * smoothstep(0.05, 0.35, r) * 0.28;
        vec3 streaks = vec3(0.82, 0.72, 0.56) * lines;

        // Crisp 1-degree diverging golden & cobalt alignment beams shooting cleanly across dark space!
        float beamMain = exp(-abs(p.y - p.x * 0.16) * 210.0) * smoothstep(0.0, 0.08, p.x);
        float beamDrift = exp(-abs(p.y - p.x * 0.235) * 190.0) * smoothstep(0.0, 0.08, p.x);
        float glowMain = exp(-abs(p.y - p.x * 0.16) * 28.0) * smoothstep(0.0, 0.08, p.x) * 0.26;
        float glowDrift = exp(-abs(p.y - p.x * 0.235) * 24.0) * smoothstep(0.0, 0.08, p.x) * 0.22;

        // Warm binary star beacon
        float b1 = exp(-length((vUv - vec2(0.188, 0.76)) * vec2(uAspect, 1.0)) * 95.0);
        float b2 = exp(-length((vUv - vec2(0.198, 0.754)) * vec2(uAspect, 1.0)) * 125.0);

        vec3 col = base + dust + streaks
          + vec3(0.75, 0.88, 1.0) * (beamMain * 1.15 + glowMain)
          + vec3(1.0, 0.84, 0.54) * (beamDrift * 1.25 + glowDrift)
          + vec3(1.0, 0.88, 0.65) * (b1 * 0.95 + b2 * 0.65);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
}

/**
 * ACT 10 (3D Dual-Scissor Living Bay): Parameterized Sunlit Oasis (0) / Industrial Smog (1) Sky & Horizon.
 */
export function createBaySkyMaterial(dystopia = false): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uAspect: { value: 16 / 9 },
      uDystopia: { value: dystopia ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.999, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime, uAspect, uDystopia;
      varying vec2 vUv;
      ${NOISE_GLSL}
      void main() {
        float x = vUv.x;
        float y = clamp(vUv.y, 0.0, 1.0);
        vec2 sunPos = vec2(0.48, 0.72);
        vec2 ds = vec2((x - sunPos.x) * uAspect, y - sunPos.y);
        float sdist = length(ds);

        // Oasis vivid sky vs polluted slate-amber smog sky
        vec3 top = mix(vec3(0.08, 0.30, 0.66), vec3(0.14, 0.15, 0.17), uDystopia);
        vec3 mid = mix(vec3(0.28, 0.60, 0.92), vec3(0.24, 0.25, 0.27), uDystopia);
        vec3 hor = mix(vec3(0.84, 0.92, 0.98), vec3(0.38, 0.36, 0.34), uDystopia);
        vec3 col = mix(hor, mid, smoothstep(0.32, 0.72, y));
        col = mix(col, top, smoothstep(0.66, 1.0, y));

        // Drifting cumulus clouds / heavy industrial smog bands
        float c1 = fbm2(vec2(x * 3.8 + uTime * 0.012, y * 7.5));
        float c2 = fbm2(vec2(x * 7.4 - uTime * 0.018, y * 13.0));
        float cov = smoothstep(0.46, 0.78, c1 * 0.65 + c2 * 0.35);
        vec3 cloudCol = mix(vec3(0.99, 0.98, 0.96), vec3(0.22, 0.21, 0.20), uDystopia);
        col = mix(col, cloudCol, cov * (0.48 + 0.32 * uDystopia) * smoothstep(0.36, 0.85, y));

        // Glowing warm solar aura vs dimmed orange smog haze
        vec3 aura = mix(vec3(1.0, 0.92, 0.76), vec3(0.68, 0.42, 0.20), uDystopia);
        col += aura * exp(-sdist * mix(5.5, 3.8, uDystopia)) * mix(0.65, 0.22, uDystopia);
        col = mix(col, vec3(1.0, 0.99, 0.95), smoothstep(0.036, 0.022, sdist) * (1.0 - 0.85 * uDystopia));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
}

/**
 * ACT 10 (3D Dual-Scissor Living Bay): Animated 3D Bay Water Surface Plane.
 */
export function createBayWaterMaterial(dystopia = false): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uDystopia: { value: dystopia ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime, uDystopia;
      varying vec3 vWorldPos;
      ${NOISE_GLSL}
      void main() {
        vec2 p = vWorldPos.xz;
        float w1 = fbm2(vec2(p.x * 1.15 + uTime * 0.12, p.y * 2.2 - uTime * 0.28));
        float w2 = fbm2(vec2(p.x * 2.6 - uTime * 0.08, p.y * 4.4 + uTime * 0.22));
        float wave = w1 * 0.65 + w2 * 0.35;

        vec3 oasisDeep = vec3(0.03, 0.34, 0.44);
        vec3 oasisBright = vec3(0.14, 0.68, 0.66);
        vec3 oasis = mix(oasisDeep, oasisBright, smoothstep(0.28, 0.78, wave));

        // Sun-glint sparkles down the center bay!
        float sunBand = exp(-abs(vWorldPos.x - 1.2) * 0.14);
        float glint = pow(smoothstep(0.55, 0.86, wave), 3.0) * sunBand;
        oasis += vec3(1.0, 0.95, 0.80) * glint * 0.95;

        vec3 dys = mix(vec3(0.08, 0.09, 0.11), vec3(0.17, 0.18, 0.20), wave);
        dys += vec3(0.45, 0.36, 0.26) * glint * 0.14;

        vec3 col = mix(oasis, dys, uDystopia);
        float dist = length(vWorldPos - cameraPosition);
        vec3 fogCol = mix(vec3(0.70, 0.85, 0.96), vec3(0.32, 0.31, 0.30), uDystopia);
        col = mix(col, fogCol, clamp(1.0 - exp(-max(0.0, dist - 20.0) * 0.018), 0.0, 0.82));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
}

/**
 * ACT 1 (Low-altitude Golden-Hour Salt Flat Reflection Plane):
 * Salar de Uyuni flooded mirror salt flat with faint crystalline hex joints and warm sky mirror sheen.
 */
export function createSaltFlatMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      ${NOISE_GLSL}
      void main() {
        vec2 xz = vWorldPos.xz;
        vec3 V = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(clamp(1.0 - max(dot(vec3(0.0, 1.0, 0.0), V), 0.0), 0.0, 1.0), 2.4);

        // Subtle salt-crust ridge pattern visible through shallow film of water
        float crust1 = abs(sin(xz.x * 0.65 + fbm2(xz * 0.32) * 1.6));
        float crust2 = abs(sin(xz.y * 0.65 + fbm2(xz * 0.32 + 7.4) * 1.6));
        float ridge = smoothstep(0.90, 0.99, max(crust1, crust2));

        // Warm peach / cream / lavender sunset sky reflection + glowing sun reflection track
        vec3 skyReflect = mix(vec3(0.84, 0.72, 0.68), vec3(0.28, 0.42, 0.66), fresnel * 0.78);
        float sunStrip = exp(-abs(xz.x + 2.0) * 0.065) * smoothstep(2.0, 26.0, -xz.y);
        skyReflect += vec3(1.0, 0.84, 0.58) * sunStrip * 0.48;

        // Mirror-reflection silhouette of the towering chart strip extending onto the salt flat (x around 3.2..7.5, z < 16)
        float paperRefl = exp(-pow((xz.x - 4.4) / 3.8, 2.0)) * smoothstep(-4.0, 24.0, xz.y);
        skyReflect = mix(skyReflect, vec3(0.92, 0.90, 0.88), paperRefl * 0.48);

        vec3 saltCol = mix(vec3(0.68, 0.64, 0.62), vec3(0.86, 0.82, 0.78), ridge * 0.50);
        vec3 col = mix(saltCol, skyReflect, clamp(0.48 + 0.48 * fresnel, 0.0, 0.96));

        // Soft mirrored shadow right under the tall monolith base around z ~ 0
        float baseShadow = exp(-(xz.y * xz.y) * 0.08) * smoothstep(14.0, 0.0, abs(xz.x - 1.5));
        col *= 1.0 - baseShadow * 0.24;

        float dist = length(vWorldPos - cameraPosition);
        float fog = clamp(1.0 - exp(-max(0.0, dist - 28.0) * 0.015), 0.0, 0.94);
        col = mix(col, vec3(0.84, 0.72, 0.66), fog);
        gl_FragColor = vec4(col, 0.96);
      }
    `,
  })
}

/**
 * ACT 4 ('swarm' / Obsidian Mirror Plain + Silver Backlit Horizon):
 * Pitch-black wet obsidian mirror surface catching radiant white screen glow cleanly!
 */
export function createObsidianMirrorMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime, uIntensity;
      varying vec3 vWorldPos;
      ${NOISE_GLSL}
      void main() {
        vec2 xz = vWorldPos.xz;
        float ripple = fbm2(vec2(xz.x * 0.35 + uTime * 0.03, xz.y * 0.65 - uTime * 0.04));
        float specularStreaks = pow(smoothstep(0.42, 0.86, ripple), 2.2);

        // Radiant silver/white mirror path cast forward from thousands of monolith screens around z = -18..-80
        float centerGlow = exp(-abs(xz.x) * 0.038) * smoothstep(14.0, -35.0, xz.y);
        vec3 base = vec3(0.016, 0.018, 0.022);
        vec3 bounce = vec3(0.72, 0.78, 0.86) * (0.18 + 0.82 * specularStreaks) * centerGlow * uIntensity;

        // Crisp dark horizon rim fade
        float dist = length(vWorldPos - cameraPosition);
        vec3 col = base + bounce * 0.55;
        col = mix(col, vec3(0.02, 0.022, 0.028), clamp(1.0 - exp(-max(0.0, dist - 25.0) * 0.018), 0.0, 0.95));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
}

/**
 * ACT 7 ('lamp' / 'How far you can see'):
 * Rolling 3D mountain valley lit progressively by 1 foreground lantern -> 1,000 far lanterns -> Golden Sunrise!
 */
export function createNocturnalValleyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPoolRadius: { value: 6.5 },
      uLanternGlow: { value: 0.0 },
      uDawn: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime, uPoolRadius, uLanternGlow, uDawn;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      ${NOISE_GLSL}
      void main() {
        vec3 N = normalize(vNormalW);
        vec2 xz = vWorldPos.xz;
        float tex = fbm2(xz * 0.65) * 0.45 + fbm2(xz * 2.4) * 0.25;
        vec3 earth = mix(vec3(0.06, 0.055, 0.05), vec3(0.28, 0.23, 0.17), uDawn) * (0.72 + tex * 0.55);

        // Foreground lantern pool centered around (0, -2)
        float d1 = length(xz - vec2(0.0, -2.0));
        float nDotL1 = max(dot(N, normalize(vec3(0.0, 3.2, -2.0) - vWorldPos)), 0.15);
        float pool1 = exp(-(d1 * d1) / max(4.0, uPoolRadius * uPoolRadius)) * (0.45 + 0.55 * nDotL1);

        // Secondary scattered community lantern glow field when 1,000 lanterns ignite
        float cluster = smoothstep(0.46, 0.88, fbm2(xz * 0.14 + vec2(3.2, 5.1)));
        vec3 valleyGlow = vec3(0.95, 0.64, 0.24) * cluster * uLanternGlow * 0.36;

        // Golden sunrise directional key light sweeping over the distant ridge!
        vec3 sunDir = normalize(vec3(0.18, 0.26 + uDawn * 0.28, -0.92));
        float sunDiff = max(dot(N, sunDir), 0.0);
        vec3 skyAmb = mix(vec3(0.015, 0.018, 0.026), vec3(0.55, 0.42, 0.28), uDawn * 0.72);
        vec3 sunKey = vec3(1.35, 0.88, 0.44) * sunDiff * uDawn * 1.45;

        vec3 lanternCol = vec3(1.25, 0.78, 0.34) * pool1 * 1.9;
        vec3 col = earth * (skyAmb + lanternCol + valleyGlow + sunKey);

        float dist = length(vWorldPos - cameraPosition);
        vec3 fogCol = mix(vec3(0.012, 0.014, 0.020), vec3(0.86, 0.62, 0.36), uDawn * 0.85);
        col = mix(col, fogCol, clamp(1.0 - exp(-max(0.0, dist - 22.0) * 0.014), 0.0, 0.94));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
}

/**
 * ACT 11 ('pile' / 'You are here'): Warm Golden-Peach to Cobalt Alpine Sky for the Soaring Exponential Wall!
 */
export function createExponentialPileSkyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uAspect: { value: 16 / 9 },
      uCamPitch: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.999, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime, uAspect, uCamPitch;
      varying vec2 vUv;
      ${NOISE_GLSL}
      void main() {
        float y = clamp(vUv.y + uCamPitch * 0.25, 0.0, 1.0);
        vec3 hor = vec3(0.88, 0.76, 0.68);
        vec3 mid = vec3(0.52, 0.68, 0.88);
        vec3 zen = vec3(0.22, 0.44, 0.78);
        vec3 col = mix(hor, mid, smoothstep(0.0, 0.44, y));
        col = mix(col, zen, smoothstep(0.40, 1.0, y));

        float c1 = fbm2(vec2(vUv.x * 3.5 + uTime * 0.01, y * 5.2));
        float c2 = fbm2(vec2(vUv.x * 8.2 - uTime * 0.015, y * 10.4));
        float cloud = smoothstep(0.46, 0.78, c1 * 0.68 + c2 * 0.32);
        col = mix(col, vec3(0.99, 0.96, 0.93), cloud * 0.48 * smoothstep(0.18, 0.85, y));

        // Warm low sunlight glow
        vec2 ds = vec2((vUv.x - 0.56) * uAspect, y - 0.38);
        col += vec3(1.0, 0.86, 0.64) * exp(-length(ds) * 3.2) * 0.32;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
}

/**
 * ACT 11 ('pile'): Architectural Gleaming White Monument Curve Wall with Subtle Clean Gridlines!
 */
export function createCurveWallMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      varying vec2 vUv;
      void main() {
        vec3 N = normalize(vNormalW);
        vec3 sunDir = normalize(vec3(0.48, 0.66, 0.58));
        float ndotl = max(dot(N, sunDir), 0.0);
        float skyLift = 0.5 + 0.5 * N.y;

        // Clean gleaming warm plaster / architectural concrete + crisp subtle milestone bands
        vec3 lit = vec3(0.95, 0.94, 0.92);
        vec3 shade = vec3(0.68, 0.73, 0.82);
        vec3 surface = mix(shade, lit, clamp(0.32 + 0.68 * ndotl + 0.14 * skyLift, 0.0, 1.0));

        float bandLine = exp(-abs(fract(vUv.y * 16.0) - 0.5) * 42.0);
        float edgeTrim = smoothstep(0.44, 0.49, abs(vUv.x - 0.5));
        surface = mix(surface, vec3(0.80, 0.83, 0.88), bandLine * 0.25);
        surface = mix(surface, vec3(0.98, 0.76, 0.46), edgeTrim * 0.18);

        float dist = length(vWorldPos - cameraPosition);
        vec3 fogCol = mix(vec3(0.84, 0.76, 0.72), vec3(0.56, 0.70, 0.88), clamp(vWorldPos.y / 140.0, 0.0, 1.0));
        surface = mix(surface, fogCol, clamp(1.0 - exp(-max(0.0, dist - 75.0) * 0.008), 0.0, 0.78));
        gl_FragColor = vec4(surface, 1.0);
      }
    `,
  })
}
