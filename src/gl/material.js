// Every 3D object draws into a small "data" target instead of color:
//   R = brightness (lit albedo + glow), G = depth 0..1, B = hue code, A = coverage.
// The halftone pass turns that into dots and picks the palette.
import * as THREE from 'three';

export const HUE = { neutral: 0, peri: 2, burgundy: 4, red: 6, gold: 8, cream: 1 };

export const shared = {
  uNear: { value: 8 },
  uFar: { value: 60 },
  uLight: { value: new THREE.Vector3(-0.4, 0.75, 0.8).normalize() },
  uTime: { value: 0 },
};

const vert = /* glsl */`
  varying vec3 vN;
  varying float vZ;
  varying vec3 vW;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xyz;
    vN = normalize(mat3(modelMatrix) * normal);
    vec4 mv = viewMatrix * w;
    vZ = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;
const frag = /* glsl */`
  uniform float uBase, uHue, uGlow, uPulse, uOpacity, uNear, uFar, uTime, uStripe;
  uniform vec3 uLight;
  varying vec3 vN;
  varying float vZ;
  varying vec3 vW;
  void main() {
    if (uOpacity < 0.01) discard;
    vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
    float dif = max(dot(n, uLight), 0.0);
    float hemi = 0.5 + 0.5 * n.y;
    float lum = uBase * (0.3 + 0.58 * dif + 0.14 * hemi);
    if (uStripe > 0.0) lum *= 0.82 + 0.18 * step(0.5, fract(vW.y * uStripe));
    lum = clamp(lum + uGlow - uPulse * 0.28, 0.0, 1.0);
    float depth = clamp((vZ - uNear) / (uFar - uNear), 0.0, 1.0);
    gl_FragColor = vec4(lum, depth, uHue / 8.0, uOpacity);
  }
`;

const cache = new Map();
export function dotMat({ base = 0.7, hue = 'neutral', glow = 0, side = THREE.FrontSide, stripe = 0 } = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: vert,
    fragmentShader: frag,
    side,
    uniforms: {
      uBase: { value: base },
      uHue: { value: typeof hue === 'number' ? hue : HUE[hue] },
      uGlow: { value: glow },
      uPulse: { value: 0 },
      uOpacity: { value: 1 },
      uStripe: { value: stripe },
      uNear: shared.uNear, uFar: shared.uFar, uLight: shared.uLight, uTime: shared.uTime,
    },
  });
}

// Reuse identical static materials.
export function mat(base, hue = 'neutral', glow = 0) {
  const k = `${base}|${hue}|${glow}`;
  if (!cache.has(k)) cache.set(k, dotMat({ base, hue, glow }));
  return cache.get(k);
}

// Give an object its own materials (so pulsing / animating it never touches
// another prop that happens to share a cached material).
export function own(obj) {
  const map = new Map();
  obj.traverse((o) => {
    if (!o.isMesh || !o.material?.uniforms) return;
    let m = map.get(o.material);
    if (!m) {
      m = o.material.clone();
      for (const k of Object.keys(shared)) m.uniforms[k] = shared[k];
      map.set(o.material, m);
    }
    o.material = m;
  });
  // props keep handles to some materials in userData: point them at the copies
  const fix = (v) => (map.has(v) ? map.get(v) : Array.isArray(v) ? v.map(fix) : v);
  obj.traverse((o) => { for (const k of Object.keys(o.userData)) o.userData[k] = fix(o.userData[k]); });
  return obj;
}
