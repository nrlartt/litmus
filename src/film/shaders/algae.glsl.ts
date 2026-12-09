export const ALGAE_VERTEX = /* glsl */ `
attribute vec3 aColor;
attribute float aEmissive;
attribute float aSeed;

uniform float uTime;

varying vec3 vColor;
varying float vEmissive;
varying vec3 vWorldPos;
varying float vHeightT;

void main() {
  // PlaneGeometry(0.12, 1, 1, 12) shifted in geometry setup so y in [0..1]
  float h = clamp(position.y, 0.0, 1.0);
  vHeightT = h;

  vec3 localPos = position;
  localPos.x += sin(uTime * 1.3 + aSeed) * 0.12 * h * h;
  localPos.z += cos(uTime * 1.1 + aSeed * 1.7) * 0.08 * h * h;

  vec4 worldPos = modelMatrix * instanceMatrix * vec4(localPos, 1.0);
  vWorldPos = worldPos.xyz;
  vColor = aColor;
  vEmissive = aEmissive;

  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`

export const ALGAE_FRAGMENT = /* glsl */ `
uniform vec3 uCamPos;

varying vec3 vColor;
varying float vEmissive;
varying vec3 vWorldPos;
varying float vHeightT;

void main() {
  vec3 col = vColor * (0.65 + 0.45 * vHeightT) + vColor * vEmissive;

  // Exponential underwater fog per §10.3: mix(color, #0F5F68, 1 - exp(-0.12 * depthBelowSurface * viewDist))
  float viewDist = length(uCamPos - vWorldPos);
  float depthBelow = max(0.0, -vWorldPos.y);
  float fogAmt = 1.0 - exp(-0.045 * depthBelow * viewDist);
  vec3 fogCol = vec3(0.059, 0.373, 0.408); // #0F5F68

  col = mix(col, fogCol, clamp(fogAmt, 0.0, 0.92));
  gl_FragColor = vec4(col, 1.0);
}
`
