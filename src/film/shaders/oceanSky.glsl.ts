export const OCEAN_SKY_VERTEX = /* glsl */ `
varying vec3 vWorldDir;
void main() {
  vWorldDir = normalize(position);
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPos;
}
`

export const OCEAN_SKY_FRAGMENT = /* glsl */ `
uniform vec3 uSunDir;
uniform float uTime;
varying vec3 vWorldDir;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    v += amp * noise2(p);
    p *= 2.07;
    amp *= 0.5;
  }
  return v;
}

void main() {
  vec3 dir = normalize(vWorldDir);
  vec3 sDir = normalize(uSunDir);

  float h = clamp(dir.y, 0.0, 1.0);
  vec3 cHorizon = vec3(0.957, 0.635, 0.290); // #F4A24A
  vec3 cSalmon  = vec3(0.949, 0.545, 0.510); // #F28B82
  vec3 cViolet  = vec3(0.365, 0.220, 0.420); // deep twilight violet
  vec3 cZenith  = vec3(0.115, 0.132, 0.275); // deep twilight slate-navy for high text contrast

  vec3 sky = mix(cHorizon, cSalmon, smoothstep(0.0, 0.28, h));
  sky = mix(sky, cViolet, smoothstep(0.28, 0.55, h));
  sky = mix(sky, cZenith, smoothstep(0.55, 0.92, h));

  // Soft dramatic storm-to-sunset clouds drifting overhead
  float planeY = max(0.07, dir.y);
  vec2 cloudUv = dir.xz / planeY * 1.15 + vec2(uTime * 0.014, uTime * 0.006);
  float c = fbm(cloudUv);
  float cloudMask = smoothstep(0.42, 0.78, c) * smoothstep(0.02, 0.22, dir.y);

  // Cloud lighting warms near sun direction while keeping upper-left moody
  float sunAlign = max(dot(dir, sDir), 0.0);
  vec3 cloudDark = vec3(0.12, 0.14, 0.22);
  vec3 cloudLit = mix(vec3(0.92, 0.68, 0.54), vec3(1.0, 0.88, 0.64), pow(sunAlign, 4.0));
  vec3 cloudCol = mix(cloudDark, cloudLit, smoothstep(0.35, 0.92, pow(sunAlign, 3.0)));
  sky = mix(sky, cloudCol, cloudMask * 0.66);

  // Tight, high-contrast golden sun halo & solar disc
  float glow = pow(sunAlign, 36.0) * 0.42 + pow(sunAlign, 180.0) * 0.85;
  float disc = smoothstep(0.9987, 0.9995, sunAlign);
  sky += vec3(1.0, 0.87, 0.60) * glow;
  sky = mix(sky, vec3(1.0, 0.96, 0.84) * 1.35, disc);

  // Deep underwater below horizon fallback
  if (dir.y < -0.005) {
    sky = mix(vec3(0.055, 0.231, 0.290), vec3(0.043, 0.239, 0.290), clamp(-dir.y * 4.0, 0.0, 1.0));
  }

  gl_FragColor = vec4(sky, 1.0);
}
`
