export const GOD_RAYS_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

export const GOD_RAYS_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uOpacity;
uniform vec3 uColor;
varying vec2 vUv;

void main() {
  // Smooth Gaussian-like lateral feathering so edges disappear completely into water
  float horizFade = pow(sin(clamp(vUv.x, 0.0, 1.0) * 3.14159265), 2.6);

  // Taper width subtly toward bottom and fade cleanly before water surface (vUv.y = 1)
  float vertFade = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.72, vUv.y);

  // Animated internal shimmer ribbons
  float shimmer1 = 0.65 + 0.35 * sin(vUv.x * 11.0 + uTime * 0.75 + vUv.y * 2.5);
  float shimmer2 = 0.75 + 0.25 * cos(vUv.x * 7.0 - uTime * 0.55);

  float alpha = horizFade * vertFade * shimmer1 * shimmer2 * uOpacity;
  gl_FragColor = vec4(uColor, clamp(alpha, 0.0, 0.85));
}
`
