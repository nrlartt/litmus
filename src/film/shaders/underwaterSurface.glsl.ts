export const UNDERWATER_SURFACE_VERTEX = /* glsl */ `
varying vec3 vWorldPos;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`

export const UNDERWATER_SURFACE_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
varying vec3 vWorldPos;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

void main() {
  vec3 toSurface = normalize(vWorldPos - uCamPos);
  vec2 rippleUv = vWorldPos.xz * 0.45 + vec2(uTime * 0.12, -uTime * 0.09);
  float r1 = vnoise(rippleUv * 2.4) - 0.5;
  float r2 = vnoise(rippleUv * 4.8 + 7.1) - 0.5;

  float upDot = dot(normalize(toSurface + vec3(r1 * 0.08, 0.0, r2 * 0.08)), vec3(0.0, 1.0, 0.0));

  // Crisp overhead Snell's window portal framing the upper third of the frame
  float snellDisc = smoothstep(0.84, 0.92, upDot);

  // Total internal reflection outside window: deep teal #0F5F68 -> shimmering #7FD3D9
  vec3 tirCol = mix(vec3(0.059, 0.373, 0.408), vec3(0.320, 0.690, 0.725), smoothstep(0.2, 0.65, abs(r1 + r2)));

  // Inside Snell's window: luminous seafoam-gold sky portal
  float sunFocus = pow(max(dot(toSurface, normalize(vec3(uSunDir.x, abs(uSunDir.y) + 0.55, uSunDir.z))), 0.0), 3.0);
  vec3 windowCol = mix(vec3(0.62, 0.92, 0.94), vec3(1.0, 0.85, 0.64), sunFocus * 0.55);
  windowCol += vec3(0.28, 0.34, 0.36);

  vec3 col = mix(tirCol, windowCol, snellDisc);
  float dist = length(uCamPos - vWorldPos);
  float distFade = exp(-0.018 * dist);
  col = mix(vec3(0.059, 0.373, 0.408), col, distFade);

  gl_FragColor = vec4(col, 0.96);
}
`
