// Ravenscourt College from the outside: the long Gothic front with its great clock tower, wings, end pavilions and
// the chapel spire behind, the gravel forecourt with the raven statue on its lawn, and the long tree-lined drive the
// car arrives up. It is built big on purpose (tower 64 m to the weathervane, front 140 m wide) so the new pupil,
// 1.3 m tall, looks tiny under it. Golden-hour autumn light, rooks round the tower, leaves blowing across the gravel.
//
// Layout (metres): the front wall stands on z = 0 and faces +Z. The tower porch reaches z = 3, the entrance steps run
// from z = 3 (top, 1.2 m up) to z = 6.6. The forecourt is gravel out to z = 46 with an oval lawn at (0, 30). The drive
// runs from z = 46 out to z = 260 and the gates stand at z = 190.

import * as THREE from 'three';
import { Builder, type Rect } from '../render/build';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TEX, DRAWN, archShape, weather, vary } from '../render/textures';

export interface Exterior {
  scene: THREE.Scene;
  sun: THREE.DirectionalLight;
  update(dt: number, t: number, focus: THREE.Vector3): void;
  /** where the player may walk */
  walk: Rect[];
  /** ground height at a point (the entrance steps) */
  groundY(x: number, z: number): number;
  /** the real floor height, step by step (for the feet) */
  stepY(x: number, z: number): number;
  /** spots used by the script */
  spots: Record<string, THREE.Vector3>;
  /** the car's path up the drive and round the lawn */
  carPath: THREE.CatmullRomCurve3;
  /** the path it leaves by */
  carExit: THREE.CatmullRomCurve3;
  leaves: THREE.InstancedMesh;
}

// ------------------------------------------------------------------------------------------------ materials
function stdMat(p: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial { return new THREE.MeshStandardMaterial(p); }

function leadedGlass(lit: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const g = c.getContext('2d')!;
  if (lit) {
    const grd = g.createLinearGradient(0, 0, 0, 128); grd.addColorStop(0, '#ffd59a'); grd.addColorStop(1, '#f0a050');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  } else {
    const grd = g.createLinearGradient(0, 0, 128, 128); grd.addColorStop(0, '#5b6f8c'); grd.addColorStop(0.5, '#2c3a52'); grd.addColorStop(1, '#46597a');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    // a little sky in the old glass
    for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(255,230,200,${0.04 + Math.random() * 0.07})`; g.fillRect(Math.random() * 128, Math.random() * 128, 30, 18); }
  }
  // diamond leading
  g.strokeStyle = lit ? 'rgba(60,35,15,0.9)' : 'rgba(20,22,26,0.95)'; g.lineWidth = 5;
  for (let i = -128; i <= 256; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 128, 128); g.stroke(); g.beginPath(); g.moveTo(i, 128); g.lineTo(i + 128, 0); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 6);
  return t;
}

function flagTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 256; c.height = 160;
  const g = c.getContext('2d')!;
  g.fillStyle = '#1f2d52'; g.fillRect(0, 0, 256, 160);
  g.fillStyle = '#7a1f2b'; g.fillRect(0, 0, 256, 22); g.fillRect(0, 138, 256, 22);
  g.fillStyle = '#d4af5a';
  // a shield with a key, after the crest
  g.beginPath(); g.moveTo(98, 40); g.lineTo(158, 40); g.lineTo(158, 90); g.quadraticCurveTo(158, 118, 128, 128); g.quadraticCurveTo(98, 118, 98, 90); g.closePath(); g.fill();
  g.fillStyle = '#1f2d52'; g.beginPath(); g.arc(128, 66, 9, 0, Math.PI * 2); g.fill(); g.fillRect(124, 70, 8, 34); g.fillRect(132, 92, 10, 5); g.fillRect(132, 100, 7, 4);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ------------------------------------------------------------------------------------------------ shapes
/** An arch-shaped ring (window surround or doorway) extruded `depth`, facing +Z, sitting on y = 0, from z = 0 to depth. */
function archRing(w: number, h0: number, h: number, t: number, depth: number): THREE.BufferGeometry {
  const outer = archShape(w + t * 2, h0, h + t * 1.3);
  const inner = archShape(w, h0, h);
  outer.holes.push(inner);
  const g = new THREE.ExtrudeGeometry(outer, { depth, bevelEnabled: false, curveSegments: 10 });
  return g;
}

function prism(len: number, w: number, h: number): THREE.BufferGeometry {
  // a roof: triangle in the YZ plane, run along X
  const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false });
  g.rotateY(Math.PI / 2); g.translate(-len / 2, 0, 0);
  return g;
}

function pyramid(r: number, h: number, sides = 4): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(r, h, sides, 1);
  if (sides === 4) g.rotateY(Math.PI / 4);
  g.translate(0, h / 2, 0);
  return g;
}

/** A soft lumpy ball for tree crowns. */
function lumpy(r: number, rnd: () => number): THREE.BufferGeometry {
  const g0 = new THREE.IcosahedronGeometry(r, 3); g0.deleteAttribute('uv'); g0.deleteAttribute('normal');
  const g = mergeVertices(g0);
  const p = g.attributes.position as THREE.BufferAttribute; const v = new THREE.Vector3();
  const k1 = rnd() * 10, k2 = rnd() * 10;
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = v.clone().normalize(); const d = 1 + 0.12 * Math.sin(n.x * 5 + k1) * Math.sin(n.y * 4 + k2) + 0.06 * Math.sin(n.z * 9 + k1); v.copy(n.multiplyScalar(r * d)); p.setXYZ(i, v.x, v.y * 0.85, v.z); }
  g.computeVertexNormals();
  // UVs from direction so the leaf texture wraps the crown
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); uv[i * 2] = Math.atan2(v.x, v.z) / Math.PI + 1; uv[i * 2 + 1] = v.y + 1; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

// ------------------------------------------------------------------------------------------------ the sky
export function skyDome(forEnv = false): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { tSky: { value: TEX.sky() }, top: { value: new THREE.Color('#5d86c4') }, hori: { value: new THREE.Color('#f6cf9c') }, sunDir: { value: new THREE.Vector3(0.5, 0.25, 0.8).normalize() } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; ${forEnv ? '' : 'gl_Position.z = gl_Position.w;'} }`,
    fragmentShader: `uniform sampler2D tSky; uniform vec3 top; uniform vec3 hori; uniform vec3 sunDir; varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir);
        float el = asin(clamp(d.y, -1.0, 1.0));
        float az = atan(d.x, -d.z);
        // the painted sky is wrapped twice round the horizon, from the horizon up to about 50 degrees
        vec2 uv = vec2(az / 3.14159 + 0.5, clamp(el / 0.9, 0.0, 1.0));
        vec3 paint = texture2D(tSky, vec2(uv.x, 0.04 + uv.y * 0.92)).rgb;
        paint = pow(paint, vec3(2.2));
        vec3 grad = mix(pow(hori, vec3(2.2)), pow(top, vec3(2.2)), smoothstep(0.0, 1.2, el));
        vec3 c = mix(paint, grad, smoothstep(0.55, 0.95, el));
        c = mix(pow(hori, vec3(2.2)) * 0.95, c, smoothstep(-0.05, 0.03, el));
        float s = max(dot(d, normalize(sunDir)), 0.0);
        c += vec3(1.0, 0.75, 0.45) * (pow(s, 600.0) * 6.0 + pow(s, 12.0) * 0.35);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(forEnv ? 500 : 900, 48, 24), mat);
  m.frustumCulled = false; m.renderOrder = -10;
  return m;
}

// ------------------------------------------------------------------------------------------------ build
export function buildExterior(quality: 'high' | 'low'): Exterior {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#e8c9a4', 140, 760);
  scene.background = new THREE.Color('#e8c9a4');
  scene.add(skyDome());

  const stone = TEX.stone2(), stoneN = TEX.stone2N();
  const nScale = new THREE.Vector2(0.9, 0.9);
  const lancet = TEX.lancet();
  const mats: Record<string, THREE.Material> = {
    stone: weather(stdMat({ map: stone, normalMap: stoneN, normalScale: nScale, color: '#e4dccd', roughness: 0.93 })),
    trim: weather(stdMat({ map: stone, normalMap: stoneN, normalScale: nScale, color: '#d6cbb6', roughness: 0.88 }), 0.8),
    dark: weather(stdMat({ map: stone, normalMap: stoneN, color: '#968c7e', roughness: 0.95 })),
    slate: stdMat({ map: TEX.slate(), normalMap: TEX.slateN(), color: '#b4bac6', roughness: 0.55 }),
    lead: stdMat({ color: '#4c5560', roughness: 0.42, metalness: 0.45 }),
    glass: stdMat({ map: lancet, emissiveMap: lancet, emissive: '#ffb066', emissiveIntensity: 0.12, roughness: 0.14, metalness: 0.4 }),
    lit: stdMat({ map: lancet, emissiveMap: lancet, emissive: '#ffb066', emissiveIntensity: 0.85, roughness: 0.3, metalness: 0.1 }),
    door: stdMat({ map: TEX.wood(), color: '#8a5a38', roughness: 0.75 }),
    iron: stdMat({ color: '#1b1d21', roughness: 0.5, metalness: 0.6 }),
    gold: stdMat({ color: '#d4a94e', roughness: 0.3, metalness: 0.9 }),
    gravel: stdMat({ map: TEX.gravel(), color: '#d8d6d2', roughness: 0.95 }),
    grass: stdMat({ map: DRAWN.grass(), roughness: 1 }),
    bronze: stdMat({ color: '#3a3a34', roughness: 0.35, metalness: 0.85 }),
    trunk: stdMat({ color: '#4a3a2c', roughness: 0.95 }),
    leafA: stdMat({ map: DRAWN.leaves('#c8641e'), roughness: 0.85 }),
    leafB: stdMat({ map: DRAWN.leaves('#d9a032'), roughness: 0.85 }),
    leafC: stdMat({ map: DRAWN.leaves('#8a2f1c'), roughness: 0.85 }),
    leafD: stdMat({ map: DRAWN.leaves('#5d7a2e'), roughness: 0.85 }),
    hedge: stdMat({ map: DRAWN.leaves('#3f5e26'), roughness: 0.9 }),
    foliage: stdMat({ map: TEX.foliage(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85 }),
    core: stdMat({ map: DRAWN.leaves('#6e3416'), color: '#9a7a62', roughness: 1 }),
    lamp: stdMat({ color: '#ffd9a0', emissive: '#ffb860', emissiveIntensity: 0.55 }),
    flags: stdMat({ map: TEX.floor(), color: '#e2d6c2', roughness: 0.55 }),
    panel: stdMat({ map: TEX.wood(), color: '#6e4426', roughness: 0.6 }),
    beam: stdMat({ map: TEX.wood(), color: '#4f3019', roughness: 0.7 }),
    gilt: stdMat({ color: '#c89a48', roughness: 0.35, metalness: 0.8 }),
    plaster: stdMat({ color: '#a88f6c', roughness: 0.92 }),
  };
  const glassMats = [mats.glass, mats.lit];
  const B = new Builder(mats, { stone: 3.6, trim: 1.8, dark: 2.4, slate: 3.2, gravel: 1.9, grass: 5, door: 1.6, hedge: 1.5, flags: 2.2, panel: 1.2, beam: 1.4 });

  const H = 20;          // wing height
  const W0 = 9, W1 = 56; // wing x range (each side)
  const PZ = 5;          // pavilions stand forward

  // ---------- window
  const win = (x: number, y: number, z: number, w: number, h: number, ry = 0, lit = false, mullion = true) => {
    const rot = new THREE.Matrix4().makeRotationY(ry);
    const at = (gx: number, gy: number, gz: number) => new THREE.Vector3(gx, gy, gz).applyMatrix4(rot).add(new THREE.Vector3(x, y, z));
    const ring = archRing(w, h * 0.7, h, 0.32, 0.45); ring.applyMatrix4(rot); ring.translate(x, y, z); B.add('trim', ring);
    const gl = new THREE.ShapeGeometry(archShape(w, h * 0.7, h), 10);
    gl.computeBoundingBox(); const bb = gl.boundingBox!; const uv = gl.attributes.uv as THREE.BufferAttribute; const pp = gl.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (pp.getX(i) - bb.min.x) / (bb.max.x - bb.min.x), (pp.getY(i) - bb.min.y) / (bb.max.y - bb.min.y));
    gl.applyMatrix4(rot); const c = at(0, 0, 0.04); gl.translate(c.x, c.y, c.z);
    B.add(lit ? 'lit' : 'glass', gl, false);
    // deep reveal: the window sits back in the wall, with a hood mould over the arch
    const hood = archRing(w + 0.5, h * 0.7, h + 0.3, 0.16, 0.28); hood.applyMatrix4(rot); hood.translate(x, y, z); B.add('trim', hood);
    const sill = new THREE.BoxGeometry(w + 0.7, 0.22, 0.55); sill.applyMatrix4(rot); const sc = at(0, -0.11, 0.3); sill.translate(sc.x, sc.y, sc.z); B.add('trim', sill);
    void mullion;
    void glassMats;
  };

  // ---------- battlements along a top edge (front face at z, running x0..x1, top of wall at y)
  const battlements = (x0: number, x1: number, y: number, z: number, ry = 0, depth = 0.7) => {
    const len = x1 - x0; const n = Math.max(2, Math.round(len / 1.7));
    const rot = new THREE.Matrix4().makeRotationY(ry);
    const course = new THREE.BoxGeometry(len + 0.5, 0.35, depth + 0.4); course.translate((x0 + x1) / 2, y - 0.18, z - depth / 2 + 0.2); course.applyMatrix4(rot); B.add('trim', course);
    const para = new THREE.BoxGeometry(len, 0.9, depth); para.translate((x0 + x1) / 2, y + 0.45, z - depth / 2); para.applyMatrix4(rot); B.add('stone', para);
    for (let i = 0; i < n; i++) {
      const mx = x0 + (i + 0.5) * len / n;
      const m = new THREE.BoxGeometry(len / n * 0.55, 0.75, depth); m.translate(mx, y + 0.9 + 0.37, z - depth / 2); m.applyMatrix4(rot); B.add('stone', m);
    }
  };

  // ---------- pinnacle
  const pinnacle = (x: number, y: number, z: number, s = 1) => {
    B.box('trim', x, y + 0.9 * s, z, 0.7 * s, 1.8 * s, 0.7 * s);
    B.put('trim', pyramid(0.48 * s, 2.6 * s), x, y + 1.8 * s, z);
    B.put('gold', new THREE.SphereGeometry(0.12 * s, 8, 6), x, y + 4.5 * s, z);
  };

  // ---------- an octagonal turret with a spirelet
  const turret = (x: number, z: number, h: number, r: number, spire: number) => {
    B.put('stone', new THREE.CylinderGeometry(r, r * 1.05, h, 8), x, h / 2, z, 0, Math.PI / 8);
    for (let y = 6; y < h - 4; y += 7) B.put('trim', new THREE.CylinderGeometry(r + 0.12, r + 0.12, 0.3, 8), x, y, z, 0, Math.PI / 8);
    // arrow-slit windows
    for (let y = 5; y < h - 5; y += 7) for (const a of [0, Math.PI / 2, -Math.PI / 2]) { const dx = Math.sin(a) * (r + 0.02), dz = Math.cos(a) * (r + 0.02); B.put('glass', new THREE.PlaneGeometry(0.4, 1.6), x + dx, y + 1.2, z + dz, 0, a, 0, 1, false); }
    // crenellated top
    B.put('trim', new THREE.CylinderGeometry(r + 0.35, r + 0.2, 0.6, 8), x, h + 0.3, z, 0, Math.PI / 8);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + Math.PI / 8; B.box('stone', x + Math.sin(a) * (r + 0.1), h + 0.95, z + Math.cos(a) * (r + 0.1), 0.6, 0.8, 0.45, a); }
    B.put('lead', pyramid(r * 0.95, spire, 8), x, h + 0.6, z, 0, Math.PI / 8);
    B.put('gold', new THREE.SphereGeometry(0.22, 8, 6), x, h + 0.6 + spire + 0.1, z);
  };

  // ======================================================================== the wings
  for (const side of [-1, 1]) {
    const xa = side * W0, xb = side * W1;
    const x0 = Math.min(xa, xb), x1 = Math.max(xa, xb), len = x1 - x0;
    B.box('stone', (x0 + x1) / 2, H / 2, -8, len, H, 16);
    B.box('dark', (x0 + x1) / 2, 0.6, 0.15, len, 1.2, 0.3);  // plinth
    // string courses between floors
    for (const y of [6.2, 12.4]) B.box('trim', (x0 + x1) / 2, y, 0.12, len, 0.3, 0.3);
    battlements(x0, x1, H, 0.25);
    // roof behind the parapet
    B.put('slate', prism(len + 0.2, 16, 7), (x0 + x1) / 2, H, -8);
    // tall Tudor chimneys
    for (let i = 0; i < 3; i++) {
      const cx = x0 + len * (0.2 + i * 0.3);
      for (let k = 0; k < 3; k++) B.put('dark', new THREE.CylinderGeometry(0.35, 0.4, 5, 8), cx + (k - 1) * 0.9, H + 6.5, -10);
      B.box('dark', cx, H + 4.5, -10, 3.2, 1.2, 1.4);
    }
    // bays: buttress, then three rows of windows
    const bays = 8, bw = len / bays;
    for (let b = 0; b <= bays; b++) {
      const bx = x0 + b * bw;
      B.box('stone', bx, (H - 2) / 2, 0.55, 0.9, H - 2, 1.1);
      B.box('stone', bx, 3, 0.9, 1.1, 6, 1.8);
      B.put('trim', prism(1.1, 1.8, 0.8), bx, 6, 0.9);
      pinnacle(bx, H + 0.9, 0.55, 0.8);
    }
    for (let b = 0; b < bays; b++) {
      const cx = x0 + (b + 0.5) * bw;
      const r = (b * 7 + (side > 0 ? 3 : 0)) % 5;
      win(cx, 1.9, 0, 2.6, 3.6, 0, r === 1);
      win(cx, 7.4, 0, 2.6, 4.2, 0, r === 3 || r === 0);
      win(cx, 13.4, 0, 2.2, 3.3, 0, r === 2);
    }
    // ivy climbing the inner corners
    const ivy = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 11.4), new THREE.MeshStandardMaterial({ map: TEX.ivy(), alphaTest: 0.4, roughness: 0.9, side: THREE.DoubleSide }));
    ivy.position.set(side * (W0 + 3.4), 5.5, 0.32); scene.add(ivy);
    const ivy2 = ivy.clone(); ivy2.position.set(side * (W1 - 3.5), 4.5, 0.32); ivy2.scale.set(1.1, 0.8, 1); scene.add(ivy2);
  }

  // ======================================================================== end pavilions
  for (const side of [-1, 1]) {
    const cx = side * 63, h = 27;
    B.box('stone', cx, h / 2, -6, 15, h, 22);
    B.box('dark', cx, 0.6, PZ + 0.15, 15, 1.2, 0.3);
    for (const y of [6.2, 12.4, 19]) B.box('trim', cx, y, PZ + 0.12, 15, 0.3, 0.3);
    battlements(cx - 7.5, cx + 7.5, h, PZ + 0.25);
    B.put('slate', pyramid(10.5, 9), cx, h, -6);
    // a big oriel-style window row, three tall lights
    for (let i = -1; i <= 1; i++) { win(cx + i * 3.6, 1.9, PZ, 2.4, 3.6, 0, i === 0); win(cx + i * 3.6, 7.6, PZ, 2.4, 9.5, 0, i !== 0); win(cx + i * 3.6, 20, PZ, 2.0, 3.4); }
    // inner side faces of the pavilion, seen from the forecourt
    for (const k of [0, 1]) win(cx - side * 7.5, k ? 13.4 : 7.4, 1.6, 1.8, 3.4, -side * Math.PI / 2, k === 0);
    turret(cx - 7.6, PZ - 0.2, h + 3, 1.7, 7);
    turret(cx + 7.6, PZ - 0.2, h + 3, 1.7, 7);
  }

  // ======================================================================== the great tower
  {
    const TW = 16, TD = 15, TH = 48, front = 3, cz = front - TD / 2;
    // the tower is solid except for the deep porch: its front 2.2 m is built round the doorway
    const PD = 2.2;
    // behind the doors: an entrance hall (VW wide, VD deep, floor on the top landing at 1.2, ceiling at VC)
    const VW = 6, VD = 7, VC = 9.8, v0 = front - PD, v1 = v0 - VD;
    B.box('stone', 0, TH / 2, (front - TD + v1) / 2, TW, TH, v1 - (front - TD));
    for (const s of [-1, 1]) B.box('stone', s * (TW + VW) / 4, TH / 2, (v0 + v1) / 2, (TW - VW) / 2, TH, VD);
    B.box('stone', 0, (VC + TH) / 2, (v0 + v1) / 2, VW, TH - VC, VD);
    B.box('trim', 0, 0.6, (v0 + v1) / 2, VW, 1.2, VD);
    B.box('stone', 0, (TH + 11) / 2, front - PD / 2, TW, TH - 11, PD);
    for (const s of [-1, 1]) B.box('stone', s * (TW / 2 + 3.4) / 2, 5.5, front - PD / 2, TW / 2 - 3.4, 11, PD);
    { const sh = new THREE.Shape(); sh.moveTo(-3.4, 0); sh.lineTo(3.4, 0); sh.lineTo(3.4, 9.8); sh.lineTo(-3.4, 9.8); sh.closePath(); sh.holes.push(archShape(5.4, 4.6, 8.2));
      const g = new THREE.ExtrudeGeometry(sh, { depth: PD, bevelEnabled: false, curveSegments: 10 }); g.translate(0, 1.2, front - PD); B.add('stone', g); }
    for (const s of [-1, 1]) B.box('dark', s * (TW / 2 + 3.4) / 2, 0.6, front + 0.15, TW / 2 - 3.4, 1.2, 0.3);
    for (const y of [23, 34]) B.box('trim', 0, y, front + 0.15, TW + 0.4, 0.45, 0.4);
    // stepped corner buttresses (the turrets sit on them)
    for (const s of [-1, 1]) {
      B.box('stone', s * (TW / 2 + 0.2), 9, front - 0.1, 2.4, 18, 2.6);
      B.box('stone', s * (TW / 2 + 0.1), 25, front - 0.3, 2.0, 18, 2.2);
      turret(s * (TW / 2 + 0.1), front - 0.3, TH + 4, 1.5, 9);
    }
    // the porch arch: a deep doorway with the great doors inside
    const ring = archRing(5.4, 4.6, 8.2, 0.7, 1.5); ring.translate(0, 1.2, front); B.add('trim', ring);
    for (let k = 0; k < 3; k++) { const r2 = archRing(5.4 - k * 0.45, 4.6 - k * 0.2, 8.2 - k * 0.35, 0.22, 0.5); r2.translate(0, 1.2, front - 0.5 - k * 0.5); B.add(k % 2 ? 'trim' : 'dark', r2); }
    // doors (each leaf a separate mesh so they can swing open)
    const doorMat = mats.door;
    const leafGeo = (sgn: number) => {
      const s = archShape(5.4 - 3 * 0.45, 4.2, 7.0);
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.18, bevelEnabled: false, curveSegments: 10 });
      // keep only this leaf's half by squashing: we cut with a clipping box later is overkill, so build two halves as mirrored boxes + arch tops
      g.dispose();
      const half = new THREE.Shape();
      const w = (5.4 - 3 * 0.45) / 2;
      half.moveTo(0, 0); half.lineTo(w * sgn, 0); half.lineTo(w * sgn, 4.2); half.quadraticCurveTo(w * sgn, 4.2 + 2.8 * 0.55, 0, 7.0); half.lineTo(0, 0);
      const hg = new THREE.ExtrudeGeometry(half, { depth: 0.18, bevelEnabled: false, curveSegments: 10 });
      hg.translate(-w * sgn, 0, 0); // hinge at the outer edge
      // planks: world UVs on the front
      const p = hg.attributes.position as THREE.BufferAttribute; const uv = hg.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 1.4, p.getY(i) / 1.4);
      return hg;
    };
    const doors: THREE.Group[] = [];
    for (const s of [-1, 1]) {
      const pivot = new THREE.Group();
      const w = (5.4 - 3 * 0.45) / 2;
      pivot.position.set(s * w, 1.2, front - PD + 0.25);
      const leaf = new THREE.Mesh(leafGeo(s), doorMat); leaf.castShadow = true; leaf.receiveShadow = true;
      pivot.add(leaf);
      // iron strap hinges and a ring handle
      for (const y of [1.2, 3.4, 5.4]) { const strap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.85, 0.12, 0.04), mats.iron); strap.position.set(-s * w * 0.45, y, 0.2); pivot.add(strap); }
      const ringH = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.03, 6, 16), mats.gold); ringH.position.set(-s * (w * 2 - 0.35), 2.8, 0.24); pivot.add(ringH);
      scene.add(pivot); doors.push(pivot);
    }
    (scene.userData as { doors?: THREE.Group[] }).doors = doors;
    // ---- the entrance hall seen (and walked into) through the open doors
    {
      const zc = (v0 + v1) / 2, F = 1.2, hw = VW / 2;
      B.box('flags', 0, F - 0.04, zc, VW, 0.12, VD + 0.4);
      // oak panelling to 2.6 m, a gilt dado, warm plaster above, a moulded cornice and a beamed ceiling
      for (const s of [-1, 1]) {
        B.box('door', s * (hw - 0.05), F + 1.3, zc, 0.1, 2.6, VD);
        for (let k = 0; k < 6; k++) B.box('panel', s * (hw - 0.12), F + 1.25, v0 - 0.7 - k * 1.12, 0.06, 1.9, 0.86);
        B.box('gilt', s * (hw - 0.13), F + 2.62, zc, 0.08, 0.08, VD);
        B.box('plaster', s * (hw - 0.02), (F + 2.6 + VC) / 2, zc, 0.04, VC - F - 2.6, VD);
        B.box('trim', s * (hw - 0.18), VC - 0.25, zc, 0.36, 0.5, VD);
      }
      B.box('plaster', 0, VC - 0.02, zc, VW, 0.04, VD);
      for (let k = 0; k < 5; k++) B.box('beam', 0, VC - 0.2, v0 - 0.8 - k * 1.4, VW, 0.36, 0.3);
      // the far wall: a panelled oak screen with glazed inner doors, lit from the corridor beyond
      B.box('door', 0, F + 1.6, v1 + 0.06, VW, 3.2, 0.12);
      B.box('plaster', 0, (F + 3.2 + VC) / 2, v1 + 0.02, VW, VC - F - 3.2, 0.04);
      B.box('beam', 0, F + 3.25, v1 + 0.14, VW, 0.18, 0.16);
      for (const s of [-1, 1]) {
        B.box('beam', s * 0.86, F + 1.35, v1 + 0.15, 0.12, 2.7, 0.14);
        B.put('lit', new THREE.PlaneGeometry(0.62, 1.5), s * 0.42, F + 1.75, v1 + 0.16, 0, 0, 0, 1, false);
        B.box('beam', s * 0.42, F + 0.6, v1 + 0.15, 0.7, 0.9, 0.08);
        for (let k = 0; k < 2; k++) B.box('panel', s * (1.55 + k * 0.85), F + 1.4, v1 + 0.15, 0.66, 2.2, 0.06);
      }
      B.box('beam', 0, F + 2.75, v1 + 0.15, 1.84, 0.12, 0.14);
      // runner up the middle, a hall table, a clock and portraits
      const rug = new THREE.Mesh(new THREE.PlaneGeometry(1.5, VD - 0.6), new THREE.MeshStandardMaterial({ map: DRAWN.rug(), roughness: 0.95 }));
      rug.rotation.x = -Math.PI / 2; rug.position.set(0, F + 0.045, zc); rug.receiveShadow = true; scene.add(rug);
      B.box('beam', 2.45, F + 0.82, -3.6, 0.5, 0.06, 1.5);
      for (const dz of [-0.65, 0.65]) for (const dx of [-0.2, 0.2]) B.box('beam', 2.45 + dx, F + 0.4, -3.6 + dz, 0.05, 0.8, 0.05);
      B.put('gold', new THREE.CylinderGeometry(0.07, 0.11, 0.3, 10), 2.45, F + 1.0, -3.3);
      B.box('beam', -2.6, F + 1.1, -4.6, 0.5, 2.2, 0.45);
      B.put('gold', new THREE.CircleGeometry(0.17, 20), -2.32, F + 1.75, -4.6, 0, Math.PI / 2, 0, 1, false);
      const pm = (i: number) => new THREE.MeshStandardMaterial({ map: TEX.portrait(i), roughness: 0.6 });
      const portraits: [number, number, number][] = [[-1, -1.6, 0], [-1, -3.8, 1], [1, -1.6, 2], [1, -5.0, 3]];
      for (const [sx, z, i] of portraits) {
        const pic = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.25), pm(i)); pic.position.set(sx * (hw - 0.12), F + 4.1, z); pic.rotation.y = -sx * Math.PI / 2; scene.add(pic);
        B.box('gilt', sx * (hw - 0.06), F + 4.1, z, 0.06, 1.45, 1.15);
      }
      { const pic = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.0), pm(0)); pic.position.set(0, F + 5.3, v1 + 0.13); scene.add(pic); B.box('gilt', 0, F + 5.3, v1 + 0.07, 1.75, 2.25, 0.06); }
      // a hanging lantern and two sconces give it its own warm light
      B.box('iron', 0, VC - 0.8, -2.4, 0.03, 1.2, 0.03);
      B.put('lamp', new THREE.CylinderGeometry(0.28, 0.2, 0.55, 6, 1, true), 0, VC - 1.65, -2.4, 0, 0, 0, 1, false);
      B.put('iron', new THREE.ConeGeometry(0.34, 0.26, 6), 0, VC - 1.25, -2.4);
      for (const s of [-1, 1]) { B.put('lamp', new THREE.SphereGeometry(0.09, 8, 6), s * (hw - 0.22), F + 3.2, -0.6, 0, 0, 0, 1, false); B.box('gilt', s * (hw - 0.14), F + 3.05, -0.6, 0.12, 0.25, 0.08); }
      const hallLight = new THREE.PointLight('#ffc27a', 12, 10, 1.5); hallLight.position.set(0, VC - 3.4, -2.2); scene.add(hallLight);
    }
    // the great window above the porch
    win(0, 13.4, front, 5.4, 9.0, 0, false);
    // two lights either side
    for (const s of [-1, 1]) { win(s * 5, 13, front, 1.6, 6.5, 0, true, false); win(s * 5, 2.4, front, 1.5, 4.0, 0, false, false); }
    // the clock
    const clock = new THREE.Mesh(new THREE.CircleGeometry(3.3, 48), new THREE.MeshStandardMaterial({ map: DRAWN.clock(), roughness: 0.5, emissive: '#fff2d8', emissiveMap: DRAWN.clock(), emissiveIntensity: 0.25 }));
    clock.position.set(0, 28.5, front + 0.12); scene.add(clock);
    B.put('gold', new THREE.TorusGeometry(3.35, 0.16, 8, 48), 0, 28.5, front + 0.12);
    const hands = new THREE.Group(); hands.position.set(0, 28.5, front + 0.2); scene.add(hands);
    const hourH = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.8, 0.06), mats.iron); hourH.geometry.translate(0, 0.8, 0); hands.add(hourH);
    const minH = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.7, 0.06), mats.iron); minH.geometry.translate(0, 1.25, 0); hands.add(minH);
    hourH.rotation.z = -(4 + 10 / 60) / 12 * Math.PI * 2; minH.rotation.z = -10 / 60 * Math.PI * 2;
    (scene.userData as { minH?: THREE.Mesh }).minH = minH;
    // belfry: tall paired louvred openings on each face
    for (const s of [-1, 1]) {
      const r = archRing(1.8, 5, 7, 0.3, 0.5); r.translate(s * 2.4, 37, front); B.add('trim', r);
      const louvre = new THREE.ShapeGeometry(archShape(1.8, 5, 7)); louvre.translate(s * 2.4, 37, front - 0.2); B.add('dark', louvre, false);
      for (let k = 0; k < 8; k++) B.box('trim', s * 2.4, 37.6 + k * 0.7, front - 0.05, 1.8, 0.1, 0.3);
      // side faces
      const rs = archRing(1.8, 5, 7, 0.3, 0.5); rs.rotateY(s * Math.PI / 2); rs.translate(s * TW / 2, 37, cz); B.add('trim', rs);
    }
    battlements(-TW / 2, TW / 2, TH, front + 0.25, 0, 0.8);
    battlements(-TW / 2, TW / 2, TH, TD - front + 0.25, Math.PI, 0.8);
    battlements(-front, TD - front, TH, TW / 2 + 0.25, Math.PI / 2, 0.8);
    battlements(-(TD - front), front, TH, TW / 2 + 0.25, -Math.PI / 2, 0.8);
    // central spire
    B.put('lead', pyramid(6.2, 15), 0, TH + 0.3, cz);
    for (const s of [-1, 1]) { B.put('lead', prism(2.2, 2.2, 2.4), s * 0 + 0, TH + 3.5, cz + s * 3.7, 0, Math.PI / 2); }
    B.put('gold', new THREE.CylinderGeometry(0.06, 0.06, 3, 6), 0, TH + 16, cz);
    B.put('gold', new THREE.SphereGeometry(0.35, 10, 8), 0, TH + 15.4, cz);
    // weathervane: a little raven
    const vane = new THREE.Group(); vane.position.set(0, TH + 17.3, cz);
    const vb = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.6, 6), mats.gold); vb.rotation.z = Math.PI / 2; vane.add(vb);
    const vt = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.05, 0.6), mats.gold); vt.position.x = -1; vane.add(vt);
    scene.add(vane); (scene.userData as { vane?: THREE.Group }).vane = vane;
    // flagpole off the front-left turret
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 7, 6), mats.iron); pole.position.set(-(TW / 2 + 0.1), TH + 4 + 9 + 3.5, front - 0.3); scene.add(pole);
    const flagGeo = new THREE.PlaneGeometry(3.2, 2, 16, 6); flagGeo.translate(1.6, 0, 0);
    const flag = new THREE.Mesh(flagGeo, new THREE.MeshStandardMaterial({ map: flagTexture(), side: THREE.DoubleSide, roughness: 0.8 }));
    flag.position.set(-(TW / 2 + 0.1), TH + 4 + 9 + 5.8, front - 0.3); flag.castShadow = true; scene.add(flag);
    (scene.userData as { flag?: THREE.Mesh }).flag = flag;
    // crest over the door
    const crest = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.4), new THREE.MeshStandardMaterial({ map: flagTexture(), roughness: 0.6 }));
    crest.position.set(0, 12.15, front + 0.05); scene.add(crest);
    const motto = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 0.75), new THREE.MeshStandardMaterial({ map: DRAWN.sign(['SEMPER SUPRA'], '#d8c7a2', '#3a2a1a', 1024, 128), roughness: 0.9 }));
    motto.position.set(0, 10.95, front + 0.05); scene.add(motto);
  }

  // ======================================================================== the chapel behind, and the dining hall lantern
  {
    const cx = -34, cz = -38;
    B.box('stone', cx, 13, cz, 14, 26, 36);
    B.put('slate', prism(36, 14.4, 11), cx, 26, cz, 0, Math.PI / 2);
    // the west front facing us, with a rose-ish window
    win(cx, 9, cz + 18, 6, 12, 0, true);
    const sp = new THREE.Vector3(cx, 0, cz + 14);
    B.box('stone', sp.x, 19, sp.z, 6.5, 38, 6.5);
    B.box('trim', sp.x, 38.3, sp.z, 7.2, 0.6, 7.2);
    B.put('lead', pyramid(3.6, 26, 8), sp.x, 38.6, sp.z, 0, Math.PI / 8);
    for (const a of [-1, 1]) for (const b of [-1, 1]) pinnacle(sp.x + a * 3, 38.6, sp.z + b * 3, 1.2);
    // dining hall with its lantern, right
    B.box('stone', 30, 12, -36, 30, 24, 16);
    B.put('slate', prism(30, 16.4, 9), 30, 24, -36);
    B.box('lead', 30, 34, -36, 3, 4, 3);
    B.put('lead', pyramid(2.4, 6, 8), 30, 36, -36, 0, Math.PI / 8);
    // the rest of the college behind and beside: boarding houses with rows of windows, string courses, buttresses,
    // gabled dormers and chimney stacks, so nothing on the skyline is a blank block
    const flatWin = (x: number, y: number, z: number, w: number, h: number, ry: number, lit: boolean) => {
      const c = Math.cos(ry), sn = Math.sin(ry);
      const at = (dx: number, dz: number): [number, number] => [x + dx * c + dz * sn, z - dx * sn + dz * c];
      const [gx, gz] = at(0, 0.03);
      B.put(lit ? 'lit' : 'glass', new THREE.PlaneGeometry(w, h), gx, y + h / 2, gz, 0, ry, 0, 1, false);
      const [sx, sz] = at(0, 0.18); B.box('trim', sx, y - 0.1, sz, w + 0.5, 0.2, 0.36, ry);
      const [hx, hz] = at(0, 0.12); B.box('trim', hx, y + h + 0.14, hz, w + 0.45, 0.28, 0.24, ry);
      for (const d of [-1, 1]) { const [jx, jz] = at(d * (w / 2 + 0.12), 0.08); B.box('trim', jx, y + h / 2, jz, 0.24, h, 0.16, ry); }
      const [mx, mz] = at(0, 0.06); B.box('trim', mx, y + h / 2, mz, 0.1, h, 0.08, ry);
    };
    for (let i = 0; i < 9; i++) {
      const x = -120 + i * 30 + ((i * 37) % 11), z = -60 - ((i * 53) % 30), h = 16 + ((i * 31) % 10);
      const BW = 22, BD = 14;
      B.box('stone', x, h / 2, z, BW, h, BD);
      B.box('dark', x, 0.6, z + BD / 2 + 0.1, BW + 0.2, 1.2, 0.3);
      B.put('slate', prism(BW + 0.4, BD + 0.4, 7), x, h, z);
      B.box('trim', x, h - 0.2, z + BD / 2 + 0.12, BW + 0.3, 0.4, 0.3);
      const floors = Math.floor((h - 2) / 4.6);
      for (let f = 0; f < floors; f++) {
        const y = 1.6 + f * 4.6;
        if (f > 0) B.box('trim', x, y - 0.6, z + BD / 2 + 0.08, BW, 0.22, 0.2);
        for (let k = 0; k < 5; k++) flatWin(x - BW / 2 + 2.4 + k * 4.3, y, z + BD / 2, 1.5, 2.6, 0, ((i * 5 + k * 3 + f) % 7) === 0);
        // the end walls too, for the ones seen from the side
        for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) flatWin(x + sd * BW / 2, y, z - BD / 2 + 2.8 + k * 4.2, 1.4, 2.5, sd * Math.PI / 2, false);
      }
      for (const d of [-1, 1]) B.box('stone', x + d * (BW / 2 - 0.3), h / 2, z + BD / 2 + 0.3, 0.8, h, 0.7);
      // dormers in the roof
      for (let k = 0; k < 3; k++) {
        const dx = x - 6 + k * 6;
        B.box('stone', dx, h + 1.4, z + BD / 2 - 2.2, 2.2, 2.4, 2.4);
        B.put('slate', prism(2.8, 2.8, 1.5), dx, h + 2.6, z + BD / 2 - 2.2, 0, Math.PI / 2);
        flatWin(dx, h + 0.6, z + BD / 2 - 1.0, 1.0, 1.4, 0, k === 1 && i % 2 === 0);
      }
      // chimney stacks with pots
      for (const cxo of [-7, 7]) {
        B.box('dark', x + cxo, h + 5, z - 1, 2.2, 5, 1.2);
        B.box('trim', x + cxo, h + 7.6, z - 1, 2.5, 0.3, 1.5);
        for (const po of [-0.6, 0, 0.6]) B.put('dark', new THREE.CylinderGeometry(0.2, 0.25, 0.9, 7), x + cxo + po, h + 8.2, z - 1);
      }
    }
  }

  // ======================================================================== the skyline: great spires, gables, flying arches
  {
    // two tall spire towers behind the wings, joined to the great tower by flying arches (concept/03)
    for (const s of [-1, 1]) {
      const x = s * 25, z = -11, top = 40;
      B.box('stone', x, top / 2, z, 7, top, 7);
      for (const y of [H + 0.4, 31]) B.box('trim', x, y, z, 7.5, 0.4, 7.5);
      for (const fz of [z + 3.5]) { win(x, H + 2.5, fz, 2.0, 6.5, 0, false); }
      for (const a of [-1, 1]) for (const b of [-1, 1]) {
        B.box('stone', x + a * 3.3, top / 2, z + b * 3.3, 1.3, top, 1.3);
        pinnacle(x + a * 3.3, top, z + b * 3.3, 1.3);
      }
      battlements(x - 3.5, x + 3.5, top, z + 3.75, 0, 0.6);
      B.put('lead', pyramid(3.2, 24, 8), x, top + 0.2, z, 0, Math.PI / 8);
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; B.put('lead', prism(1.4, 1.2, 1.8), x + Math.sin(a) * 2.2, top + 5, z + Math.cos(a) * 2.2, 0, a + Math.PI / 2); }
      B.put('gold', new THREE.SphereGeometry(0.3, 10, 8), x, top + 24.6, z);
      // flying arch from the great tower to the spire tower
      const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(s * 8.2, 36, -6), new THREE.Vector3(s * 14, 37, -8.5), new THREE.Vector3(s * 21.6, 29, -10));
      B.add('trim', new THREE.TubeGeometry(c, 16, 0.45, 6, false));
      const c2 = new THREE.QuadraticBezierCurve3(new THREE.Vector3(s * 8.2, 33.5, -6), new THREE.Vector3(s * 13, 31.5, -8.5), new THREE.Vector3(s * 21.6, 25, -10));
      B.add('trim', new THREE.TubeGeometry(c2, 16, 0.3, 6, false));
    }
    // stepped gables rising through the parapet along each wing, each with a tall window and a pinnacle
    for (const side of [-1, 1]) for (const f of [0.19, 0.81]) {
      const cx = side * (W0 + (W1 - W0) * f), gw = 5.2;
      B.box('stone', cx, H + 1.3, -0.8, gw, 2.6, 2.4);
      B.put('stone', prism(2.4, gw, 4.2), cx, H + 2.6, -0.8, 0, Math.PI / 2);
      const cope = prism(2.6, gw + 0.5, 4.5); B.put('trim', cope, cx, H + 2.45, -0.85, 0, Math.PI / 2);
      win(cx, H + 0.4, 0.42, 1.6, 4.2, 0, f < 0.5);
      pinnacle(cx, H + 6.8, -0.8, 0.9);
      for (const d of [-1, 1]) pinnacle(cx + d * (gw / 2), H + 2.6, -0.2, 0.7);
    }
  }

  // ======================================================================== ground: forecourt, lawn, drive
  {
    // gravel forecourt (a big flat box so its edges have a little lip against the grass)
    B.box('gravel', 0, -0.04, 23, 90, 0.08, 46);
    // drive
    for (let z = 46; z < 300; z += 20) B.box('gravel', 0, -0.04, z + 10, 8, 0.08, 20.2);
    // grass all round
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), mats.grass);
    const gt = TEX.lawn().clone(); gt.needsUpdate = true; gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.repeat.set(1600 / 3.4, 1600 / 3.4); gt.anisotropy = 8;
    const gm = vary(new THREE.MeshStandardMaterial({ map: gt, roughness: 1, color: '#ffffff' }));
    grass.material = gm;
    grass.rotation.x = -Math.PI / 2; grass.position.y = -0.09; grass.receiveShadow = true; scene.add(grass);
    // oval lawn with a stone kerb
    const lawn = new THREE.Mesh(new THREE.CircleGeometry(1, 48), vary(new THREE.MeshStandardMaterial({ map: (() => { const t = TEX.lawn().clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(18 / 3.4, 13 / 3.4); t.anisotropy = 8; return t; })(), roughness: 1 }), '#c4d090', '#a4b070'));
    lawn.rotation.x = -Math.PI / 2; lawn.scale.set(9, 6.5, 1); lawn.position.set(0, 0.03, 30); lawn.receiveShadow = true; scene.add(lawn);
    const kerb = new THREE.TorusGeometry(1, 0.03, 4, 64); kerb.rotateX(Math.PI / 2); kerb.scale(9.05, 2.4, 6.55); kerb.translate(0, 0.05, 30); B.add('trim', kerb);
    // the raven statue on its plinth
    B.box('trim', 0, 1.2, 30, 2.2, 2.4, 2.2);
    B.box('stone', 0, 0.25, 30, 3, 0.5, 3);
    B.box('trim', 0, 2.5, 30, 2.6, 0.25, 2.6);
    const raven = new THREE.Group(); raven.position.set(0, 2.6, 30); raven.rotation.y = 0.5;
    const rb = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), mats.bronze); rb.scale.set(0.9, 1.1, 1.5); rb.position.y = 0.9; rb.rotation.x = -0.4; raven.add(rb);
    const rh = new THREE.Mesh(new THREE.SphereGeometry(0.33, 14, 10), mats.bronze); rh.position.set(0, 1.65, 0.55); raven.add(rh);
    const bk = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.55, 8), mats.bronze); bk.rotation.x = Math.PI / 2; bk.position.set(0, 1.6, 0.95); raven.add(bk);
    for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8), mats.bronze); w.scale.set(0.25, 0.9, 1.4); w.position.set(s * 0.45, 1.0, -0.1); w.rotation.set(-0.5, 0, s * 0.35); raven.add(w); }
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.08, 0.9), mats.bronze); tl.position.set(0, 0.55, -0.9); tl.rotation.x = 0.5; raven.add(tl);
    raven.traverse(o => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
    scene.add(raven);
    // low clipped hedges along the front of the building, and box balls by the steps
    for (const s of [-1, 1]) {
      B.put('hedge', new THREE.BoxGeometry(44, 1.0, 1.4), s * 31.5, 0.5, 3.0);
      for (const dx of [7.6, 10]) B.put('hedge', new THREE.SphereGeometry(0.8, 12, 9), s * dx, 0.7, 6.4);
    }
    // the entrance steps and their low side walls
    for (let i = 0; i < 6; i++) { const zf = 6.6 - i * 0.6; B.box('trim', 0, (i + 1) * 0.1, (zf + 1.5) / 2, 12, (i + 1) * 0.2, zf - 1.5); }
    B.box('trim', 0, 0.6, 2.3, 9, 1.2, 1.6); // top landing under the porch
    for (const s of [-1, 1]) {
      B.box('stone', s * 6.3, 0.9, 4.8, 0.6, 1.8, 3.8);
      B.box('trim', s * 6.3, 1.85, 4.8, 0.8, 0.15, 4.0);
      B.box('trim', s * 6.3, 2.2, 6.6, 0.9, 0.7, 0.9);
      B.put('iron', new THREE.CylinderGeometry(0.06, 0.06, 2.2, 6), s * 6.3, 3.6, 6.6);
      const lampM = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.7, 0.5), mats.lamp); lampM.position.set(s * 6.3, 4.9, 6.6); scene.add(lampM);
      B.put('iron', pyramid(0.45, 0.35), s * 6.3, 5.25, 6.6);
    }
    // stone urns of autumn flowers on the step walls, benches and a bicycle rack along the front, a notice board
    for (const s of [-1, 1]) {
      const ux = s * 6.3, uz = 3.4;
      B.put('trim', new THREE.LatheGeometry([[0.0, 0], [0.22, 0], [0.12, 0.12], [0.14, 0.3], [0.38, 0.55], [0.42, 0.7], [0.0, 0.7]].map(([a, b]) => new THREE.Vector2(a, b)), 14), ux, 1.92, uz);
      for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2; B.put(k % 3 ? 'leafB' : 'leafA', new THREE.IcosahedronGeometry(0.16, 1), ux + Math.cos(a) * 0.22, 2.68 + (k % 2) * 0.08, uz + Math.sin(a) * 0.22); }
      B.put('hedge', new THREE.IcosahedronGeometry(0.22, 1), ux, 2.75, uz);
      // benches either side of the lawn path
      for (const bz of [12, 20]) {
        const bx = s * 9.5;
        for (let k = 0; k < 4; k++) B.box('door', bx, 0.46, bz - 0.18 + k * 0.12, 1.8, 0.04, 0.09);
        for (let k = 0; k < 3; k++) B.box('door', bx, 0.62 + k * 0.13, bz - 0.27, 1.8, 0.09, 0.03);
        for (const d of [-0.8, 0.8]) { B.box('iron', bx + d, 0.23, bz, 0.05, 0.46, 0.5); B.box('iron', bx + d, 0.7, bz - 0.27, 0.05, 0.5, 0.04); }
      }
    }
    for (let k = 0; k < 7; k++) {
      const x = 13 + k * 0.7;
      B.put('iron', new THREE.TorusGeometry(0.32, 0.02, 4, 14, Math.PI), x, 0.02, 9.6, 0, Math.PI / 2, 0);
      if (k % 2 === 0) {
        // a parked bicycle: two wheels and a frame
        for (const d of [-0.5, 0.5]) B.put('iron', new THREE.TorusGeometry(0.33, 0.025, 4, 18), x, 0.34, 9.6 + d, 0, Math.PI / 2, 0);
        B.put('iron', new THREE.CylinderGeometry(0.02, 0.02, 1.0, 5), x, 0.55, 9.6, Math.PI / 2 - 0.4, 0, 0);
        B.put('iron', new THREE.CylinderGeometry(0.02, 0.02, 0.6, 5), x, 0.6, 9.75, 0.3, 0, 0);
        B.box('leather' in mats ? 'leather' : 'iron', x, 0.92, 9.4, 0.1, 0.04, 0.22);
      }
    }
    B.box('door', -12, 1.3, 8.6, 2.2, 1.4, 0.12);
    for (const d of [-1, 1]) B.box('door', -12 + d * 1.05, 0.8, 8.6, 0.12, 1.6, 0.14);
    const nb = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.2), new THREE.MeshStandardMaterial({ map: DRAWN.sign(['RAVEN HOUSE', 'New pupils report', 'to the Housemaster'], '#1f2d52', '#e7c879', 512, 300), roughness: 0.7 }));
    nb.position.set(-12, 1.3, 8.67); scene.add(nb);
    // the gates far down the drive
    for (const s of [-1, 1]) {
      B.box('stone', s * 5.2, 2.2, 190, 1.4, 4.4, 1.4);
      B.box('trim', s * 5.2, 4.55, 190, 1.7, 0.3, 1.7);
      B.put('bronze', new THREE.SphereGeometry(0.55, 10, 8), s * 5.2, 5.2, 190);
      B.box('stone', s * 30, 0.8, 190, 48, 1.6, 0.8);
      for (let k = 0; k < 18; k++) B.put('iron', new THREE.CylinderGeometry(0.04, 0.04, 3.2, 5), s * (1 + k * 0.22), 1.6, 190.3);
    }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 1.2), new THREE.MeshStandardMaterial({ map: DRAWN.sign(['RAVENSCOURT COLLEGE', 'Founded 1440'], '#1f2d52', '#e7c879', 1024, 320), roughness: 0.6 }));
    sign.position.set(6.4, 2.6, 190.75); scene.add(sign);
    // clipped box hedges line the avenue, broken at each lamp, with a stone kerb along the gravel
    for (let z = 52; z < 186; z += 22) for (const s of [-1, 1]) {
      B.box('hedge', s * 6.4, 0.45, z + 11, 1.1, 0.9, 19.6);
      B.box('hedge', s * 6.4, 0.95, z + 11, 0.9, 0.12, 19.2);
    }
    for (const s of [-1, 1]) B.box('trim', s * 4.08, 0.04, 125, 0.18, 0.1, 126);
    // drive lamps
    for (let z = 52; z < 186; z += 22) for (const s of [-1, 1]) {
      B.put('iron', new THREE.CylinderGeometry(0.07, 0.1, 3.6, 6), s * 5.2, 1.8, z);
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.55, 0.4), mats.lamp); l.position.set(s * 5.2, 3.8, z); scene.add(l);
    }
  }

  // ======================================================================== puddles and ivy
  {
    const pm = new THREE.MeshStandardMaterial({ color: '#2e2a24', roughness: 0.06, metalness: 0.0, envMapIntensity: 1.6, transparent: true, opacity: 0.92 });
    const pud: [number, number, number, number, number][] = [[-7, 13, 2.4, 1.1, 0.3], [5.5, 20, 1.6, 0.8, -0.4], [-13, 26, 3.2, 1.3, 0.1], [9, 11.5, 1.3, 0.6, 0.8], [-3.5, 38, 2.2, 0.9, -0.2], [16, 30, 1.8, 0.9, 0.5], [2, 52, 1.5, 0.7, 0.2]];
    for (const [x, z, sx, sz, r] of pud) {
      const m = new THREE.Mesh(new THREE.CircleGeometry(1, 28), pm);
      m.rotation.set(-Math.PI / 2, 0, r); m.scale.set(sx, sz, 1); m.position.set(x, 0.012, z); m.receiveShadow = true; scene.add(m);
    }
    const ivyMat = new THREE.MeshStandardMaterial({ map: TEX.ivy(), alphaTest: 0.4, roughness: 0.9, side: THREE.DoubleSide });
    const ivy = (x: number, y: number, z: number, w: number, h: number, ry = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), ivyMat); m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); };
    for (const s of [-1, 1]) {
      ivy(s * 9.4, 6.2, 3.1, 7, 12.4);           // up the tower's corner buttresses
      ivy(s * 9.0, 15.5, 3.0, 4.2, 7.5);
      ivy(s * 5.4, 3.4, 3.12, 3.6, 6.4);
      ivy(s * 33.5, 5.5, 0.36, 6.2, 11);
      ivy(s * 56.2, 6.8, 5.32, 7.6, 13.5);
      ivy(s * 70.6, 7.5, 0, 8.4, 15, s * Math.PI / 2);
    }
  }

  // ======================================================================== trees
  {
    const rnd = (() => { let s = 99; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
    // Trees: a trunk with a few boughs and a crown of painted leaf-clump cards (concept/03, storyboard 1). Each card's
    // normals point out from the crown's centre so the crown shades as one soft volume, lit side to shadow side.
    const crownCards = (cx: number, cy: number, cz: number, rx: number, ry: number, n: number, quad: number): THREE.BufferGeometry => {
      const pos: number[] = [], nor: number[] = [], uv: number[] = [];
      const u0 = (quad % 2) * 0.5, v0 = quad < 2 ? 0.5 : 0;
      for (let i = 0; i < n; i++) {
        // points spread over the ellipsoid, a little inside the surface
        const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, rr = 0.75 + rnd() * 0.3;
        const d = new THREE.Vector3(Math.sqrt(1 - u * u) * Math.cos(th), u, Math.sqrt(1 - u * u) * Math.sin(th));
        const c = new THREE.Vector3(cx + d.x * rx * rr, cy + d.y * ry * rr, cz + d.z * rx * rr);
        const size = (0.38 + rnd() * 0.22) * (rx + ry);
        // the card faces out along d, with a random roll
        const fwd = d.clone(); const up0 = Math.abs(fwd.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
        const right = new THREE.Vector3().crossVectors(up0, fwd).normalize(); const up = new THREE.Vector3().crossVectors(fwd, right);
        const roll = rnd() * Math.PI * 2; const cr = Math.cos(roll), sr = Math.sin(roll);
        const R = right.clone().multiplyScalar(cr).addScaledVector(up, sr).multiplyScalar(size / 2);
        const U = up.clone().multiplyScalar(cr).addScaledVector(right, -sr).multiplyScalar(size / 2);
        const corners = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
        for (const [a, b] of corners) {
          const pt = c.clone().addScaledVector(R, a).addScaledVector(U, b);
          pos.push(pt.x, pt.y, pt.z);
          const nn = new THREE.Vector3((pt.x - cx) / rx, (pt.y - cy) / ry * 0.8 + 0.25, (pt.z - cz) / rx).normalize();
          nor.push(nn.x, nn.y, nn.z);
          uv.push(u0 + (a + 1) * 0.25, v0 + (b + 1) * 0.25);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      return g;
    };
    const tree = (x: number, z: number, s: number, dense = 1) => {
      const h = (5 + rnd() * 3) * s;
      B.put('trunk', new THREE.CylinderGeometry(0.2 * s, 0.4 * s, h, 7), x, h / 2, z);
      // a few boughs reaching into the crown
      for (let k = 0; k < 3; k++) { const a = rnd() * Math.PI * 2; B.put('trunk', new THREE.CylinderGeometry(0.06 * s, 0.13 * s, 2.6 * s, 5), x + Math.cos(a) * 0.7 * s, h * 0.8, z + Math.sin(a) * 0.7 * s, Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7); }
      const quad = Math.floor(rnd() * 4) === 3 && rnd() < 0.6 ? Math.floor(rnd() * 3) : Math.floor(rnd() * 4);
      const rx = (2.4 + rnd() * 0.8) * s, ry = (2.1 + rnd() * 0.6) * s;
      // a crown of several lobes round a main mass, so each tree has its own broken outline, not a ball
      const cy = h + ry * 0.2;
      B.put('core', lumpy(rx * 0.72, rnd), x, cy, z, 0, rnd() * 6, 0, [1, ry / rx, 1]);
      const total = Math.round((quality === 'high' ? 72 : 40) * dense);
      B.add('foliage', crownCards(x, cy, z, rx * 0.85, ry * 0.85, Math.round(total * 0.45), quad), false);
      const lobes = 3 + Math.floor(rnd() * 2);
      for (let k = 0; k < lobes; k++) {
        const a = (k / lobes) * Math.PI * 2 + rnd() * 0.8, out = rx * (0.55 + rnd() * 0.25);
        const lx = x + Math.cos(a) * out, lz = z + Math.sin(a) * out, ly = cy + (rnd() - 0.25) * ry * 0.9;
        const lr = rx * (0.45 + rnd() * 0.2), lry = ry * (0.4 + rnd() * 0.2);
        B.put('core', lumpy(lr * 0.58, rnd), lx, ly, lz, 0, rnd() * 6, 0, [1, lry / lr, 1]);
        B.add('foliage', crownCards(lx, ly, lz, lr, lry, Math.round(total * 0.55 / lobes) + 4, rnd() < 0.7 ? quad : (quad + 1) % 4), false);
        // a bough out to the lobe
        const bl = Math.hypot(lx - x, ly - h * 0.75, lz - z);
        const bg = new THREE.CylinderGeometry(0.05 * s, 0.12 * s, bl, 5); bg.translate(0, bl / 2, 0);
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(lx - x, ly - h * 0.75, lz - z).normalize());
        bg.applyQuaternion(q); bg.translate(x, h * 0.75, z); B.add('trunk', bg);
      }
    };
    for (let z = 60; z < 330; z += 13) for (const s of [-1, 1]) tree(s * (9 + rnd() * 2), z + rnd() * 4, 1.05 + rnd() * 0.3);
    for (let i = 0; i < 26; i++) { const s = i % 2 ? 1 : -1; tree(s * (50 + rnd() * 60), 50 + rnd() * 120, 1.2 + rnd() * 0.5); }
    // a belt of trees behind the college so the roofline sits against foliage
    for (let i = 0; i < 40; i++) tree(-180 + i * 9.5 + rnd() * 4, -80 - rnd() * 40, 1.6 + rnd() * 0.7);
    // two big old trees framing the forecourt
    tree(-36, 30, 2.0); tree(38, 26, 2.1);
    if (quality === 'high') for (let i = 0; i < 14; i++) tree((rnd() - 0.5) * 300, 320 + rnd() * 80, 1.6);
  }

  B.build(scene);
  scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && (m.name === 'glass' || m.name === 'lit' || m.name === 'gravel')) m.castShadow = false; });

  // ======================================================================== light
  const sunDir = new THREE.Vector3(0.5, 0.25, 0.8).normalize();
  const hemi = new THREE.HemisphereLight('#bfd2f2', '#7a6440', 1.05); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffd8a6', 3.4);
  sun.castShadow = true;
  const sm = quality === 'high' ? 4096 : 2048;
  sun.shadow.mapSize.set(sm, sm);
  const sc = sun.shadow.camera; sc.left = -75; sc.right = 75; sc.top = 75; sc.bottom = -75; sc.near = 1; sc.far = 400;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);
  // The shadow box follows the action, but only in whole shadow-map texels: sliding it smoothly made every shadow
  // edge crawl and shimmer as the camera or the player moved (the flicker in the doorway).
  const texel = (sc.right - sc.left) / sm;
  const lx = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), sunDir).normalize();
  const ly = new THREE.Vector3().crossVectors(sunDir, lx).normalize();
  const snapF = new THREE.Vector3();
  const placeSun = (focus: THREE.Vector3) => {
    const a = Math.round(focus.dot(lx) / texel) * texel, b = Math.round(focus.dot(ly) / texel) * texel, c = focus.dot(sunDir);
    snapF.copy(lx).multiplyScalar(a).addScaledVector(ly, b).addScaledVector(sunDir, c);
    sun.target.position.copy(snapF);
    sun.position.copy(snapF).addScaledVector(sunDir, 200);
  };
  placeSun(new THREE.Vector3(0, 0, 10));
  // warm bounce off the sunlit stone onto the forecourt
  const fill = new THREE.DirectionalLight('#ffcf9a', 0.5); fill.position.set(0, 10, -30); fill.target.position.set(0, 0, 20); scene.add(fill, fill.target);

  // ======================================================================== life: rooks, leaves
  const rooks: { g: THREE.Group; wl: THREE.Mesh; wr: THREE.Mesh; r: number; h: number; sp: number; a: number }[] = [];
  const rookMat = new THREE.MeshStandardMaterial({ color: '#141416', roughness: 0.6, side: THREE.DoubleSide });
  for (let i = 0; i < 18; i++) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), rookMat); body.scale.set(0.7, 0.6, 1.6); g.add(body);
    const wg = new THREE.PlaneGeometry(0.9, 0.35); wg.translate(0.45, 0, 0); wg.rotateX(-Math.PI / 2);
    const wl = new THREE.Mesh(wg, rookMat); const wr = new THREE.Mesh(wg, rookMat); wr.scale.x = -1; g.add(wl, wr);
    scene.add(g);
    rooks.push({ g, wl, wr, r: 12 + Math.random() * 22, h: 46 + Math.random() * 22, sp: (0.18 + Math.random() * 0.15) * (Math.random() < 0.3 ? -1 : 1), a: Math.random() * Math.PI * 2 });
  }
  const NL = quality === 'high' ? 260 : 120;
  const leafGeo = new THREE.PlaneGeometry(0.12, 0.09);
  const leaves = new THREE.InstancedMesh(leafGeo, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 }), NL);
  const lp: { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Euler; s: number }[] = [];
  const leafCols = ['#c8641e', '#d9a032', '#8a2f1c', '#b5452a', '#e0b84a'];
  for (let i = 0; i < NL; i++) {
    lp.push({ p: new THREE.Vector3((Math.random() - 0.5) * 60, Math.random() * 8, Math.random() * 60), v: new THREE.Vector3(), r: new THREE.Euler(Math.random() * 6, Math.random() * 6, 0), s: 0.6 + Math.random() * 0.8 });
    leaves.setColorAt(i, new THREE.Color(leafCols[i % leafCols.length]));
  }
  leaves.frustumCulled = false; leaves.castShadow = false; scene.add(leaves);
  const dummy = new THREE.Object3D();

  const ud = scene.userData as { flag: THREE.Mesh; vane: THREE.Group; minH: THREE.Mesh };
  const flagPos = (ud.flag.geometry.attributes.position as THREE.BufferAttribute);
  const flagBase = Float32Array.from(flagPos.array as Float32Array);

  const update = (dt: number, t: number, focus: THREE.Vector3) => {
    placeSun(new THREE.Vector3(focus.x, 0, Math.max(-10, Math.min(focus.z, 120))));
    for (const r of rooks) {
      r.a += r.sp * dt;
      const x = Math.cos(r.a) * r.r, z = -4 + Math.sin(r.a) * r.r;
      r.g.position.set(x, r.h + Math.sin(t * 0.7 + r.r) * 2, z);
      r.g.rotation.y = Math.atan2(-Math.sin(r.a) * Math.sign(r.sp), Math.cos(r.a) * Math.sign(r.sp)) ;
      const f = Math.sin(t * 9 + r.r) * 0.6;
      r.wl.rotation.z = f; r.wr.rotation.z = -f;
    }
    // flag ripple
    for (let i = 0; i < flagPos.count; i++) {
      const x = flagBase[i * 3], y = flagBase[i * 3 + 1];
      flagPos.setZ(i, Math.sin(x * 2.2 - t * 6) * 0.22 * (x / 3.2) + Math.sin(y * 3 + t * 4) * 0.05 * (x / 3.2));
    }
    flagPos.needsUpdate = true;
    ud.vane.rotation.y = 0.6 + Math.sin(t * 0.3) * 0.25;
    // leaves blowing across the forecourt from right to left, landing and lifting again
    for (let i = 0; i < NL; i++) {
      const L = lp[i];
      const gust = 0.6 + Math.sin(t * 0.5 + i) * 0.4;
      if (L.p.y > 0.02) { L.p.x -= (1.2 * gust) * dt * L.s; L.p.y -= 0.5 * dt * L.s; L.p.z += Math.sin(t + i) * 0.3 * dt; L.r.x += dt * 2 * L.s; L.r.y += dt * 1.5; }
      else { L.p.y = 0.02; L.r.x = -Math.PI / 2; if (Math.random() < dt * 0.15) L.p.y = 0.03 + Math.random(); L.p.x -= 0.2 * dt * gust; }
      if (L.p.x < focus.x - 30) { L.p.x = focus.x + 30; L.p.y = 2 + Math.random() * 8; L.p.z = focus.z - 20 + Math.random() * 40; }
      dummy.position.copy(L.p); dummy.rotation.copy(L.r); dummy.scale.setScalar(L.s * 1.6); dummy.updateMatrix();
      leaves.setMatrixAt(i, dummy.matrix);
    }
    leaves.instanceMatrix.needsUpdate = true;
  };

  // ======================================================================== walking and script spots
  const walk: Rect[] = [
    { x0: -26, z0: 6.4, x1: 26, z1: 44 },     // forecourt
    { x0: -5.6, z0: 1.4, x1: 5.6, z1: 6.8 },  // steps and landing
  ];
  // the body rides a ramp up the steps, lifted a touch mid-flight so the legs bend into each tread rather than squat
  const groundY = (x: number, z: number) => {
    if (!(Math.abs(x) < 6 && z < 6.6)) return 0;
    const ramp = Math.min(1.2, Math.max(0, (6.6 - z) / 3.6 * 1.2));
    const mid = Math.min(1, Math.max(0, (6.6 - z) / 0.6)) * Math.min(1, Math.max(0, (z - 3) / 0.6));
    return ramp + 0.09 * mid;
  };

  const carPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(1.6, 0, 300), new THREE.Vector3(1.6, 0, 200), new THREE.Vector3(1.6, 0, 120), new THREE.Vector3(1.8, 0, 60),
    new THREE.Vector3(5, 0, 44), new THREE.Vector3(11.5, 0, 34), new THREE.Vector3(11.5, 0, 25), new THREE.Vector3(7, 0, 18.2),
    new THREE.Vector3(1.0, 0, 16.6), new THREE.Vector3(-1.5, 0, 16.5),
  ], false, 'centripetal');
  const carExit = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.5, 0, 16.5), new THREE.Vector3(-6, 0, 16.7), new THREE.Vector3(-11.5, 0, 22), new THREE.Vector3(-11.5, 0, 34),
    new THREE.Vector3(-5, 0, 44), new THREE.Vector3(-1.6, 0, 60), new THREE.Vector3(-1.6, 0, 140), new THREE.Vector3(-1.6, 0, 300),
  ], false, 'centripetal');

  const spots: Record<string, THREE.Vector3> = {
    carStop: new THREE.Vector3(-1.5, 0, 16.5),
    door: new THREE.Vector3(0, 1.2, 2.2),
    stepsFoot: new THREE.Vector3(0, 0, 8),
    briggsWait: new THREE.Vector3(0.9, 1.2, 3.2),
    towerTop: new THREE.Vector3(0, 60, -4.5),
  };

  // the treads: six 0.2 m steps, 0.6 m deep, from z = 6.6 up to the landing at z = 3
  const stepY = (x: number, z: number) => (Math.abs(x) < 6 && z < 6.6) ? Math.min(1.2, 0.2 * Math.ceil((6.6 - z) / 0.6 - 1e-6)) : 0;
  return { scene, sun, update, walk, groundY, stepY, spots, carPath, carExit, leaves };
}
