// The one material every point cloud shares. Points are lit per point (baked sun
// + AO, sky/ground fill, a few practical lights per zone, emissive), drift with
// their category, ripple from taps, and fade into haze with distance.
import * as THREE from 'three';

export const MAX_LIGHTS = 6;

// The surfaces themselves, drawn dim and flat behind the points, so gaps between
// dots read as the same surface in shadow instead of empty space.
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

export function makePointMaterial() {
  const u = {
    uTime: { value: 0 }, uClock: { value: 0 }, uMotion: { value: 1 },
    uDensity: { value: 1 }, uSize: { value: 0.03 }, uProj: { value: 800 }, uMaxPx: { value: 56 },
    uSunDir: { value: new THREE.Vector3(0.35, 0.55, 0.75).normalize() }, uSunCol: { value: new THREE.Color('#FFE6C4').multiplyScalar(1.15) },
    uSky: { value: new THREE.Color('#F4EADF') }, uGround: { value: new THREE.Color('#D2B79E') }, uFill: { value: 0.9 },
    uLPos: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector4()) },
    uLCol: { value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector4()) },
    uNL: { value: 0 },
    uCamVel: { value: new THREE.Vector3() }, uCamRight: { value: new THREE.Vector3(1, 0, 0) }, uYawVel: { value: 0 },
    uMusic: { value: new THREE.Vector4() },
    uRip: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, -99, 0, -99)) },
    uFogCol: { value: new THREE.Color('#E9DDF5') }, uFogNear: { value: 4 }, uFogFar: { value: 13 },
    uPulse: { value: 0 }, uGlobalFade: { value: 1 }, uGlow: { value: 0 }, uOpacity: { value: 1 },
    // close-ups: a finer layer of points inside a sphere replaces the coarse one (mode 1 coarse, -1 fine)
    uHole: { value: new THREE.Vector4(0, 0, 0, 0) }, uHoleMode: { value: 1 },
  };
  const m = new THREE.ShaderMaterial({
    uniforms: u,
    transparent: false, depthWrite: true, depthTest: true, alphaToCoverage: true,
    vertexShader: /* glsl */`
      attribute vec4 aA; // sun, ao, rnd, cat
      attribute vec3 aB; // emissive, zone, size
      attribute vec3 color;
      uniform float uTime, uClock, uMotion, uDensity, uSize, uProj, uMaxPx, uFill, uYawVel, uFogNear, uFogFar, uPulse, uGlobalFade, uGlow, uOpacity, uHoleMode;
      uniform vec4 uHole;
      uniform vec3 uSunDir, uSunCol, uSky, uGround, uCamVel, uCamRight, uFogCol;
      uniform vec4 uLPos[${MAX_LIGHTS}], uLCol[${MAX_LIGHTS}];
      uniform int uNL;
      uniform vec4 uMusic, uRip[4];
      varying vec3 vCol; varying float vA;
      void main() {
        float rnd = aA.z;
        if (rnd > uDensity) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float inside = 1.0 - smoothstep(uHole.w - 0.15, uHole.w, distance(wp.xyz, uHole.xyz));
        float hole = uHoleMode > 0.0 ? 1.0 - inside : inside;
        if (hole < 0.01) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
        vec3 n = normalize(mat3(modelMatrix) * normal);
        float cat = aA.w;
        float sz = 1.0 + 0.1 * sin(uClock * 1.1 + rnd * 60.0) * uMotion;
        // calm: a slow drift of a centimeter or two
        vec3 drift = vec3(sin(uTime * 0.55 + rnd * 40.0), sin(uTime * 0.47 + rnd * 31.0 + 1.0), sin(uTime * 0.51 + rnd * 23.0 + 2.0)) * 0.011;
        if (cat > 0.5 && cat < 1.5) { // music: bass swells and sways, treble jitters
          drift += n * uMusic.x * 0.05 * (0.4 + rnd) + vec3(sin(uClock * 9.0 + rnd * 80.0), sin(uClock * 11.0 + rnd * 50.0), sin(uClock * 10.0 + rnd * 70.0)) * uMusic.z * 0.01;
          sz *= 1.0 + 0.35 * uMusic.w + 0.25 * uMusic.x;
        } else if (cat > 1.5) { // camera: trail opposite the motion, settle back
          float dist = length(wp.xyz - cameraPosition);
          drift -= (uCamVel * 0.07 + uCamRight * uYawVel * 0.045 * min(dist, 5.0)) * (0.35 + rnd);
        }
        // tap ripples: a ring traveling out through nearby points
        float rip = 0.0;
        for (int i = 0; i < 4; i++) {
          vec4 R = uRip[i]; float age = uClock - R.w;
          if (age > 0.0 && age < 2.4) { float d = distance(wp.xyz, R.xyz); rip += exp(-pow((d - age * 1.8) / 0.18, 2.0)) * exp(-age * 1.4); }
        }
        drift += n * rip * 0.05;
        sz *= 1.0 + rip * 0.9 + uPulse * (0.25 + 0.25 * sin(uClock * 3.0 + rnd * 6.0));
        wp.xyz += drift * uMotion * clamp(aB.z * 1.3, 0.1, 1.0); // small, fine things drift less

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
        vec3 c = color * L * (1.0 + 0.25 * uPulse) + color * (aB.x + uGlow) * 1.6 + vec3(0.9, 0.75, 0.5) * rip * 0.25;
        vec4 mv = viewMatrix * wp;
        // pull each disc toward the eye by its radius so it never sinks into the surface behind it
        float rad = uSize * aB.z * sz * 0.5;
        float d0 = length(mv.xyz);
        mv.xyz *= max(0.02, d0 - min(rad, 0.014)) / d0; // capped, so wall dots never cover what hangs on the wall
        float dist = -mv.z;
        float f = smoothstep(uFogNear, uFogFar, dist);
        vCol = mix(c, uFogCol, f * 0.65);
        vA = (1.0 - f * 0.5) * uGlobalFade * uOpacity * smoothstep(0.06, 0.2, dist) * hole;
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(uSize * aB.z * sz * uProj / max(dist, 0.05), 1.0, uMaxPx);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vCol; varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.3, d) * vA;
        if (a < 0.03) discard;
        gl_FragColor = vec4(vCol, a);
      }`,
  });
  return m;
}
