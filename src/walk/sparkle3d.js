// Gold sparkle in the room (round 4.5): a world-space point system that starts at the
// object and spirals up and out around it, depth-tested so furniture and walls hide the
// dots behind them, additive and bright enough to bloom. About a third of the screen high
// and wide at the viewing distance, hundreds of gold dots, a slow bright core, a few long
// four-point glints, fading over about five seconds. No rings, no full-screen flash.
// Three variants tied to the three sounds (random, never the same twice in a row), each
// with its own rotation and spiral direction:
//   sweep:   one wide spiral that climbs and opens out
//   whoosh:  a punchy pop outward, then a slow drift upward
//   glitter: builds gradually into three interwoven spirals
// Every position is computed in the vertex shader from per-dot seeds and the burst's
// uniforms: no per-frame allocation or upload. A small pool, built before the warm-up
// so the program is compiled with everything else. Reduce motion: no effect, no sound.
import * as THREE from 'three';

export const VARIANTS = ['sparkle_sweep', 'sparkle_whoosh', 'sparkle_glitter'];
export const PEAK = { sparkle_sweep: 0.37, sparkle_whoosh: 0.41, sparkle_glitter: 0.87 };
const LIFE = 5.2, GLINTS = 4;

export function makeSparkle3D(shared, { phone = false, pool = 3 } = {}) {
  const N = phone ? 260 : 460, M = N + GLINTS + 1;
  const seeds = new Float32Array(M * 4), kind = new Float32Array(M);
  const pos = new Float32Array(M * 3); // unused (positions come from the seeds), but three wants one
  for (let i = 0; i < M; i++) {
    seeds.set([Math.pow(Math.random(), 0.8), Math.random(), Math.random(), Math.random()], i * 4);
    kind[i] = i < N ? (i % 3) + (Math.random() < 0.14 ? 0.5 : 0) : i < N + GLINTS ? 10 + (i - N) : 20;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aS', new THREE.BufferAttribute(seeds, 4));
  geo.setAttribute('aK', new THREE.BufferAttribute(kind, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
  const vs = /* glsl */`
    attribute vec4 aS; attribute float aK;
    uniform vec3 uO; uniform float uT, uV, uRot, uDir, uW, uH, uPeak, uProj, uDot;
    varying float vA, vK, vR;
    float ease(float x) { x = clamp(x, 0.0, 1.0); return 1.0 - pow(1.0 - x, 3.0); }
    void main() {
      float t = uT, s = aS.x, j = (aS.y - 0.5) * 0.9, ph = aS.z * 6.2832, q = aS.w;
      vK = aK >= 19.5 ? 2.0 : aK >= 9.5 ? 1.0 : 0.0; vR = 0.0;
      if (t < 0.0 || t > ${LIFE.toFixed(1)}) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vA = 0.0; return; }
      float env = t < uPeak ? pow(t / uPeak, 1.4) : t < uPeak + 0.5 ? 1.0 : exp(-((t - uPeak - 0.5) / (${LIFE.toFixed(1)} - uPeak - 0.5)) * 2.5);
      vec3 p = vec3(0.0); float al = 1.0, sz = uDot * (aK - floor(aK) > 0.25 ? 2.0 : 1.0) * (0.8 + 0.5 * q);
      if (vK > 1.5) { // the slow bright core, just above the object
        p = vec3(0.0, uH * 0.08, 0.0); sz = uW * (0.34 + 0.05 * sin(t * 1.6)); al = 0.9;
      } else if (vK > 0.5) { // four-point glints around the brightest moment
        float k = aK - 10.0, d = k * 0.35 + q * 0.3, u = (t - uPeak - d) / 1.4;
        al = u > 0.0 && u < 1.0 ? sin(u * 3.14159) : 0.0;
        float a = uRot + k * 1.9 + j;
        p = vec3(cos(a) * uW * 0.42 * (0.5 + s), uH * (0.15 + 0.65 * aS.y), sin(a) * uW * 0.42 * (0.5 + s));
        sz = uW * (0.35 + 0.35 * q) * al; vR = q * 6.2832 + u * 0.4;
      } else if (uV < 0.5) { // sweep: one wide spiral climbing and opening out
        float u = min(1.0, ease(t / 2.4) * 1.08 - s * 0.08), along = s * max(0.0, u);
        float ang = uRot + uDir * (s * 7.5 + t * 1.1) + j;
        float rad = uW * 0.5 * (0.12 + 0.88 * along) * (0.85 + 0.15 * sin(t + ph));
        p = vec3(cos(ang) * rad, uH * along + t * 0.012 * uH, sin(ang) * rad);
        al = u > s * 0.9 ? 1.0 : 0.0;
      } else if (uV < 1.5) { // whoosh: pop outward fast, then drift upward and spread
        float pop = ease(t / 0.45), drift = max(0.0, t - 0.35), k = 0.4 + q;
        float ang = uRot + aS.y * 6.2832 + uDir * drift * 0.35 * k;
        float rad = uW * 0.5 * (0.25 + 0.85 * aS.z) * (0.75 * pop + 0.25 * ease(drift / 3.0));
        p = vec3(cos(ang) * rad, pop * uH * 0.14 * k + drift * uH * 0.12 * (0.5 + k), sin(ang) * rad);
      } else { // glitter: three interwoven spirals that build up dot by dot
        float arm = floor(aK), appear = s * 2.1;
        al = ease((t - appear) / 0.5);
        float ang = uRot + uDir * (s * 9.0 + t * 0.9) + arm * 2.094 + j * 0.4;
        float rad = uW * 0.5 * (0.2 + 0.7 * s) * (0.9 + 0.1 * sin(t * 0.8 + arm));
        p = vec3(cos(ang) * rad, uH * s * ease((t - appear) / 0.8 + 0.4), sin(ang) * rad);
      }
      float tw = vK > 0.5 ? 1.0 : 0.6 + 0.4 * sin(t * 10.0 + ph); // about 1.6 a second
      vA = env * tw * al;
      vec4 mv = viewMatrix * vec4(uO + p, 1.0);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = vA < 0.01 ? 0.0 : clamp(sz * uProj / max(-mv.z, 0.05), 1.5, 256.0);
    }`;
  const fs = /* glsl */`
    varying float vA, vK, vR;
    void main() {
      vec2 c = (gl_PointCoord - 0.5) * 2.0; float r = length(c), a;
      vec3 col;
      if (vK > 1.5) { // core: a warm soft glow
        a = exp(-r * r * 5.0) * 0.55 + exp(-r * r * 40.0) * 0.6; col = mix(vec3(1.0, 0.62, 0.2), vec3(1.0, 0.95, 0.8), exp(-r * r * 30.0));
      } else if (vK > 0.5) { // glint: a long four-point star (and a shorter diagonal pair)
        float cs = cos(vR), sn = sin(vR); vec2 g = vec2(cs * c.x - sn * c.y, sn * c.x + cs * c.y);
        vec2 h = vec2(g.x + g.y, g.x - g.y) * 0.7071;
        a = exp(-abs(g.y) * 60.0) * (1.0 - abs(g.x)) + exp(-abs(g.x) * 60.0) * (1.0 - abs(g.y));
        a += 0.5 * (exp(-abs(h.y) * 60.0) * max(0.0, 1.0 - abs(h.x) * 1.8) + exp(-abs(h.x) * 60.0) * max(0.0, 1.0 - abs(h.y) * 1.8));
        a += exp(-r * r * 60.0); col = vec3(1.0, 0.94, 0.8);
      } else { // dot: a gold dot with a brighter center
        if (r > 1.0) discard;
        a = 1.0 - smoothstep(0.55, 1.0, r); col = mix(vec3(0.95, 0.62, 0.22), vec3(1.0, 0.97, 0.86), exp(-r * r * 6.0));
      }
      a *= vA; if (a < 0.01) discard;
      gl_FragColor = vec4(col * a * 2.6, 1.0); // additive, above the bloom threshold
    }`;
  const group = new THREE.Group();
  const slots = Array.from({ length: pool }, () => {
    const u = { uO: { value: new THREE.Vector3() }, uT: { value: -1 }, uV: { value: 0 }, uRot: { value: 0 }, uDir: { value: 1 }, uW: { value: 1 }, uH: { value: 1 }, uPeak: { value: 0.4 }, uProj: shared.uProj, uDot: { value: 0.01 } };
    const m = new THREE.Points(geo, new THREE.ShaderMaterial({ uniforms: u, vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending }));
    m.frustumCulled = false; m.renderOrder = 3; group.add(m);
    return { u, t0: -99 };
  });
  let last = null, next = 0;
  const V = new THREE.Vector3();
  return {
    group,
    // where: the object's world position; cam: the camera (for the size at that distance)
    fire(where, cam, { size = 1 } = {}) {
      const v = VARIANTS.filter((k) => k !== last)[Math.floor(Math.random() * 2)]; last = v;
      const s = slots[next]; next = (next + 1) % slots.length;
      const dist = Math.max(0.6, V.copy(where).distanceTo(cam.position));
      const viewH = 2 * dist * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
      const H = viewH * 0.34 * size, W = Math.min(H * 1.05, viewH * cam.aspect * 0.34);
      Object.assign(s, { t0: performance.now() / 1000 });
      s.u.uO.value.copy(where); s.u.uT.value = 0; s.u.uV.value = VARIANTS.indexOf(v);
      s.u.uRot.value = Math.random() * Math.PI * 2; s.u.uDir.value = Math.random() < 0.5 ? -1 : 1;
      s.u.uW.value = W; s.u.uH.value = H; s.u.uPeak.value = PEAK[v]; s.u.uDot.value = viewH * (phone ? 0.0085 : 0.0068);
      return v;
    },
    update() {
      const now = performance.now() / 1000;
      for (const s of slots) s.u.uT.value = now - s.t0 > LIFE + 0.2 ? -1 : now - s.t0;
    },
  };
}
