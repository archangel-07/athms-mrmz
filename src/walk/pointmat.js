// The one material every point cloud shares. Points are lit per point (baked sun
// + AO, sky/ground fill, a few practical lights per zone, emissive), move with
// their music group, ripple from taps, and fade into the void's haze with distance.
//
// Two looks from one program (switched by uniforms, never a recompile):
//   dots  - the default: crisp opaque dots are the whole scene, the meshes only
//           write depth (so near dots hide far ones), the background is a void
//   classic (?classic=1) - the round 2 look: soft discs over dim solid surfaces
import * as THREE from 'three';

export const MAX_LIGHTS = 6;
export const PATH_N = 24; // points kept of a drag's path
// music groups, picked per dot at bake time from a hash of its position
export const GROUP = { regular: 0, light: 1, heavyV: 2, heavyH: 3, camera: 4 };

// The surfaces themselves, drawn dim and flat behind the points (classic look only),
// so gaps between dots read as the same surface in shadow instead of empty space.
export function makeBackingMaterial(color, u, side = THREE.FrontSide) {
  return new THREE.ShaderMaterial({ side,
    uniforms: { uColor: { value: new THREE.Color(color) }, uFogCol: u.uFogCol, uFogNear: u.uFogNear, uFogFar: u.uFogFar, uGlobalFade: u.uGlobalFade, uSky: u.uSky, uGround: u.uGround, uFill: u.uFill },
    polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 6,
    vertexShader: `varying vec3 vN; varying float vD; void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uColor, uFogCol, uSky, uGround; uniform float uFogNear, uFogFar, uGlobalFade, uFill; varying vec3 vN; varying float vD;
      void main(){ vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
        vec3 c = uColor * mix(uGround, uSky, n.y * 0.25 + 0.75) * uFill * 0.98; // the sky's fill only, as in the dots' shadow
        c = mix(c, uFogCol, smoothstep(uFogNear, uFogFar, vD) * 0.65); gl_FragColor = vec4(c * uGlobalFade, 1.0); }`,
  });
}

// The invisible depth layer of the dots look: every mesh writes depth only, pushed
// a few cm back along the view ray, so near things hide far dots but a surface
// never bites into its own dots (which are flat discs facing the eye).
// The layer also shrinks about 1 cm along its normals (toward the viewer's far side
// on two-sided sheets), at least a dot's radius, so a disc centered on a surface sits
// wholly in front of it even at grazing angles, and slope-scaled polygon offset adds
// a little more where the surface turns away. Touching props get the same margin.
const depthMats = {};
export const depthPush = { value: 0.04 };
export const depthShrink = { value: 0.011 };
export function depthMaterial(side = THREE.FrontSide) {
  return (depthMats[side] ||= new THREE.ShaderMaterial({
    colorWrite: false, depthWrite: true, side, polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 8,
    uniforms: { uPush: depthPush, uShrink: depthShrink, uTwo: { value: side === THREE.DoubleSide ? 1 : 0 } },
    vertexShader: `uniform float uPush, uShrink, uTwo; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vec3 nv = normalize(normalMatrix * normal); if (uTwo > 0.5 && dot(nv, mv.xyz) > 0.0) nv = -nv;
      mv.xyz -= nv * uShrink;
      float d = length(mv.xyz); mv.xyz *= (d + uPush) / max(d, 1e-4); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: 'void main(){ gl_FragColor = vec4(0.0); }',
  }));
}

export function makePointMaterial() {
  const u = {
    uTime: { value: 0 }, uClock: { value: 0 }, uMotion: { value: 1 },
    uDensity: { value: 1 }, uThin: { value: 1 }, uSize: { value: 0.03 }, uProj: { value: 800 }, uMaxPx: { value: 56 },
    uSunDir: { value: new THREE.Vector3(0.35, 0.55, 0.75).normalize() }, uSunCol: { value: new THREE.Color('#FFE6C4').multiplyScalar(1.15) },
    uSky: { value: new THREE.Color('#F4EADF') }, uGround: { value: new THREE.Color('#D2B79E') }, uFill: { value: 0.9 },
    uLPos: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector4()) },
    uLCol: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector4()) },
    uNL: { value: 0 },
    uCamVel: { value: new THREE.Vector3() }, uCamRight: { value: new THREE.Vector3(1, 0, 0) }, uYawVel: { value: 0 }, uPitchVel: { value: 0 },
    uMusic: { value: new THREE.Vector4() }, // x bass level, y light (mids + treble, smoothed), z swell (smoothed loudness), w music on (0..1)
    // heavy dots (round 5): each beat group's lift (0 home .. 1 top), groups 0-3 and 4-7
    uBeat0: { value: new THREE.Vector4() }, uBeat1: { value: new THREE.Vector4() },
    // x: groups (the meter), y z w: the farthest a surface, furniture and key-object dot rises (m)
    uHeavy: { value: new THREE.Vector4(4, 0.9, 0.45, 0.1) },
    uViewH: { value: 900 }, // drawing buffer height (px): heavy dots travel in screen terms
    uStrength: { value: 1 }, // master music reactivity (debug panel only)
    uRip: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, -99, 0, -99)) },
    // a drag's path in the world (oldest first; w: the time each point was laid, -99 unused),
    // and a sphere around it (w 0: no drag ripple anywhere, nothing to test)
    uPath: { value: Array.from({ length: PATH_N }, () => new THREE.Vector4(0, -99, 0, -99)) },
    uPathBox: { value: new THREE.Vector4(0, 0, 0, 0) },
    // each room's gathering point (the entry cloud's center): bedroom, bath, kitchen, living
    uRoomC: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 1.2, 0, 0)) },
    // the prologue letting go: 0 there .. 1 gone (each dot drifts up and dissolves on its own time)
    uLeave: { value: 0 },
    uFogCol: { value: new THREE.Color('#E9DDF5') }, uFogNear: { value: 4 }, uFogFar: { value: 13 }, uHaze: { value: 0.65 },
    uPulse: { value: 0 }, uGlobalFade: { value: 1 }, uGlow: { value: 0 }, uOpacity: { value: 1 },
    // close-ups: a finer layer of points inside a sphere replaces the coarse one (mode 1 coarse, -1 fine)
    uHole: { value: new THREE.Vector4(0, 0, 0, 0) }, uHoleMode: { value: 1 },
    // look: 0 dots, 1 classic; dot size multiplier (setting); close-up layers' finer dots; smallest dot (px)
    uClassic: { value: 0 }, uDotScale: { value: 1 }, uSizeMul: { value: 1 }, uMinPx: { value: 1.5 },
    // rooms gather into place the first time she walks in (bedroom, bath, kitchen, living)
    uReveal: { value: new THREE.Vector4(1, 1, 1, 1) },
  };
  const m = new THREE.ShaderMaterial({
    uniforms: u,
    transparent: false, depthWrite: true, depthTest: true, alphaToCoverage: true,
    vertexShader: /* glsl */`
      attribute vec4 aA; // sun, ao, rank (also the seed), music group
      attribute vec3 aB; // emissive, light zone, size
      attribute vec4 aC; // room + 10 edge + 100 class, second seed, heavy: share of the cap (skewed), heavy: group (0..1, even)
      attribute vec3 color;
      uniform float uTime, uClock, uMotion, uDensity, uSize, uProj, uMaxPx, uFill, uYawVel, uPitchVel, uFogNear, uFogFar, uHaze, uPulse, uGlobalFade, uGlow, uOpacity, uHoleMode;
      uniform float uViewH, uStrength, uClassic, uDotScale, uSizeMul, uMinPx, uThin;
      uniform vec4 uHole, uReveal;
      uniform vec4 uBeat0, uBeat1, uHeavy;
      uniform vec3 uSunDir, uSunCol, uSky, uGround, uCamVel, uCamRight, uFogCol;
      uniform vec4 uLPos[${MAX_LIGHTS}], uLCol[${MAX_LIGHTS}];
      uniform int uNL;
      uniform vec4 uMusic, uRip[4], uPath[${PATH_N}], uPathBox, uRoomC[4];
      uniform float uLeave;
      // A drag's wake: a wave that leaves the whole path at once, each part from the moment the
      // finger passed it, and spreads out to the sides. Against the nearest point of each
      // segment (its time interpolated too) and the strongest segment wins, so the wave is
      // one smooth surface along the path, never a row of stamps.
      float pathWave(vec3 p) {
        if (uPathBox.w <= 0.0 || distance(p, uPathBox.xyz) > uPathBox.w) return 0.0;
        float best = 0.0;
        for (int i = 0; i < ${PATH_N - 1}; i++) {
          vec4 A = uPath[i], B = uPath[i + 1];
          if (A.w < -50.0 || B.w - A.w > 0.35 || B.w < A.w) continue; // unused, or a break between two drags
          vec3 ab = B.xyz - A.xyz; float l2 = dot(ab, ab);
          if (l2 > 1.0) continue;
          float t = l2 > 1e-6 ? clamp(dot(p - A.xyz, ab) / l2, 0.0, 1.0) : 0.0;
          float d = distance(p, A.xyz + ab * t);
          float age = uClock - mix(A.w, B.w, t) - 0.05; // trails the finger a little
          if (age <= 0.0 || age > 2.8) continue;
          float front = age * 1.15, wd = 0.15 + age * 0.09;
          float w = exp(-pow((d - front) / wd, 2.0)) * exp(-age * 1.25);
          w += 0.35 * exp(-pow((d - front * 0.5) / (wd * 0.8), 2.0)) * exp(-age * 1.7); // a second, smaller crest behind
          w *= smoothstep(0.0, 0.12, age); // rises from nothing
          best = max(best, w);
        }
        return best;
      }
      varying vec3 vCol; varying float vA; varying float vPx;
      vec3 h3(float s) { return fract(sin(vec3(s * 127.1, s * 269.5 + 3.1, s * 419.2 + 7.7)) * 43758.5453); }
      void off() { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vA = 0.0; }
      void main() {
        float rnd = aA.z, s2 = aC.y, grp = aA.w;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float dCam = distance(wp.xyz, cameraPosition);
        // density setting (fixed ranks, faded at the edge so a change never pops);
        // outline dots are for the classic look only
        // the auto quality tier (uThin) thins surfaces first, props less, key objects least
        float cls = floor(aC.x / 100.0 + 0.001), edge = mod(floor(aC.x / 10.0 + 0.001), 10.0);
        float D = uDensity * pow(uThin, cls < 0.5 ? 1.0 : cls < 1.5 ? 0.5 : 0.25);
        float dk = smoothstep(D, D - 0.04, rnd);
        if (dk <= 0.0 || (edge > 0.5 && uClassic < 0.5)) { off(); return; }
        float inside = 1.0 - smoothstep(uHole.w - 0.15, uHole.w, distance(wp.xyz, uHole.xyz));
        float hole = uHoleMode > 0.0 ? 1.0 - inside : inside;
        if (hole < 0.01) { off(); return; }
        vec3 n = normalize(mat3(modelMatrix) * normal);
        float S = uStrength * uMusic.w;
        float sz = 1.0;
        float glow = 0.0;
        vec3 drift = vec3(0.0);
        if (grp < 0.5) { // regular: a slow, wide, floaty sway; every dot on its own phases and
          // directions (three decorrelated low-frequency fields), so nothing moves as one sheet
          vec3 ph = h3(rnd * 17.3 + s2 * 5.1) * 6.2832, fr = 0.1 + 0.12 * h3(s2 * 31.7 + rnd * 2.3);
          vec3 ph2 = h3(s2 * 13.9 + rnd * 41.3) * 6.2832;
          drift = sin(uTime * fr + ph) + 0.55 * sin(uTime * fr.yzx * 1.71 + ph2) + 0.3 * sin(uTime * fr.zxy * 2.63 + ph.yzx);
          drift *= 0.015 * (1.0 + 0.9 * uMusic.z * S);
        } else if (grp < 1.5) { // light: a gentle pulse; with music it follows the mids and treble, one in six glows
          sz *= 1.0 + 0.12 * sin(uClock * 1.3 + rnd * 60.0) + 0.55 * uMusic.y * S;
          if (s2 < 0.1667) glow = uMusic.y * 0.9 * S;
          drift = vec3(sin(uTime * 0.5 + rnd * 40.0), sin(uTime * 0.43 + rnd * 31.0), sin(uTime * 0.47 + rnd * 23.0)) * 0.006;
        } else if (grp < 3.5) { // heavy (round 5): tempo-locked, one group per beat of the bar
          // the group: an even split of the heavy dots into as many groups as the bar has beats
          float gi = floor(min(aC.w, 0.9999) * uHeavy.x);
          vec4 B = gi < 3.5 ? uBeat0 : uBeat1; float gj = mod(gi, 4.0);
          float lift = gj < 0.5 ? B.x : gj < 1.5 ? B.y : gj < 2.5 ? B.z : B.w;
          // how far: a skewed share of the class's cap (most go well under it, a few reach it)
          float cap = cls < 0.5 ? uHeavy.y : cls < 1.5 ? uHeavy.z : uHeavy.w;
          float A = cap * aC.z * lift * uStrength;
          vec3 up = vec3(0.0, n.y < -0.5 ? -1.0 : 1.0, 0.0); // under a table top, down instead
          vec3 path = up * A;
          // 30% of each group float on a gentle curve: a slow spiral sideways and in depth,
          // a function of the lift alone, so the way down is the way up
          if (fract(s2 * 53.1 + rnd * 11.7) < 0.3) {
            float a0 = s2 * 6.2832, sg = fract(rnd * 29.3) < 0.5 ? -1.0 : 1.0;
            vec3 side = vec3(cos(a0), 0.0, sin(a0)), deep = vec3(-sin(a0), 0.0, cos(a0));
            float th = lift * sg * (1.2 + 1.6 * fract(rnd * 17.9));
            path += (side * sin(th) + deep * (1.0 - cos(th))) * A * 0.32;
          }
          path -= n * min(0.0, dot(path, n)); // never into its own surface
          // with no music they sway like the regular dots, very little
          vec3 ph = h3(rnd * 17.3 + s2 * 5.1) * 6.2832;
          drift = path + sin(uTime * 0.13 + ph) * 0.008 * (1.0 - uMusic.w);
        } else { // camera: barely moves; trails a little on turns and pans
          float dist = min(dCam, 5.0);
          drift = -(uCamRight * uYawVel * 0.045 + vec3(0.0, 1.0, 0.0) * uPitchVel * 0.035) * dist * (0.35 + rnd);
          drift += vec3(sin(uTime * 0.4 + rnd * 40.0), sin(uTime * 0.37 + rnd * 31.0), 0.0) * 0.004;
        }
        // the close-up layer of an open story stays still: no music drift on what she is reading about
        if (uHoleMode < 0.0) drift = vec3(0.0);
        // tap ripples: a ring traveling out through nearby points
        float rip = 0.0;
        for (int i = 0; i < 4; i++) {
          vec4 R = uRip[i]; float age = uClock - R.w;
          if (age > 0.0 && age < 2.4) { float d = distance(wp.xyz, R.xyz); rip += exp(-pow((d - age * 1.8) / 0.18, 2.0)) * exp(-age * 1.4); }
        }
        float wake = pathWave(wp.xyz); // a drag's wake: taller, and warmer than a tap
        drift += n * (rip * 0.05 + wake * 0.09);
        sz *= 1.0 + rip * 0.9 + wake * 1.3 + uPulse * (0.25 + 0.25 * sin(uClock * 3.0 + rnd * 6.0));
        float small = clamp(aB.z * 1.3, 0.25, 1.0); // small, fine things drift less
        wp.xyz += drift * uMotion * (grp > 1.5 && grp < 3.5 ? 1.0 : small);
        // the room gathers from a loose cloud the first time she enters it
        int room = int(mod(aC.x, 10.0) + 0.5);
        float rv = room == 0 ? uReveal.x : room == 1 ? uReveal.y : room == 2 ? uReveal.z : uReveal.w;
        float local = clamp(rv * 1.5 - rnd * 0.5, 0.0, 1.0), lv = 1.0;
        if (local < 1.0) {
          // the entry cloud: every dot starts on a small lumpy ball around the room's gathering
          // point and flies home, glowing a little until it settles
          float k = 1.0 - local; k = k * k * (3.0 - 2.0 * k);
          vec3 dir = normalize(h3(rnd + s2) - 0.5 + 1e-4);
          float lump = 1.0 + 0.28 * sin(dir.x * 5.3 + dir.y * 3.1) * sin(dir.z * 4.7 - dir.y * 2.3) + 0.12 * sin(dir.y * 9.1 + dir.x * 7.7);
          vec4 RC = uRoomC[room];
          vec3 ball = RC.xyz + dir * RC.w * lump * (0.55 + 0.45 * pow(fract(s2 * 7.31 + rnd), 0.5));
          wp.xyz = mix(wp.xyz, ball, k);
          glow += k * k * 0.7;
          sz *= 1.0 - 0.35 * k;
          lv *= mix(1.0, smoothstep(0.3, 0.9, distance(wp.xyz, cameraPosition)), k); // flying past her eyes: faded
        }
        // the prologue letting go: up, a slow curl, smaller, then gone
        if (uLeave > 0.0) {
          float q = clamp((uLeave - rnd * 0.4 - s2 * 0.1) / 0.5, 0.0, 1.0), e = q * q * (3.0 - 2.0 * q);
          vec3 ph = h3(s2 * 3.7 + rnd * 9.1) * 6.2832;
          wp.xyz += vec3(sin(e * 2.6 + ph.x) * 0.22 * e, e * e * (0.9 + 0.8 * fract(rnd * 13.1)), cos(e * 2.2 + ph.z) * 0.22 * e);
          sz *= 1.0 - 0.85 * e;
          glow += e * (1.0 - e) * 0.6;
          if (q >= 1.0) { off(); return; }
          lv = (1.0 - e * e) * mix(1.0, smoothstep(0.35, 1.1, distance(wp.xyz, cameraPosition)), e); // never a big disc in her face
        }

        // light
        float sun = aA.x, ao = aA.y;
        vec3 L = uSunCol * sun * max(dot(n, uSunDir), 0.0);
        L += mix(uGround, uSky, n.y * 0.5 + 0.5) * uFill * ao;
        for (int i = 0; i < ${MAX_LIGHTS}; i++) {
          if (i >= uNL) break;
          if (abs(uLCol[i].a - aB.y) > 0.5) continue;
          vec3 d = uLPos[i].xyz - wp.xyz; float dl = max(length(d), 0.05);
          float att = clamp(1.0 - dl / uLPos[i].w, 0.0, 1.0); att *= att;
          L += uLCol[i].rgb * att * (0.3 + 0.7 * max(dot(n, d / dl), 0.0)) * mix(1.0, ao, 0.6);
        }
        vec3 c = color * L * (1.0 + 0.25 * uPulse) + color * (aB.x + uGlow + glow) * 1.6 + vec3(0.9, 0.75, 0.5) * (rip * 0.25 + wake * 0.4);
        vec4 mv = viewMatrix * wp;
        // pull each dot toward the eye by its radius so it never sinks into the surface behind it
        // dots: one world size, key objects 70% of it (finer detail up close); classic: by density
        float ks = mix(cls > 1.5 ? 0.7 : 1.0, aB.z, uClassic);
        float rad = uSize * ks * sz * uDotScale * 0.5;
        float d0 = length(mv.xyz);
        mv.xyz *= max(0.02, d0 - min(rad, 0.014)) / d0; // capped, so wall dots never cover what hangs on the wall
        float dist = -mv.z;
        float f = smoothstep(uFogNear, uFogFar, dist);
        vCol = mix(c, uFogCol, f * uHaze);
        // fades go toward the void (dots stay opaque); classic fades with alpha too
        vCol = mix(uFogCol, vCol, uGlobalFade);
        vA = dk * lv * mix(0.9, 1.0, uClassic) * uOpacity * smoothstep(0.06, 0.2, dist) * hole * mix(0.55, 1.0, local) * mix(1.0, (1.0 - f * 0.5) * uGlobalFade, uClassic);
        gl_Position = projectionMatrix * mv;
        // plain perspective: one world size, so near dots are open and far ones dense
        float px = uSize * ks * sz * uDotScale * mix(uSizeMul, 1.0, uClassic) * uProj / max(dist, 0.05);
        px = clamp(px, uMinPx, uMaxPx);
        vPx = px;
        gl_PointSize = px;
      }`,
    fragmentShader: /* glsl */`
      uniform float uClassic;
      varying vec3 vCol; varying float vA; varying float vPx;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        // dots: a hard circle with a one pixel edge; classic: the old soft disc
        float crisp = 1.0 - smoothstep(1.0 - 2.0 / max(vPx, 1.0), 1.0, d);
        float a = mix(crisp, smoothstep(1.0, 0.6, d), uClassic) * vA;
        if (a < 0.03) discard;
        gl_FragColor = vec4(vCol, a);
      }`,
  });
  return m;
}
