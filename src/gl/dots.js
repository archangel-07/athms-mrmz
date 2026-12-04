// One canvas, one loop. Scenes render into tiny data targets; a full-screen
// pass turns them into a drifting halftone with concentric ripples.
import * as THREE from 'three';
import { shared } from './material.js';

// Palette hexes go straight to the screen, no linear conversion.
THREE.ColorManagement.enabled = false;

const C = (h) => new THREE.Color(h);
const halftoneFrag = /* glsl */`
  precision highp float;
  uniform sampler2D tA, tB;
  uniform vec2 uRes, uTexA, uTexB;
  uniform float uDimB, uCell, uTime, uMotion, uMix, uSweep, uSweepOn, uStyleA, uStyleB, uScatterA, uScatterB, uBeamI, uDust;
  uniform vec4 uRip[4];
  uniform vec4 uBeam[3];
  uniform vec3 uBeamW;
  uniform vec3 uLightCol;
  uniform vec3 cPaper, cMist, cLilac, cPurple, cPeri, cPlum, cNight, cBurg, cRed, cGold;
  varying vec2 vUv;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  vec2 hash2(vec2 p) { return vec2(hash(p), hash(p + 19.19)); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }

  // returns r (cell units), color, alpha; bg comes from style
  void shade(sampler2D t, vec2 tex, vec2 suv, float style, float dim, vec2 cid, float beam,
             out float r, out vec3 col, out float a, out vec3 bg) {
    vec4 s = texture2D(t, suv);
    float cov = s.a;
    float depth = s.g;
    float lum = s.r * dim;
    int hue = int(floor(s.b * 8.0 + 0.5));

    // edges: silhouette or a jump in depth toward a farther neighbor
    float edge = 0.0;
    if (cov > 0.5) {
      vec2 o = tex * 1.5;
      vec4 n1 = texture2D(t, suv + vec2(o.x, 0.0));
      vec4 n2 = texture2D(t, suv - vec2(o.x, 0.0));
      vec4 n3 = texture2D(t, suv + vec2(0.0, o.y));
      vec4 n4 = texture2D(t, suv - vec2(0.0, o.y));
      float mc = min(min(n1.a, n2.a), min(n3.a, n4.a));
      edge = step(mc, 0.35);
      float th = 0.018 + depth * 0.02;
      edge = max(edge, step(th, max(max(n1.g, n2.g), max(n3.g, n4.g)) - depth));
    }

    float twinkle = vnoise(cid * 0.13 + uTime * 0.05);
    float h = hash(cid);
    float dscale = mix(1.06, 0.6, depth);
    float covF = smoothstep(0.0, 1.0, cov);

    // ---- day: paper, lilac ramp ----
    vec3 bgD = cPaper;
    float rD; vec3 colD; float aD = 1.0;
    if (cov < 0.02) {
      rD = 0.055 + 0.07 * twinkle * step(0.35, h);
      colD = cLilac; aD = 0.5;
      rD = max(rD, (0.08 + 0.17 * beam) * step(0.02, beam));
      colD = mix(colD, uLightCol, beam * 0.7);
    } else {
      float ink = clamp(1.0 - lum, 0.0, 1.0);
      rD = (hue == 1 ? mix(0.06, 0.5, pow(ink, 1.1)) : mix(0.22, 0.66, pow(ink, 0.8))) * dscale * covF;
      if (hue == 1) colD = mix(cLilac, cPurple, min(1.0, ink * 1.1));
      else if (hue == 2) colD = mix(cPeri, cPlum, ink * 0.85);
      else if (hue == 4) colD = mix(cLilac, cBurg, smoothstep(0.05, 0.6, ink));
      else if (hue == 6) colD = mix(cLilac, cRed, smoothstep(0.05, 0.55, ink));
      else if (hue == 8) colD = cGold;
      else colD = ink < 0.5 ? mix(cLilac, cPurple, ink * 2.0) : mix(cPurple, cPlum, (ink - 0.5) * 2.0);
      if (edge > 0.5) {
        rD = max(rD, 0.47 * dscale * covF);
        colD = (hue == 4 || hue == 6) ? cBurg : (hue == 8 ? cGold : mix(colD, cPlum, 0.92));
      }
      colD = mix(colD, cMist, depth * 0.22);
      aD = mix(1.0, 0.85, depth);
      rD *= 1.0 + 0.4 * beam;
      colD = mix(colD, uLightCol, beam * 0.35);
    }

    // ---- night: violet, white dots, no glow ----
    vec3 bgN = cNight;
    float rN; vec3 colN; float aN = 1.0;
    if (cov < 0.02) {
      float star = step(0.955, h);
      rN = 0.05 + 0.06 * twinkle + star * (0.08 + 0.06 * sin(uTime * 0.7 + h * 50.0));
      colN = mix(cLilac, cPaper, star); aN = 0.45 + 0.4 * star;
      rN = max(rN, uDust * 0.0);
    } else {
      rN = mix(0.07, 0.58, pow(lum, 0.9)) * dscale * covF;
      colN = mix(cPurple, cPaper, smoothstep(0.15, 0.75, lum));
      if (hue == 4 || hue == 6) colN = mix(colN, cLilac, 0.5);
      if (hue == 8) colN = cGold;
      if (edge > 0.5) { rN = max(rN, 0.26 * dscale * covF); colN = mix(colN, cMist, 0.6); }
      aN = mix(1.0, 0.55, depth);
    }

    r = mix(rD, rN, style);
    col = mix(colD, colN, style);
    a = mix(aD, aN, style);
    bg = mix(bgD, bgN, style);
  }

  float beamAt(vec2 frag) {
    float b = 0.0;
    for (int i = 0; i < 3; i++) {
      vec4 B = uBeam[i];
      vec2 ab = B.zw - B.xy;
      float L = length(ab);
      if (L < 1.0) continue;
      vec2 dir = ab / L;
      vec2 pa = frag - B.xy;
      float along = dot(pa, dir) / L;
      float across = abs(dot(pa, vec2(-dir.y, dir.x)));
      float w = uBeamW[i] * (1.0 + along * 0.6);
      float band = smoothstep(w, w * 0.35, across) * smoothstep(-0.05, 0.12, along) * smoothstep(1.15, 0.55, along);
      float flick = 0.75 + 0.25 * vnoise(vec2(across / (w + 1.0) * 3.0 - uTime * 0.25, along * 2.0 + uTime * 0.1));
      b = max(b, band * flick);
    }
    return b * uBeamI;
  }

  void main() {
    vec2 frag = gl_FragCoord.xy;
    // concentric ripples
    vec2 disp = vec2(0.0);
    float rip = 0.0;
    for (int i = 0; i < 4; i++) {
      vec4 R = uRip[i];
      float age = uTime - R.z;
      if (age < 0.0 || age > 3.2 || R.w <= 0.0) continue;
      vec2 d = frag - R.xy;
      float dist = length(d) + 1e-3;
      float x = dist - age * min(uRes.x, uRes.y) * 0.42;
      float env = exp(-max(x, 0.0) * max(x, 0.0) / (uCell * uCell * 9.0)) * exp(-max(-x, 0.0) / (uCell * 14.0));
      env *= (1.0 - age / 3.2) * R.w;
      float wave = sin(x / (uCell * 2.6) * 6.2831);
      disp += (d / dist) * wave * env * uCell * 0.5;
      rip += wave * env;
    }
    vec2 p = frag + disp * uMotion;
    vec2 cid = floor(p / uCell);
    vec2 local = fract(p / uCell) - 0.5;
    float t = uTime * uMotion;
    vec2 wob = (vec2(vnoise(cid * 0.31 + t * 0.33), vnoise(cid * 0.31 + 17.0 + t * 0.33)) - 0.5) * 0.34 * uMotion;
    vec2 center = (cid + 0.5) * uCell;
    vec2 waft = (vec2(vnoise(cid * 0.045 + t * 0.06), vnoise(cid * 0.045 + 40.0 + t * 0.06)) - 0.5) * uCell * 1.1 * uMotion;
    vec2 suv = (center + waft) / uRes;

    float beam = beamAt(center);

    // which layer: plain mix or a diagonal sweep with a soft noisy front
    float m = uMix;
    float front = 0.0;
    if (uSweepOn > 0.5) {
      // vertical wipe, bottom to top, with a soft noisy edge
      float c = center.y / uRes.y + (vnoise(cid * 0.09 + vec2(0.0, uTime * 0.2)) - 0.5) * 0.08 + (vnoise(cid * 0.025) - 0.5) * 0.05;
      m = 1.0 - smoothstep(uSweep - 0.045, uSweep + 0.045, c);
      front = exp(-pow((c - uSweep) / 0.07, 2.0));
    }

    float r = 0.0, a = 1.0; vec3 col = cPaper, bg = cPaper;
    if (m < 0.999) {
      vec2 sa = suv + (hash2(cid) - 0.5) * uScatterA * 0.4;
      shade(tA, uTexA, sa, uStyleA, 1.0, cid, beam, r, col, a, bg);
      r *= 1.0 - uScatterA * 0.45;
    }
    if (m > 0.001) {
      float r2, a2; vec3 c2, b2;
      vec2 sb = suv + (hash2(cid + 3.3) - 0.5) * uScatterB * 0.4;
      shade(tB, uTexB, sb, uStyleB, uDimB, cid, beam, r2, c2, a2, b2);
      r2 *= 1.0 - uScatterB * 0.45;
      r = mix(r, r2, m); col = mix(col, c2, m); a = mix(a, a2, m); bg = mix(bg, b2, m);
    }
    if (front > 0.001) {
      col = mix(col, mix(cGold, cLilac, 0.35), front * 0.8);
      r = max(r, 0.18 * front) * (1.0 + 0.5 * front);
      a = max(a, front);
    }
    r *= 1.0 + 0.3 * rip * uMotion;
    float d = length(local - wob);
    float soft = 1.3 / uCell;
    float cov = 1.0 - smoothstep(r - soft, r + soft, d);
    gl_FragColor = vec4(mix(bg, col, cov * a), 1.0);
  }
`;

export class Dots {
  constructor(canvas) {
    const r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!r.getContext()) throw new Error('no webgl');
    r.autoClear = false;
    r.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.r = r;
    this.phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;
    this.maxDpr = Math.min(window.devicePixelRatio || 1, this.phone ? 1.5 : 2);
    this.dpr = this.maxDpr;
    this.density = 1; // >1 = more, smaller dots
    this.quality = 0; // 0 best ... 4 lowest
    this.mkTarget = () => new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true, type: THREE.UnsignedByteType });
    this.tA = this.mkTarget();
    this.tB = this.mkTarget();
    const u = this.u = {
      tA: { value: this.tA.texture }, tB: { value: this.tB.texture },
      uRes: { value: new THREE.Vector2(1, 1) }, uTexA: { value: new THREE.Vector2() }, uTexB: { value: new THREE.Vector2() },
      uCell: { value: 10 }, uTime: shared.uTime, uMotion: { value: 1 },
      uMix: { value: 0 }, uSweep: { value: 0 }, uSweepOn: { value: 0 },
      uDimB: { value: 1 }, uStyleA: { value: 1 }, uStyleB: { value: 0 }, uScatterA: { value: 0 }, uScatterB: { value: 0 },
      uRip: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, -99, 0)) },
      uBeam: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, uBeamW: { value: new THREE.Vector3() }, uBeamI: { value: 0 },
      uLightCol: { value: C('#FBF3EE') }, uDust: { value: 0 },
      cPaper: { value: C('#FBF3EE') }, cMist: { value: C('#E9DDF5') }, cLilac: { value: C('#BC96E6') }, cPurple: { value: C('#A379C9') },
      cPeri: { value: C('#ADB9E3') }, cPlum: { value: C('#55286F') }, cNight: { value: C('#210B2C') }, cBurg: { value: C('#690017') },
      cRed: { value: C('#A4031F') }, cGold: { value: C('#C9A24B') },
    };
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: u, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: halftoneFrag,
    }));
    this.quadScene = new THREE.Scene(); this.quadScene.add(this.quad);
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.ripI = 0;
    this.fixed = /[?&]q=fixed/.test(location.search);
    this.frameTimes = [];
    this.resize();
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.w = w; this.h = h;
    this.r.setPixelRatio(this.dpr);
    this.r.setSize(w, h, false);
    const cellCss = Math.min(Math.max(Math.min(w, h) / 70, 5.2), 9.5) / this.density * (1 + this.quality * 0.12);
    this.cellCss = cellCss;
    const cellPx = cellCss * this.dpr;
    this.u.uCell.value = cellPx;
    this.u.uRes.value.set(w * this.dpr, h * this.dpr);
    this.cols = Math.ceil(w / cellCss); this.rows = Math.ceil(h / cellCss);
    const ss = this.quality >= 3 ? 1.5 : 2;
    const tw = Math.ceil(this.cols * ss), th = Math.ceil(this.rows * ss);
    this.tA.setSize(tw, th); this.tB.setSize(tw, th);
    this.u.uTexA.value.set(1 / tw, 1 / th); this.u.uTexB.value.set(1 / tw, 1 / th);
  }

  setDensity(d) { this.density = d; this.resize(); }

  ripple(x, y, amp = 1) {
    const v = this.u.uRip.value[this.ripI++ % 4];
    v.set(x * this.dpr, (this.h - y) * this.dpr, this.u.uTime.value, amp);
  }

  // layer: { scene, camera, overlay? }
  render(A, B) {
    const r = this.r;
    const needA = this.u.uSweepOn.value > 0.5 || this.u.uMix.value < 0.999;
    const needB = B && (this.u.uSweepOn.value > 0.5 || this.u.uMix.value > 0.001);
    r.setClearColor(0x000000, 0);
    if (A && needA) { r.setRenderTarget(this.tA); r.clear(); r.render(A.scene, A.camera); }
    if (needB) { r.setRenderTarget(this.tB); r.clear(); r.render(B.scene, B.camera); }
    r.setRenderTarget(null);
    r.clear();
    r.render(this.quadScene, this.quadCam);
    const top = needB && this.u.uMix.value > 0.5 ? B : A;
    if (top?.overlay) r.render(top.overlay, top.camera);
  }

  // Called once per frame with the frame's duration. Steps quality down when
  // a phone can't keep up, and back up once if there's lots of headroom.
  adapt(dt) {
    if (dt > 0.25 || this.fixed) return; // tab switch etc.
    const f = this.frameTimes; f.push(dt);
    if (f.length < 90) return;
    const avg = f.reduce((a, b) => a + b, 0) / f.length; f.length = 0;
    if (avg > 1 / 34 && this.quality < 4) {
      this.quality++;
      if (this.quality <= 2) this.dpr = Math.max(1, this.dpr - 0.25);
      this.resize();
      console.info('[dots] quality down', this.quality, avg.toFixed(4));
    } else if (avg < 1 / 75 && this.quality > 0 && !this.climbed) {
      this.climbed = true;
      this.quality--;
      this.dpr = Math.min(this.maxDpr, this.dpr + 0.25);
      this.resize();
    }
  }
}
