export const CAUSTICS_VERTEX = /* glsl */ `
varying vec3 vWorldPos;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`

export const CAUSTICS_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uCausticIntensity;
uniform vec3 uCamPos;
varying vec3 vWorldPos;

vec2 hash22(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(p) * 43758.5453);
}

// Returns vec2(f1, f2) so F2 - F1 traces crisp Voronoi cell ridges (natural water caustics)
vec2 voronoiF1F2(vec2 x, float timeOffset) {
  vec2 n = floor(x);
  vec2 f = fract(x);
  float f1 = 8.0;
  float f2 = 8.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = hash22(n + g);
      o = 0.5 + 0.44 * sin(uTime * 0.65 + timeOffset + 6.2831 * o);
      vec2 r = g - f + o;
      float d = sqrt(dot(r, r));
      if (d < f1) {
        f2 = f1;
        f1 = d;
      } else if (d < f2) {
        f2 = d;
      }
    }
  }
  return vec2(f1, f2);
}

void main() {
  vec2 uv = vWorldPos.xz * 0.25;
  vec2 layerA = voronoiF1F2(uv * 3.4 + vec2(uTime * 0.045, uTime * 0.03), 0.0);
  vec2 layerB = voronoiF1F2(uv * 4.7 - vec2(uTime * 0.035, -uTime * 0.025) + 17.3, 2.1);

  float webA = pow(1.0 - clamp((layerA.y - layerA.x) * 1.45, 0.0, 1.0), 5.0);
  float webB = pow(1.0 - clamp((layerB.y - layerB.x) * 1.35, 0.0, 1.0), 4.5);
  float caustic = clamp(webA * 0.95 + webB * 0.72, 0.0, 1.35);

  vec3 baseCol = vec3(0.062, 0.255, 0.282); // Deep teal sand (#104148)
  vec3 webCol = vec3(0.54, 0.96, 0.94);     // Bright cyan-turquoise filaments
  vec3 col = baseCol + webCol * caustic * uCausticIntensity;

  // Exponential underwater fog matching §10.3
  float viewDist = length(uCamPos - vWorldPos);
  float depthBelow = max(0.0, -vWorldPos.y);
  float fogAmt = 1.0 - exp(-0.022 * depthBelow * viewDist);
  vec3 fogCol = vec3(0.048, 0.325, 0.365); // Deep submerged teal
  col = mix(col, fogCol, clamp(fogAmt, 0.0, 0.94));

  gl_FragColor = vec4(col, 1.0);
}
`
