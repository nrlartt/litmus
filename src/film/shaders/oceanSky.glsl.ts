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
  // Reference look ("Anchor" scene): slate storm ceiling, warm cream horizon band,
  // HDR sun disc that is the ONLY thing bright enough to bloom. All values LINEAR.
  vec3 dir = normalize(vWorldDir);
  vec3 sDir = normalize(uSunDir);
  float h = clamp(dir.y, 0.0, 1.0);
  float sunAlign = max(dot(dir, sDir), 0.0);

  vec3 cHorizon = vec3(0.62, 0.50, 0.33);    // warm cream haze
  vec3 cLow     = vec3(0.30, 0.29, 0.27);    // dusty grey
  vec3 cZenith  = vec3(0.045, 0.060, 0.080); // slate storm ceiling
  vec3 sky = mix(cHorizon, cLow, smoothstep(0.0, 0.10, h));
  sky = mix(sky, cZenith, smoothstep(0.08, 0.55, h));

  // Two stretched cloud layers on a virtual plane, darker underside, lit rims toward sun
  float planeY = max(0.035, dir.y);
  vec2 uv = dir.xz / planeY;
  vec2 drift = vec2(uTime * 0.010, uTime * 0.004);
  float c1 = fbm(uv * vec2(0.55, 1.6) + drift);
  float c2 = fbm(uv * vec2(1.3, 3.2) - drift * 1.7 + 7.3);
  float dens = smoothstep(0.38, 0.80, c1 * 0.65 + c2 * 0.45);
  dens *= smoothstep(0.015, 0.16, dir.y);
  float rim = pow(sunAlign, 6.0) * smoothstep(0.25, 0.65, c2);
  vec3 cloudDark = vec3(0.030, 0.036, 0.046);
  vec3 cloudLit  = vec3(0.80, 0.66, 0.46);
  vec3 cloudCol = mix(cloudDark, cloudLit, clamp(rim * 1.6 + pow(sunAlign, 18.0), 0.0, 1.0));
  sky = mix(sky, cloudCol, dens * 0.92);

  // Sun: wide warm glow + tight HDR disc (> 1.0 so only it blooms)
  sky += vec3(1.0, 0.78, 0.50) * (pow(sunAlign, 8.0) * 0.35 + pow(sunAlign, 64.0) * 0.9);
  float disc = smoothstep(0.99935, 0.9997, sunAlign);
  sky = mix(sky, vec3(9.0, 8.2, 6.6), disc);

  if (dir.y < -0.005) {
    sky = mix(vec3(0.010, 0.060, 0.070), vec3(0.004, 0.030, 0.040), clamp(-dir.y * 4.0, 0.0, 1.0));
  }
  gl_FragColor = vec4(sky, 1.0);
}
`
