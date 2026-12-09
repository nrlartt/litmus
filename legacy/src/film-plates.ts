import * as THREE from 'three'

/** Original environmental matte paintings; data and subjects stay independently rendered. */
export function plateMaterial(texture: THREE.Texture, mode: 'ocean' | 'bay', dystopia = false, linearOutput = false) {
  return new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      uImage: { value: texture },
      uTime: { value: 0 },
      uAspect: { value: 16 / 9 },
      uMode: { value: mode === 'ocean' ? 0 : 1 },
      uDystopia: { value: dystopia ? 1 : 0 },
    },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,.999,1.);}',
    fragmentShader: /* glsl */ `
      uniform sampler2D uImage;
      uniform float uTime, uAspect;
      uniform int uMode, uDystopia;
      varying vec2 vUv;

      float h12(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }
      float n2(vec2 x) {
        vec2 i = floor(x), f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h12(i), h12(i + vec2(1.0, 0.0)), f.x), mix(h12(i + vec2(0.0, 1.0)), h12(i + vec2(1.0, 1.0)), f.x), f.y);
      }

      void main() {
        vec2 uv = vUv;
        float imageAspect = 1672.0 / 941.0;
        if (uAspect < imageAspect) uv.x = 0.58 + (uv.x - 0.5) * uAspect / imageAspect;
        else uv.y = 0.5 + (uv.y - 0.5) * imageAspect / uAspect;

        // Subtle live water refraction below ocean waterline or inside coastal bay
        float water = uMode == 0
          ? 1.0 - smoothstep(0.57, 0.62, uv.y)
          : smoothstep(0.21, 0.30, uv.y) * (1.0 - smoothstep(0.47, 0.52, uv.y)) * smoothstep(0.12, 0.27, uv.x) * (1.0 - smoothstep(0.75, 0.85, uv.x));
        uv.x += sin(uv.y * 150.0 + uTime * 0.85) * 0.0007 * water;
        uv.y += sin(uv.x * 34.0 + uTime * 0.50) * 0.0005 * water;

        vec3 color = texture2D(uImage, uv).rgb;
        if (uDystopia == 1) {
          // Dark overcast industrial soot, drifting smoke plumes & choked burnt-amber horizon contrast
          float l = dot(color, vec3(0.2126, 0.7152, 0.0722));
          vec3 ash = mix(vec3(0.032, 0.036, 0.045), vec3(0.24, 0.25, 0.27), clamp(pow(max(0.0001, l), 1.15), 0.0, 1.0));
          float plume = n2(vec2(uv.x * 3.6 - uTime * 0.025, uv.y * 5.8 - uTime * 0.04)) * 0.65
                      + n2(vec2(uv.x * 9.5 + uTime * 0.018, uv.y * 12.0 - uTime * 0.05)) * 0.35;
          float smogBand = smoothstep(0.22, 0.78, uv.y) * (0.40 + 0.44 * plume);
          vec3 soot = mix(vec3(0.11, 0.12, 0.135), vec3(0.20, 0.16, 0.13), smoothstep(0.30, 0.60, uv.y) * plume * 0.38);
          color = mix(ash, soot, smogBand);
        }
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }
    `,
  })
}
