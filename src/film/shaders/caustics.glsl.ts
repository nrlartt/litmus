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

float voronoiF1(vec2 x) {
  vec2 n = floor(x);
  vec2 f = fract(x);
  float m = 8.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = hash22(n + g);
      o = 0.5 + 0.45 * sin(uTime * 0.7 + 6.2831 * o);
      vec2 r = g - f + o;
      float d = dot(r, r);
      m = min(m, d);
    }
  }
  return sqrt(m);
}

void main() {
  vec2 uv = vWorldPos.xz * 0.22;
  float c1 = voronoiF1(uv * 3.5 + vec2(uTime * 0.06, uTime * 0.04));
  float c2 = voronoiF1(uv * 4.3 - vec2(uTime * 0.05, -uTime * 0.03) + 13.7);
  float caustic = pow(1.0 - min(c1, c2), 6.0) * 0.9;

  vec3 baseCol = vec3(0.169, 0.435, 0.451); // #2B6F73
  vec3 col = baseCol + vec3(0.85, 0.98, 1.0) * caustic * uCausticIntensity;

  // Exponential underwater fog matching §10.3: mix(color, #0F5F68, 1 - exp(-0.12 * depth * viewDist))
  float viewDist = length(uCamPos - vWorldPos);
  float depthBelow = max(0.0, -vWorldPos.y);
  float fogAmt = 1.0 - exp(-0.025 * depthBelow * viewDist);
  vec3 fogCol = vec3(0.059, 0.373, 0.408); // #0F5F68
  col = mix(col, fogCol, clamp(fogAmt, 0.0, 0.96));

  gl_FragColor = vec4(col, 1.0);
}
`
