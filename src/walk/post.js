// Scene -> half-float target (MSAA, so point edges feather through alpha-to-coverage),
// bright parts -> half-res bloom with a few blur passes, then one composite pass
// that adds the bloom, tone maps, applies the shared split-tone grade
// (shadows lean plum, highlights lean cream), a vertical wipe mask and grain.
import * as THREE from 'three';

const quadVS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export class Post {
  constructor(renderer, { samples = 4, blurPasses = 3 } = {}) {
    this.r = renderer;
    const ht = renderer.capabilities.isWebGL2 && renderer.extensions.has('EXT_color_buffer_float') ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.type = ht;
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: ht, samples, depthBuffer: true });
    this.wipeRT = null; // optional second image for the dawn wipe
    this.a = new THREE.WebGLRenderTarget(4, 4, { type: ht });
    this.b = new THREE.WebGLRenderTarget(4, 4, { type: ht });
    this.blurPasses = blurPasses;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.scene = new THREE.Scene(); this.scene.add(this.quad);
    this.bright = new THREE.ShaderMaterial({
      uniforms: { tSrc: { value: null }, uThresh: { value: 0.95 } }, vertexShader: quadVS,
      // a single non-finite pixel would smear into a rectangle through the separable blur: drop it
      fragmentShader: 'uniform sampler2D tSrc; uniform float uThresh; varying vec2 vUv; void main(){ vec3 c = texture2D(tSrc, vUv).rgb; float l = max(c.r, max(c.g, c.b)); if (!(l >= 0.0 && l < 1.0e4)) { c = vec3(0.0); l = 0.0; } c = min(c, vec3(24.0)); gl_FragColor = vec4(c * smoothstep(uThresh, uThresh + 0.6, l), 1.0); }',
    });
    this.blur = new THREE.ShaderMaterial({
      uniforms: { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } }, vertexShader: quadVS,
      fragmentShader: `uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;
        void main(){ vec3 c = texture2D(tSrc, vUv).rgb * 0.227;
          c += (texture2D(tSrc, vUv + uDir * 1.385).rgb + texture2D(tSrc, vUv - uDir * 1.385).rgb) * 0.316;
          c += (texture2D(tSrc, vUv + uDir * 3.231).rgb + texture2D(tSrc, vUv - uDir * 3.231).rgb) * 0.070;
          gl_FragColor = vec4(c, 1.0); }`,
    });
    this.comp = new THREE.ShaderMaterial({
      uniforms: {
        tSrc: { value: null }, tBloom: { value: null }, tWipe: { value: null }, uWipe: { value: -1 }, uBloom: { value: 0.85 },
        uShadow: { value: new THREE.Color('#55286F') }, uHigh: { value: new THREE.Color('#FBF3EE') }, uGrade: { value: 1 },
        uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uExposure: { value: 1.12 },
        uFront: { value: new THREE.Color('#E9A8B8') }, uGold: { value: new THREE.Color('#C9A24B') }, uVig: { value: 0.35 },
      },
      vertexShader: quadVS,
      fragmentShader: /* glsl */`
        uniform sampler2D tSrc, tBloom, tWipe; uniform float uWipe, uBloom, uGrade, uTime, uExposure, uVig;
        uniform vec3 uShadow, uHigh, uFront, uGold; uniform vec2 uRes; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        vec3 tone(vec3 c){ // hue-preserving soft shoulder above 0.6, very bright light goes toward white
          c *= uExposure; float m = max(c.r, max(c.g, c.b));
          if (m <= 0.6) return c;
          float t = 0.6 + 0.4 * (1.0 - exp(-(m - 0.6) / 0.4));
          return mix(c * (t / m), vec3(t), smoothstep(1.2, 4.0, m) * 0.7); }
        void main(){
          vec3 c0 = texture2D(tSrc, vUv).rgb, b0 = texture2D(tBloom, vUv).rgb;
          float m0 = max(c0.r, max(c0.g, c0.b)), mb = max(b0.r, max(b0.g, b0.b));
          if (!(m0 >= 0.0 && m0 < 1.0e4)) c0 = vec3(0.0);
          if (!(mb >= 0.0 && mb < 1.0e4)) b0 = vec3(0.0);
          vec3 c = c0 + b0 * uBloom;
          c = tone(c);
          float l = dot(c, vec3(0.299, 0.587, 0.114));
          c = mix(c, c * (0.75 + 0.5 * uShadow), (1.0 - smoothstep(0.0, 0.55, l)) * 0.35 * uGrade);
          c = mix(c, c * (0.85 + 0.15 * uHigh) + uHigh * 0.04, smoothstep(0.55, 1.0, l) * 0.5 * uGrade);
          if (uWipe > -0.5) { // vertical wipe, bottom to top: below the front shows this image, above shows tWipe
            vec2 px = vUv * uRes;
            float e = vUv.y + (vn(px / 22.0 + vec2(0.0, uTime * 0.6)) - 0.5) * 0.08 + (vn(px / 90.0) - 0.5) * 0.05;
            float m = 1.0 - smoothstep(uWipe - 0.04, uWipe + 0.04, e);
            vec3 other = tone(texture2D(tWipe, vUv).rgb);
            float front = exp(-pow((e - uWipe) / 0.06, 2.0));
            c = mix(other, c, m);
            c = mix(c, mix(uGold, uFront, 0.55) * 1.1, front * 0.75);
          }
          vec2 q = vUv - 0.5; c *= 1.0 - dot(q, q) * uVig;
          c += (h(vUv * uRes + uTime) - 0.5) * 0.018;
          gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
        }`,
    });
  }

  setSize(w, h, dpr) {
    const W = Math.round(w * dpr), H = Math.round(h * dpr);
    this.main.setSize(W, H);
    this.a.setSize(Math.max(1, W >> 1), Math.max(1, H >> 1)); this.b.setSize(Math.max(1, W >> 1), Math.max(1, H >> 1));
    this.comp.uniforms.uRes.value.set(W, H);
    this.hw = W >> 1; this.hh = H >> 1;
  }

  // the second image for the dawn wipe (drawn by the caller into this target)
  wipeTarget() {
    if (!this.wipeRT) this.wipeRT = new THREE.WebGLRenderTarget(this.main.width, this.main.height, { type: this.type, samples: this.main.samples, depthBuffer: true });
    if (this.wipeRT.width !== this.main.width || this.wipeRT.height !== this.main.height) this.wipeRT.setSize(this.main.width, this.main.height);
    return this.wipeRT;
  }

  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }

  // draw(fn): fn renders the 3D scene into the bound target
  render(drawScene, t, wipeTexture = null) {
    const r = this.r;
    r.setRenderTarget(this.main); drawScene();
    // bloom at half resolution; skipped while the frame rate is struggling (the
    // composite keeps the same program, it just reads no bloom)
    const cu = this.comp.uniforms;
    if (!this.skipBloom) {
      this.bright.uniforms.tSrc.value = this.main.texture; this.pass(this.bright, this.a);
      for (let i = 0; i < this.blurPasses; i++) {
        const s = 1 + i;
        this.blur.uniforms.tSrc.value = this.a.texture; this.blur.uniforms.uDir.value.set(s / this.hw, 0); this.pass(this.blur, this.b);
        this.blur.uniforms.tSrc.value = this.b.texture; this.blur.uniforms.uDir.value.set(0, s / this.hh); this.pass(this.blur, this.a);
      }
      if (cu.uBloom.value === 0 && this.bloomK != null) cu.uBloom.value = this.bloomK;
    } else if (cu.uBloom.value !== 0) { this.bloomK = cu.uBloom.value; cu.uBloom.value = 0; }
    cu.tSrc.value = this.main.texture; cu.tBloom.value = this.a.texture; cu.uTime.value = t;
    cu.tWipe.value = wipeTexture; if (!wipeTexture) cu.uWipe.value = -1;
    this.pass(this.comp, null);
  }
}
