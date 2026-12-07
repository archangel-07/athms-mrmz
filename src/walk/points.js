// Turns every stand-in mesh into a cloud of colored points, parented to it,
// so animated props keep working. Colors come from the mesh's look (base
// color + a procedural texture), and each point carries baked sun visibility
// and ambient occlusion, a random number, a category and its light zone.
import * as THREE from 'three';
import { MeshSurfaceSampler } from 'three/examples/jsm/math/MeshSurfaceSampler.js';
import { zoneOf, roomOf, ROOMS } from './world.js';

// music groups by share: heavy 8% (2 and 3, the same since round 5), light 17%,
// regular 72%, camera 3%; picked from a hash of the dot's position. Characters (the
// prologue's people, the tub's silhouettes) never take heavy or camera drift; key
// objects take heavy (with the smallest cap) but no camera drift.
const groupOf = (p, still, key) => {
  const h = Math.sin(p.x * 12.9898 + p.y * 78.233 + p.z * 37.719) * 43758.5453, r = h - Math.floor(h);
  const g = r < 0.04 ? 2 : r < 0.08 ? 3 : r < 0.25 ? 1 : r < 0.97 ? 0 : 4;
  return (still && g !== 1) || (key && g === 4) ? 0 : g;
};
// Dot density per area by class (round 4.5): surfaces 1.5x, furniture and props 2.5x,
// key objects and characters 5x (of the old base). Every dot has the same world size in the dots look; the classic
// look still sizes its soft discs to close up the surface (size = 1/sqrt(density)).
export const CLASS = { surf: { d: 1.5, i: 0 }, prop: { d: 2.5, i: 1 }, key: { d: 5, i: 2 } };
const densOf = (m) => m.userData.dens ?? m.userData.look.density;

// ---- tiny value noise for textures ----
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, y) => vnoise(x, y) * 0.6 + vnoise(x * 2.1, y * 2.1) * 0.28 + vnoise(x * 4.3, y * 4.3) * 0.12;

// Procedural textures: return a brightness multiplier (and may tint `c`).
const TEX = {
  paint: (p, n, c) => 0.97 + 0.05 * fbm(p.x * 1.3 + p.z * 1.1, p.y * 1.3),
  oak: (p, n, c) => { // planks run east-west, 0.19 m wide, with grain
    const row = Math.floor(p.z / 0.19), off = hash(row, 3) * 2.4;
    const along = p.x + off, plank = Math.floor(along / 1.2);
    const tone = 0.88 + 0.16 * hash(row, plank);
    const grain = 0.93 + 0.07 * Math.sin((p.z * 60 + fbm(along * 2, p.z * 8) * 6));
    const seam = (Math.abs((p.z / 0.19) - Math.round(p.z / 0.19)) < 0.03 || Math.abs((along / 1.2) - Math.round(along / 1.2)) < 0.004) ? 0.7 : 1;
    return tone * grain * seam;
  },
  tile: (p, n, c) => { const gx = Math.abs(p.x / 0.3 - Math.round(p.x / 0.3)), gz = Math.abs(p.z / 0.3 - Math.round(p.z / 0.3)); return (gx < 0.04 || gz < 0.04) ? 0.78 : 0.98 + 0.04 * hash(Math.floor(p.x / 0.3), Math.floor(p.z / 0.3)); },
  wood: (p, n, c) => 0.9 + 0.1 * Math.sin((p.x + p.z) * 40 + fbm(p.y * 6, p.x * 3) * 5),
  weave: (p, n, c) => 0.94 + 0.06 * ((Math.sin(p.x * 220) * Math.sin(p.z * 220 + p.y * 220)) > 0 ? 1 : -1) * 0.5 + 0.03 * fbm(p.x * 4, p.z * 4),
  rug: (p, n, c, ctr) => {
    const dx = p.x - ctr.x, dz = p.z - ctr.z, r = Math.hypot(dx, dz), a = Math.atan2(dz, dx);
    if (r > 1.08) { c.set('#55286F'); return 1; }
    if (r > 0.98) { c.set('#FBF3EE'); return 1; }
    const petal = Math.cos(a * 8) * 0.12 + 0.62;
    if (Math.abs(r - petal) < 0.05) { c.set('#690017'); return 1; }
    if (r < 0.28) { c.set('#E9DDF5'); return 1; }
    return 0.92 + 0.08 * Math.sin(r * 40);
  },
  linen: (p, n) => { const [u, v] = uv(p, n); return 0.95 + 0.035 * fbm(u * 18, v * 18) + 0.02 * Math.sin(u * 700) * Math.sin(v * 700); },
  knit: (p, n) => { const [u, v] = uv(p, n); const col = Math.floor(u / 0.03); const s = Math.sin((v + (col % 2) * 0.012) * 260); return 0.86 + 0.12 * Math.abs(s) + 0.04 * fbm(u * 20, v * 20) - (Math.abs(u / 0.03 - col - 0.5) > 0.45 ? 0.08 : 0); },
  plush: (p, n) => { const [u, v] = uv(p, n); return 0.92 + 0.08 * fbm(u * 120, v * 120); },
  terry: (p, n) => { const [u, v] = uv(p, n); return 0.9 + 0.1 * hash(Math.floor(u * 400), Math.floor(v * 400)); },
  felt: (p, n) => { const [u, v] = uv(p, n); return 0.88 + 0.12 * fbm(u * 80, v * 80); },
  cork: (p, n, c) => { const [u, v] = uv(p, n); const h = hash(Math.floor(u * 300), Math.floor(v * 300)); if (h > 0.9) c.offsetHSL(0, 0, -0.18); else if (h < 0.08) c.offsetHSL(0, 0, 0.08); return 0.92 + 0.1 * fbm(u * 40, v * 40); },
  basket: (p, n) => { const [u, v] = uv(p, n); const a = Math.atan2(p.z % 1, p.x % 1); const w = Math.sin(v * 220) * Math.sin(a * 60 + u * 40); return 0.86 + 0.14 * (w > 0 ? 1 : 0.4); },
  mirror: (p, n, c) => { const [, v] = uv(p, n); c.lerp(TINT.lav, 0.25 + 0.2 * Math.sin(v * 9)); return 1.05; },
  screen: (p, n, c) => { const [u, v] = uv(p, n); c.lerp(TINT.lilac, 0.35 * (Math.sin(u * 14 + v * 9) * 0.5 + 0.5)); return 1; },
  keys: (p, n) => { const [u, v] = uv(p, n); const gx = Math.abs(u / 0.019 - Math.round(u / 0.019)), gy = Math.abs(v / 0.019 - Math.round(v / 0.019)); return gx < 0.12 || gy < 0.12 ? 0.45 : 1; },
  brushed: (p, n) => { const [u, v] = uv(p, n); return 0.94 + 0.06 * Math.sin(u * 900 + fbm(u * 5, v * 300) * 6); },
  leafy: (p, n) => { const [u, v] = uv(p, n); return 0.85 + 0.2 * fbm(u * 30, v * 30); },
  clay: (p, n) => { const [u, v] = uv(p, n); return 0.9 + 0.1 * fbm(u * 25, v * 25); },
  quartz: (p, n, c) => { const [u, v] = uv(p, n); const h = hash(Math.floor(u * 500), Math.floor(v * 500)); if (h > 0.97) c.offsetHSL(0, 0, -0.15); return 0.97 + 0.04 * fbm(u * 6, v * 6); },
  subway: (p, n) => { // 15 x 7.5 cm tiles, running bond, grout lines
    const [u, v] = uv(p, n); const row = Math.floor(v / 0.075), uu = u / 0.15 + (row % 2) * 0.5;
    const gu = Math.abs(uu - Math.round(uu)) * 0.15, gv = Math.abs(v / 0.075 - Math.round(v / 0.075)) * 0.075;
    return gu < 0.003 || gv < 0.003 ? 0.8 : 0.97 + 0.05 * hash(row, Math.floor(uu));
  },
  brownie: (p, n) => { const [u, v] = uv(p, n); return 0.8 + 0.35 * fbm(u * 70, v * 70); },
  peel: (p, n) => { const [u, v] = uv(p, n); return 0.9 + 0.1 * vnoise(u * 400, v * 400); },
};
const TINT = { lav: new THREE.Color('#E9DDF5'), lilac: new THREE.Color('#BC96E6') };
// a 2D coordinate on the surface: the two axes across the dominant normal axis
function uv(p, n) {
  const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
  if (ay >= ax && ay >= az) return [p.x, p.z];
  return ax > az ? [p.z, p.y] : [p.x, p.y];
}

// ---- shadow + AO bake helpers ----
export function bakeShadow(renderer, scene, meshes, sunDir, size) {
  const cam = new THREE.OrthographicCamera(-8, 8, 8, -8, 0.1, 40);
  const center = new THREE.Vector3(4.8, 1.0, 4.0);
  cam.position.copy(center).addScaledVector(sunDir, 18); cam.lookAt(center); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  const rt = new THREE.WebGLRenderTarget(size, size);
  // depth split into two 8-bit channels (hi, lo): plenty for a 16 m deep bake
  const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide,
    vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'void main(){ float z = gl_FragCoord.z * 255.0; gl_FragColor = vec4(floor(z) / 255.0, fract(z), 0.0, 1.0); }' });
  const was = meshes.map((m) => m.material.visible);
  meshes.forEach((m) => { m.material = m.material.clone(); m.material.visible = true; });
  const hiddenOthers = [];
  scene.traverse((o) => { if (o.isPoints && o.visible) { o.visible = false; hiddenOthers.push(o); } });
  scene.overrideMaterial = mat;
  renderer.setRenderTarget(rt); renderer.setClearColor(0xffffff, 1); renderer.clear(); renderer.render(scene, cam);
  const px = new Uint8Array(size * size * 4); renderer.readRenderTargetPixels(rt, 0, 0, size, size, px);
  renderer.setRenderTarget(null); scene.overrideMaterial = null;
  meshes.forEach((m, i) => { m.material.visible = was[i]; });
  hiddenOthers.forEach((o) => { o.visible = true; });
  rt.dispose(); mat.dispose();
  const depth = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) depth[i] = (px[i * 4] + px[i * 4 + 1] / 255) / 255;
  const v = new THREE.Vector3();
  return (p, n) => { // fraction of sun reaching world point p (normal n), 3x3 PCF
    v.copy(p).addScaledVector(n, 0.03).project(cam);
    const u = (v.x * 0.5 + 0.5) * size, w = (v.y * 0.5 + 0.5) * size, z = v.z * 0.5 + 0.5;
    let lit = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const xx = Math.min(size - 1, Math.max(0, Math.round(u + i))), yy = Math.min(size - 1, Math.max(0, Math.round(w + j)));
      lit += z - 0.002 <= depth[yy * size + xx] ? 1 : 0;
    }
    return lit / 9;
  };
}

function aoAt(p, colliders, Hc) {
  let ao = 1;
  // creases where walls meet floor and ceiling, and wall corners
  let dw = 9, dw2 = 9;
  for (const [x0, z0, x1, z1] of colliders.segs) {
    const dx = x1 - x0, dz = z1 - z0, L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((p.x - x0) * dx + (p.z - z0) * dz) / L2));
    const d = Math.hypot(p.x - (x0 + dx * t), p.z - (z0 + dz * t)) - 0.06;
    if (d < dw) { dw2 = dw; dw = d; } else if (d < dw2) dw2 = d;
  }
  dw = Math.max(0, dw); dw2 = Math.max(0, dw2);
  ao *= 1 - 0.32 * Math.exp(-dw / 0.18) * (Math.exp(-p.y / 0.35) + Math.exp(-(Hc - p.y) / 0.35));
  ao *= 1 - 0.25 * Math.exp(-dw / 0.2) * Math.exp(-dw2 / 0.2);
  // contact shadows under and around furniture
  for (const [x0, z0, x1, z1] of colliders.boxes) {
    const dx = Math.max(x0 - p.x, 0, p.x - x1), dz = Math.max(z0 - p.z, 0, p.z - z1), d = Math.hypot(dx, dz);
    if (d < 0.5 && p.y < 0.25) ao *= 1 - 0.45 * Math.exp(-d / 0.1) * (1 - p.y / 0.25);
  }
  return Math.max(0.35, ao);
}

// ---- sampling ----
const tmpP = new THREE.Vector3(), tmpN = new THREE.Vector3(), tmpC = new THREE.Color(), wp = new THREE.Vector3(), wn = new THREE.Vector3();
function geoArea(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const p = g.attributes.position; let a = 0;
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) { A.fromBufferAttribute(p, i); B.fromBufferAttribute(p, i + 1); C.fromBufferAttribute(p, i + 2); a += B.sub(A).cross(C.sub(A)).length() / 2; }
  return a;
}

// keep(worldPos, worldNormal, mesh) -> false for surfaces nobody can see (outside
// faces, undersides on the floor, backs pressed to a wall); their share of the
// budget goes to what is visible. The kept fraction is estimated up front.
export function weightedArea(meshes, keep = null) {
  let a = 0;
  const p = new THREE.Vector3(), n = new THREE.Vector3();
  for (const m of meshes) {
    const s = new THREE.Vector3(); m.getWorldScale(s);
    m.userData.area = geoArea(m.geometry) * s.x * s.y; // rough for uniform scale
    m.userData.keep = 1;
    if (keep) {
      const sm = (m.userData.sampler = new MeshSurfaceSampler(m).build());
      const nm = new THREE.Matrix3().getNormalMatrix(m.matrixWorld);
      let k = 0; const N = 48;
      for (let i = 0; i < N; i++) { sm.sample(p, n); p.applyMatrix4(m.matrixWorld); n.applyMatrix3(nm).normalize(); if (keep(p, n, m)) k++; }
      m.userData.keep = Math.max(k / N, 0.02);
    }
    a += m.userData.area * m.userData.keep * densOf(m);
  }
  return a;
}

// perPoint: (worldPos, worldNormal) -> { sun, ao }
export function sampleMesh(mesh, perM2, material, light, keep = null) {
  const look = mesh.userData.look;
  const kf = mesh.userData.keep ?? 1;
  const dens = densOf(mesh);
  const n = Math.max(12, Math.round(mesh.userData.area * kf * dens * perM2));
  const edgeSegs = [];
  if (look.edges) {
    const eg = new THREE.EdgesGeometry(mesh.geometry, 28);
    const ep = eg.attributes.position;
    for (let i = 0; i < ep.count; i += 2) {
      const e = [new THREE.Vector3().fromBufferAttribute(ep, i), new THREE.Vector3().fromBufferAttribute(ep, i + 1)];
      const mid = e[0].clone().add(e[1]).multiplyScalar(0.5).applyMatrix4(mesh.matrixWorld);
      if (!keep || keep(mid, null, mesh)) edgeSegs.push(e);
    }
    eg.dispose();
  }
  const edgeSpacing = 0.022 / Math.sqrt(Math.min(2.5, dens));
  let ne = 0; for (const [a, b] of edgeSegs) ne += Math.max(1, Math.floor(a.distanceTo(b) / edgeSpacing));
  const total = n + ne;
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3);
  const aA = new Float32Array(total * 4), aB = new Float32Array(total * 3), aC = new Float32Array(total * 4);
  const room0 = mesh.userData.room, still = !!mesh.userData.still, isKey = mesh.userData.cls === 'key';
  const clsI = CLASS[mesh.userData.cls]?.i ?? 1; // aC.x = room + 10 edge + 100 class (surfaces thin first)
  const sizeK = 1 / Math.sqrt(dens); // classic only
  const sampler = mesh.userData.sampler || new MeshSurfaceSampler(mesh).build(); delete mesh.userData.sampler;
  const base = new THREE.Color(look.color);
  const nm = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
  const center = new THREE.Vector3(); mesh.geometry.computeBoundingBox(); mesh.geometry.boundingBox.getCenter(center);
  const ctr = new THREE.Vector3(); mesh.getWorldPosition(ctr);
  const write = (i, p, nn, edge) => {
    pos.set([p.x, p.y, p.z], i * 3); nor.set([nn.x, nn.y, nn.z], i * 3);
    wp.copy(p).applyMatrix4(mesh.matrixWorld); wn.copy(nn).applyMatrix3(nm).normalize();
    tmpC.copy(base);
    let k = look.tex && TEX[look.tex] ? TEX[look.tex](wp, wn, tmpC, ctr) : 1;
    if (edge) k *= 0.72;
    col.set([tmpC.r * k, tmpC.g * k, tmpC.b * k], i * 3);
    const L = light(wp, wn);
    const r = Math.random(), a = Math.random();
    aA.set([L.sun, L.ao, r, groupOf(wp, still, isKey)], i * 4);
    aB.set([look.emissive, zoneOf(wp.x, wp.z), (edge ? 0.55 : 1) * sizeK], i * 3);
    aC.set([(room0 ?? ROOMS[roomOf(wp.x, wp.z)]) + (edge ? 10 : 0) + 100 * clsI, Math.random(), 0.05 + 0.95 * a ** 2.5, Math.random()], i * 4); // heavy: share of the cap (median about 0.2), group
  };
  // blue-noise spacing: dart throwing with a hard minimum distance (a Poisson disc
  // at about 70% of the mean spacing), so dots never clump, overlap or line up
  const ws = new THREE.Vector3(); mesh.getWorldScale(ws);
  const spacing = 1 / Math.sqrt(perM2 * dens) / ws.x, rmin = spacing * 0.7, cell = rmin, r2 = rmin * rmin;
  const grid = new Map();
  const key = (x, y, z) => ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) | 0;
  const near = (p) => {
    const cx = Math.floor(p.x / cell), cy = Math.floor(p.y / cell), cz = Math.floor(p.z / cell);
    for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++) for (let z = cz - 1; z <= cz + 1; z++) {
      const l = grid.get(key(x, y, z));
      if (l) for (let j = 0; j < l.length; j += 3) { const dx = l[j] - p.x, dy = l[j + 1] - p.y, dz = l[j + 2] - p.z; if (dx * dx + dy * dy + dz * dz < r2) return true; }
    }
    return false;
  };
  let i = 0, tries = 0;
  const maxTries = n * 10 / kf;
  while (i < n && tries < maxTries) {
    tries++;
    sampler.sample(tmpP, tmpN);
    if (keep) { wp.copy(tmpP).applyMatrix4(mesh.matrixWorld); wn.copy(tmpN).applyMatrix3(nm).normalize(); if (!keep(wp, wn, mesh)) continue; }
    if (near(tmpP)) continue;
    const k = key(Math.floor(tmpP.x / cell), Math.floor(tmpP.y / cell), Math.floor(tmpP.z / cell));
    const l = grid.get(k); if (l) l.push(tmpP.x, tmpP.y, tmpP.z); else grid.set(k, [tmpP.x, tmpP.y, tmpP.z]);
    write(i++, tmpP, tmpN, false);
  }
  const filled = i;
  for (const [a, b] of edgeSegs) {
    const m = Math.max(1, Math.floor(a.distanceTo(b) / edgeSpacing));
    const nn = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5).sub(center).normalize();
    for (let k = 0; k < m; k++) { tmpP.lerpVectors(a, b, (k + Math.random()) / m); write(i++, tmpP, nn, true); }
  }
  const used = i; void filled;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, used * 3), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor.subarray(0, used * 3), 3));
  g.setAttribute('color', new THREE.BufferAttribute(col.subarray(0, used * 3), 3));
  g.setAttribute('aA', new THREE.BufferAttribute(aA.subarray(0, used * 4), 4));
  g.setAttribute('aB', new THREE.BufferAttribute(aB.subarray(0, used * 3), 3));
  g.setAttribute('aC', new THREE.BufferAttribute(aC.subarray(0, used * 4), 4));
  g.computeBoundingSphere();
  const pts = new THREE.Points(g, material);
  pts.frustumCulled = true;
  pts.userData.count = used;
  mesh.add(pts);
  return pts;
}

// Static dots from many meshes merged into one cloud per room and class: one draw
// call each, with a bounding sphere so the GPU skips what is off screen.
// Each item is a Points child of a mesh; positions and normals go to world space.
export function mergePoints(items, material) {
  let n = 0; for (const p of items) n += p.geometry.attributes.position.count;
  const names = ['position', 'normal', 'color', 'aA', 'aB', 'aC'], out = {};
  for (const k of names) out[k] = new Float32Array(n * items[0].geometry.attributes[k].itemSize);
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  let o = 0;
  for (const p of items) {
    p.updateWorldMatrix(true, false);
    nm.getNormalMatrix(p.matrixWorld);
    const g = p.geometry.attributes, c = g.position.count;
    for (let i = 0; i < c; i++) {
      v.fromBufferAttribute(g.position, i).applyMatrix4(p.matrixWorld); out.position.set([v.x, v.y, v.z], (o + i) * 3);
      v.fromBufferAttribute(g.normal, i).applyMatrix3(nm).normalize(); out.normal.set([v.x, v.y, v.z], (o + i) * 3);
    }
    for (const k of ['color', 'aA', 'aB', 'aC']) out[k].set(g[k].array, o * g[k].itemSize);
    o += c;
  }
  const g = new THREE.BufferGeometry();
  for (const k of names) g.setAttribute(k, new THREE.BufferAttribute(out[k], items[0].geometry.attributes[k].itemSize));
  g.computeBoundingSphere();
  const pts = new THREE.Points(g, material);
  pts.userData.count = n;
  return pts;
}

export function lightFns(shadowAt, colliders, Hc) {
  return (p, n) => ({ sun: shadowAt ? shadowAt(p, n) : 1, ao: aoAt(p, colliders, Hc) });
}
