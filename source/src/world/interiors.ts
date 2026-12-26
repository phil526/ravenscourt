// The three rooms of the slice, each its own scene: the Great Hall (seen in the whirlwind tour), the Headmaster's
// study, and the long Upper Corridor where the "friendly" welcome happens. Oak panelling, flagstones, portraits,
// stained glass and warm light, all from the painted textures plus a few drawn ones.
//
// Interiors are lit by a warm hemisphere, a soft "sun" through the windows that only furniture and people cast
// shadows from (walls let it through, so the room stays bright), the glowing windows themselves, and a couple of
// point lights for candles and fires.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Builder, type Rect } from '../render/build';
import { TEX, DRAWN, archShape, weather } from '../render/textures';

export interface Room {
  scene: THREE.Scene;
  setNight?(on: boolean): void;
  walk: Rect[];
  spots: Record<string, THREE.Vector3>;
  update(dt: number, t: number): void;
  groundY(x: number, z: number): number;
}

function std(p: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial { return new THREE.MeshStandardMaterial(p); }

function mats(): Record<string, THREE.Material> {
  return {
    floor: std({ map: TEX.floor(), color: '#efe6d6', roughness: 0.75 }),
    panel: std({ map: TEX.wood(), color: '#d8b48c', roughness: 0.55 }),
    darkwood: std({ map: TEX.wood(), color: '#8a6040', roughness: 0.6 }),
    stone: weather(std({ map: TEX.stone2(), normalMap: TEX.stone2N(), normalScale: new THREE.Vector2(0.7, 0.7), color: '#f6efe2', roughness: 0.93 }), 0.3),
    plaster: std({ color: '#eadbbf', roughness: 0.95 }),
    trim: std({ map: TEX.stone2(), normalMap: TEX.stone2N(), color: '#e2d6bf', roughness: 0.9 }),
    gold: std({ color: '#d4a94e', roughness: 0.3, metalness: 0.9 }),
    iron: std({ color: '#222326', roughness: 0.5, metalness: 0.6 }),
    leather: std({ color: '#6a2a22', roughness: 0.5 }),
    green: std({ color: '#2f4a3a', roughness: 0.7 }),
    cloth: std({ color: '#efe8d8', roughness: 0.9 }),
    navy: std({ color: '#1f2d52', roughness: 0.8 }),
    burgundy: std({ color: '#7a1f2b', roughness: 0.8 }),
    books: std({ map: DRAWN.books(), roughness: 0.8 }),
    brass: std({ color: '#b8924a', roughness: 0.35, metalness: 0.8 }),
    candle: std({ color: '#fff2d0', emissive: '#ffc070', emissiveIntensity: 2.2 }),
    soot: std({ color: '#151210', roughness: 1 }),
  };
}

function glassMat(bright = 1.0): THREE.MeshStandardMaterial {
  const t = TEX.window();
  return std({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: 0.95 * bright, roughness: 0.4 });
}

/** A window set into a wall: arch surround, stained glass, mullion. Faces +Z in local space, then turned by ry. */
function wallWindow(B: Builder, scene: THREE.Scene, gmat: THREE.Material, x: number, y: number, z: number, w: number, h: number, ry: number): void {
  const rot = new THREE.Matrix4().makeRotationY(ry);
  const outer = archShape(w + 0.5, h * 0.7, h + 0.35); outer.holes.push(archShape(w, h * 0.7, h));
  const ring = new THREE.ExtrudeGeometry(outer, { depth: 0.3, bevelEnabled: false, curveSegments: 10 });
  ring.applyMatrix4(rot); ring.translate(x, y, z); B.add('trim', ring);
  const g = new THREE.ShapeGeometry(archShape(w, h * 0.7, h), 10);
  g.computeBoundingBox(); const bb = g.boundingBox!; const uv = g.attributes.uv as THREE.BufferAttribute; const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (p.getX(i) - bb.min.x) / (bb.max.x - bb.min.x), (p.getY(i) - bb.min.y) / (bb.max.y - bb.min.y));
  const m = new THREE.Mesh(g, gmat); m.position.set(x, y, z); m.rotation.y = ry; m.translateZ(0.02); scene.add(m);
  const sill = new THREE.BoxGeometry(w + 0.6, 0.15, 0.4); sill.translate(0, -0.07, 0.15); sill.applyMatrix4(rot); sill.translate(x, y, z); B.add('trim', sill);
}

function portrait(scene: THREE.Scene, M: Record<string, THREE.Material>, i: number, x: number, y: number, z: number, ry: number, s = 1): void {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.25 * s, 1.55 * s, 0.1), M.gold); frame.castShadow = false; g.add(frame);
  const pic = new THREE.Mesh(new THREE.PlaneGeometry(1.05 * s, 1.35 * s), std({ map: TEX.portrait(i), roughness: 0.55 })); pic.position.z = 0.056; g.add(pic);
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5 * s, 8).rotateZ(Math.PI / 2), M.brass); lamp.position.set(0, 0.9 * s, 0.15); g.add(lamp);
  scene.add(g);
}

function softSun(scene: THREE.Scene, dir: THREE.Vector3, target: THREE.Vector3, size: number, intensity = 1.4, colour = '#ffe2b8'): THREE.DirectionalLight {
  const s = new THREE.DirectionalLight(colour, intensity);
  s.position.copy(target).addScaledVector(dir.normalize(), 30); s.target.position.copy(target);
  s.castShadow = true; s.shadow.mapSize.set(2048, 2048);
  const c = s.shadow.camera; c.left = -size; c.right = size; c.top = size; c.bottom = -size; c.near = 1; c.far = 80;
  s.shadow.bias = -0.0005; s.shadow.normalBias = 0.03; s.shadow.radius = 4;
  scene.add(s, s.target);
  return s;
}

/** Light shafts: soft additive planes slanting in from the windows. */
function shaft(scene: THREE.Scene, x: number, y: number, z: number, w: number, h: number, ry: number, tilt: number, strength = 0.18): THREE.Mesh {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256;
  const g = c.getContext('2d')!; const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, 'rgba(255,230,180,1)'); grd.addColorStop(1, 'rgba(255,230,180,0)'); g.fillStyle = grd; g.fillRect(0, 0, 64, 256);
  const side = g.createLinearGradient(0, 0, 64, 0); side.addColorStop(0, 'rgba(0,0,0,1)'); side.addColorStop(0.25, 'rgba(0,0,0,0)'); side.addColorStop(0.75, 'rgba(0,0,0,0)'); side.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = side; g.fillRect(0, 0, 64, 256);
  const t = new THREE.CanvasTexture(c);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: strength, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  m.geometry.translate(0, -h / 2, 0);
  m.position.set(x, y, z); m.rotation.set(0, ry, 0); m.rotateX(tilt);
  scene.add(m);
  return m;
}

function chandelier(scene: THREE.Scene, M: Record<string, THREE.Material>, x: number, y: number, z: number, r: number): THREE.Group {
  const g = new THREE.Group(); g.position.set(x, y, z);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.05, 6, 32).rotateX(Math.PI / 2), M.iron); g.add(ring);
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 6, 4), M.iron); chain.position.y = 3; g.add(chain);
  for (let i = 0; i < 4; i++) { const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, r * 2.05, 4).rotateZ(Math.PI / 2 - 0.25), M.iron); sp.rotation.y = i / 4 * Math.PI; sp.position.y = r * 0.25; g.add(sp); }
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.18, 6), M.cloth); c.position.set(Math.cos(a) * r, 0.12, Math.sin(a) * r); g.add(c);
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 5).scale(1, 1.8, 1), M.candle); f.position.set(Math.cos(a) * r, 0.26, Math.sin(a) * r); g.add(f);
  }
  scene.add(g);
  return g;
}

function banner(scene: THREE.Scene, colour: string, x: number, y: number, z: number, ry: number): void {
  const c = document.createElement('canvas'); c.width = 128; c.height = 320;
  const g = c.getContext('2d')!;
  g.fillStyle = colour; g.fillRect(0, 0, 128, 320);
  g.fillStyle = '#d4af5a'; g.fillRect(0, 0, 128, 14);
  g.beginPath(); g.moveTo(34, 90); g.lineTo(94, 90); g.lineTo(94, 150); g.quadraticCurveTo(94, 182, 64, 192); g.quadraticCurveTo(34, 182, 34, 150); g.closePath(); g.fill();
  g.fillStyle = colour; g.beginPath(); g.arc(64, 118, 9, 0, 7); g.fill(); g.fillRect(60, 122, 8, 40);
  g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.moveTo(0, 320); g.lineTo(64, 270); g.lineTo(128, 320); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 3.2, 1, 8), std({ map: t, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 }));
  m.position.set(x, y, z); m.rotation.y = ry; scene.add(m);
}

// ============================================================================================== the Great Hall
export function buildHall(): Room {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#1a140f');
  scene.fog = new THREE.Fog('#3a2a1c', 45, 120);
  const M = mats();
  const B = new Builder(M, { floor: 2.6, panel: 1.6, stone: 3, trim: 1.6, darkwood: 1.6, plaster: 4 });
  const W = 14, L = 42, H = 15;
  B.box('floor', 0, -0.1, L / 2, W, 0.2, L);
  // walls: stone above, panelling below
  for (const s of [-1, 1]) {
    B.box('stone', s * (W / 2 + 0.4), H / 2, L / 2, 0.8, H, L);
    B.box('panel', s * (W / 2 - 0.05), 1.6, L / 2, 0.12, 3.2, L);
    B.box('darkwood', s * (W / 2 - 0.12), 3.25, L / 2, 0.22, 0.14, L);
  }
  B.box('stone', 0, H / 2, L + 0.4, W + 1.6, H, 0.8);
  B.box('stone', 0, H / 2, -0.4, W + 1.6, H, 0.8);
  B.box('panel', 0, 1.6, L - 0.06, W, 3.2, 0.12);
  // hammerbeam roof: a slate-dark boarded ceiling with heavy oak trusses
  const roof = new THREE.Shape(); roof.moveTo(-W / 2 - 0.5, 0); roof.lineTo(W / 2 + 0.5, 0); roof.lineTo(0, 7); roof.closePath();
  { const g = new THREE.ExtrudeGeometry(roof, { depth: L + 1, bevelEnabled: false }); g.translate(0, H, -0.5); const m = new THREE.Mesh(g, std({ map: TEX.wood(), color: '#8a6040', roughness: 0.7, side: THREE.DoubleSide })); m.receiveShadow = true; scene.add(m); }
  for (let z = 3; z < L; z += 4.5) {
    for (const s of [-1, 1]) {
      B.box('darkwood', s * (W / 2 - 0.5), H - 1.6, z, 1.0, 0.4, 0.4);                 // hammer beam
      B.put('darkwood', new THREE.BoxGeometry(0.35, 4.6, 0.35), s * (W / 2 - 0.25), H - 3.6, z); // wall post
      B.put('darkwood', new THREE.BoxGeometry(0.3, 2.4, 0.35), s * (W / 2 - 1.0), H - 0.4, z);  // hammer post
      B.put('darkwood', new THREE.BoxGeometry(0.32, 8.2, 0.32), s * (W / 4 - 0.1), H + 2.4, z, 0, 0, s * (Math.PI / 2 - Math.atan2(7, W / 2)) * 1.0);
      B.put('gold', new THREE.SphereGeometry(0.16, 8, 6), s * (W / 2 - 1.0), H - 1.75, z); // carved angel bosses (gilt)
    }
    B.box('darkwood', 0, H + 2.2, z, W - 2.6, 0.35, 0.35); // collar
  }
  // tall windows along both sides, above the panelling
  const gm = glassMat(1.1);
  for (let z = 5.25; z < L - 2; z += 9) for (const s of [-1, 1]) wallWindow(B, scene, gm, s * (W / 2 - 0.02), 5, z, 2.4, 7.5, -s * Math.PI / 2);
  // the great window at the far end over the high table
  const big = glassMat(1.25);
  wallWindow(B, scene, big, 0, 5.2, L - 0.02, 5.5, 9, Math.PI);
  // portraits along the panelling
  let pi = 0;
  for (let z = 9.75; z < L - 4; z += 9) for (const s of [-1, 1]) portrait(scene, M, pi++, s * (W / 2 - 0.12), 4.3, z, -s * Math.PI / 2, 1.1);
  // dais and high table
  B.box('darkwood', 0, 0.2, L - 3.5, W, 0.4, 7);
  B.box('darkwood', 0, 1.18, L - 3.2, 9, 0.12, 1.2);
  B.box('cloth', 0, 1.11, L - 3.2, 9.1, 0.04, 1.3);
  // the cloth hangs to the dais at the front and the ends; trestle legs behind it
  B.box('cloth', 0, 0.76, L - 3.2 - 0.66, 9.1, 0.7, 0.03);
  for (const s of [-1, 1]) B.box('cloth', s * 4.56, 0.76, L - 3.2, 0.03, 0.7, 1.3);
  for (const x of [-4.1, -1.4, 1.4, 4.1]) for (const dz of [-0.45, 0.45]) B.box('darkwood', x, 0.77, L - 3.2 + dz, 0.12, 0.74, 0.12);
  for (let x = -3.6; x <= 3.6; x += 1.2) { B.box('leather', x, 0.9, L - 1.9, 0.6, 0.12, 0.6); B.box('leather', x, 1.5, L - 1.6, 0.6, 1.2, 0.12); }
  // four long house tables with benches
  for (const x of [-4.4, -1.5, 1.5, 4.4]) {
    B.box('darkwood', x, 0.78, 19, 1.1, 0.1, 26);
    for (let z = 7; z <= 31; z += 4) B.box('darkwood', x, 0.38, z, 0.12, 0.76, 0.12);
    for (const s of [-1, 1]) {
      B.box('darkwood', x + s * 0.85, 0.46, 19, 0.38, 0.08, 26);
      for (let z = 7; z <= 31; z += 4) B.box('darkwood', x + s * 0.85, 0.21, z, 0.3, 0.42, 0.1);   // bench trestles
      B.box('darkwood', x + s * 0.85, 0.1, 19, 0.06, 0.06, 24);                                      // stretcher
    }
    for (let z = 7; z <= 31; z += 2.2) { B.put('brass', new THREE.CylinderGeometry(0.05, 0.04, 0.3, 8), x, 0.98, z); B.put('candle', new THREE.SphereGeometry(0.03, 6, 5), x, 1.16, z); }
  }
  // banners of the four houses
  const houses = ['#1f2d52', '#7a1f2b', '#2f5a3a', '#c9a24a'];
  for (let i = 0; i < 8; i++) banner(scene, houses[i % 4], (i % 2 ? 1 : -1) * (W / 2 - 0.25), 9.6, 7.5 + Math.floor(i / 2) * 9, (i % 2 ? -1 : 1) * Math.PI / 2);
  for (let i = 0; i < 3; i++) chandelier(scene, M, 0, 8.2, 9 + i * 12, 1.4);
  // entrance end: a stone screen with a pointed doorway, a gallery over it and twin stairs (storyboard panel 5)
  stairHall(B, scene, M, W);
  B.build(scene);
  // walls let the window light through so the room stays bright; furniture and people still cast
  scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && (m.name === 'stone' || m.name === 'panel')) m.castShadow = false; });

  scene.add(new THREE.HemisphereLight('#ffe9cc', '#5a3a22', 1.25));
  softSun(scene, new THREE.Vector3(0.6, 0.8, 0.25), new THREE.Vector3(0, 0, 20), 24, 1.6);
  const candles: THREE.PointLight[] = [];
  for (let i = 0; i < 3; i++) { const p = new THREE.PointLight('#ffb870', 18, 16, 1.6); p.position.set(0, 7.6, 9 + i * 12); scene.add(p); candles.push(p); }
  for (let z = 5.25; z < L - 2; z += 9) shaft(scene, -W / 2 + 0.2, 11, z, 2.6, 14, Math.PI / 2, -0.75, 0.12);
  // warm light pooling at the entrance under the gallery, and sconces on the newel posts
  { const p = new THREE.PointLight('#ffc27a', 22, 16, 1.5); p.position.set(0, 3.0, 5.5); scene.add(p); candles.push(p); }

  return {
    scene, walk: [{ x0: -6.4, z0: 0.8, x1: 6.4, z1: 37.5 }],
    spots: { enter: new THREE.Vector3(0, 0, 2), mid: new THREE.Vector3(0, 0, 20), far: new THREE.Vector3(0, 0, 33) },
    update: (_dt, t) => { candles.forEach((c, i) => { c.intensity = 18 + Math.sin(t * 13 + i * 3) * 1.2 + Math.sin(t * 7.3 + i) * 0.8; }); },
    groundY: () => 0,
  };
}


/** The entrance end of the Great Hall: an arcaded stone screen, a gallery over it, and two stone flights rising
 *  from the side walls to a landing that bridges the doorway. Everyone walks in under the landing. */
function stairHall(B: Builder, scene: THREE.Scene, M: Record<string, THREE.Material>, W: number): void {
  const GY = 3.6, ZW = 0.4;                                   // gallery height, screen wall line
  // the screen: one stone slab with a tall pointed doorway and two blind arches either side
  const half = W / 2 + 0.4;
  const sh = new THREE.Shape(); sh.moveTo(-half, 0); sh.lineTo(half, 0); sh.lineTo(half, GY); sh.lineTo(-half, GY); sh.closePath();
  const hole = (cx: number, w: number, h0: number, h: number, y0 = 0): void => {
    const a = archShape(w, h0, h); const pts = a.getPoints(16).map(v => new THREE.Vector2(v.x + cx, v.y + y0));
    sh.holes.push(new THREE.Path(pts.reverse()));
  };
  hole(0, 2.7, 2.1, 3.3);
  for (const s of [-1, 1]) { hole(s * 3.0, 1.5, 1.6, 2.6, 0.35); hole(s * 5.4, 1.5, 1.6, 2.6, 0.35); }
  const slab = new THREE.ExtrudeGeometry(sh, { depth: 0.5, bevelEnabled: false, curveSegments: 12 });
  B.put('stone', slab, 0, 0, ZW - 0.25);
  // arch mouldings round the doorway and blind arches
  const ring = (cx: number, w: number, h0: number, h: number, y0 = 0): void => {
    const o = archShape(w + 0.34, h0, h + 0.22), i = archShape(w, h0, h);
    const r = new THREE.Shape(o.getPoints(16)); r.holes.push(new THREE.Path(i.getPoints(16).reverse()));
    B.put('trim', new THREE.ExtrudeGeometry(r, { depth: 0.12, bevelEnabled: false, curveSegments: 12 }), cx, y0, ZW + 0.25);
  };
  ring(0, 2.7, 2.1, 3.3);
  for (const s of [-1, 1]) { ring(s * 3.0, 1.5, 1.6, 2.6, 0.35); ring(s * 5.4, 1.5, 1.6, 2.6, 0.35); }
  // gallery floor, its moulded edge and a stone balustrade
  const Z0 = ZW + 0.25, Z1 = 2.0;
  B.box('stone', 0, GY + 0.12, (Z0 + Z1) / 2, W, 0.28, Z1 - Z0);
  B.box('trim', 0, GY - 0.05, Z1 + 0.04, W, 0.16, 0.18);
  const balustrade = (x0: number, y0: number, x1: number, y1: number, z: number): void => {
    const len = Math.hypot(x1 - x0, y1 - y0), ang = Math.atan2(y1 - y0, x1 - x0);
    B.put('trim', new THREE.BoxGeometry(len, 0.12, 0.22), (x0 + x1) / 2, (y0 + y1) / 2 + 0.95, z, 0, 0, ang);   // hand rail
    B.put('trim', new THREE.BoxGeometry(len, 0.1, 0.2), (x0 + x1) / 2, (y0 + y1) / 2 + 0.1, z, 0, 0, ang);     // base rail
    const n = Math.max(2, Math.round(Math.abs(x1 - x0) / 0.3));
    for (let k = 1; k < n; k++) {
      const f = k / n, x = x0 + (x1 - x0) * f, y = y0 + (y1 - y0) * f;
      B.put('trim', new THREE.CylinderGeometry(0.045, 0.06, 0.8, 8), x, y + 0.55, z);
      B.put('trim', new THREE.SphereGeometry(0.075, 8, 6), x, y + 0.42, z);
    }
  };
  const newel = (x: number, y: number, z: number, lamp: boolean): void => {
    B.box('trim', x, y + 0.6, z, 0.34, 1.2, 0.34);
    B.box('trim', x, y + 1.24, z, 0.42, 0.1, 0.42);
    if (lamp) { B.put('brass', new THREE.CylinderGeometry(0.03, 0.05, 0.4, 8), x, y + 1.48, z); B.put('candle', new THREE.SphereGeometry(0.1, 10, 8), x, y + 1.76, z); }
  };
  // two flights rising inwards from the side walls to a landing over the doorway
  const STEPS = 20, RISE = GY / STEPS, RUN = 0.27, FZ0 = Z1, FZ1 = Z1 + 1.55, LAND = 1.35;
  for (const s of [-1, 1]) {
    const xTop = s * LAND;
    for (let k = 0; k < STEPS; k++) {
      const xa = xTop + s * (STEPS - k) * RUN, xb = xa - s * RUN;   // step k spans [xb, xa] (outer to inner)
      const top = (k + 1) * RISE;
      B.box('stone', (xa + xb) / 2, top / 2, (FZ0 + FZ1) / 2, RUN, top, FZ1 - FZ0);
      B.box('trim', (xa + xb) / 2 + s * 0.02, top - 0.03, FZ1 - 0.02, RUN + 0.04, 0.06, 0.06);   // nosing
    }
    const xBot = xTop + s * STEPS * RUN;
    balustrade(xBot - s * 0.1, 0.0, xTop, GY, FZ1 + 0.06);
    newel(xBot - s * 0.1, 0, FZ1 + 0.06, true);
    newel(xTop, GY, FZ1 + 0.06, false);
    balustrade(xTop, GY, s * (W / 2 - 0.2), GY, Z1 + 0.1);       // gallery front, above the flight
  }
  // the landing bridges the doorway on a pointed arch
  B.box('stone', 0, GY + 0.12, (FZ0 + FZ1) / 2, LAND * 2, 0.28, FZ1 - FZ0);
  { const sp = new THREE.Shape(); sp.moveTo(-LAND, 0); sp.lineTo(LAND, 0); sp.lineTo(LAND, GY); sp.lineTo(-LAND, GY); sp.closePath();
    const a = archShape(LAND * 2 - 0.3, 2.3, 3.35); sp.holes.push(new THREE.Path(a.getPoints(16).reverse()));
    B.put('stone', new THREE.ExtrudeGeometry(sp, { depth: 0.3, bevelEnabled: false, curveSegments: 12 }), 0, 0, FZ1 - 0.3);
    ring(0, LAND * 2 - 0.3, 2.3, 3.35); }
  balustrade(-LAND, GY, LAND, GY, FZ1 + 0.06);
  // a portrait over the doorway on the gallery wall, and a banner either side up there
  portrait(scene, M, 3, 0, GY + 2.3, ZW + 0.3, 0, 1.0);
  void scene;
}

// ============================================================================================== the Headmaster's study
export function buildOffice(): Room {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#120d09');
  const M = mats();
  const B = new Builder(M, { floor: 2.0, panel: 1.3, stone: 3, trim: 1.4, darkwood: 1.3, plaster: 3 });
  const W = 9.5, D = 8.5, H = 4.8; // x -W/2..W/2, z -D/2..D/2, door at +z
  // floor: dark oak boards
  B.box('darkwood', 0, -0.1, 0, W, 0.2, D);
  // walls: full-height oak panelling under a plaster frieze
  const walls: [number, number, number, number, number][] = [[0, -D / 2 - 0.2, W + 0.8, 0.4, 0], [0, D / 2 + 0.2, W + 0.8, 0.4, 0], [-W / 2 - 0.2, 0, 0.4, D, 0], [W / 2 + 0.2, 0, 0.4, D, 0]];
  for (const [x, z, sx, sz] of walls) { B.box('panel', x, H * 0.38, z, sx, H * 0.76, sz); B.box('plaster', x, H * 0.88, z, sx, H * 0.24, sz); B.box('darkwood', x, H * 0.76, z, sx + 0.06, 0.12, sz + 0.06); }
  // raised panel mouldings
  for (const [z, ry] of [[-D / 2 + 0.01, 0], [D / 2 - 0.01, Math.PI]] as [number, number][]) for (let x = -W / 2 + 0.7; x < W / 2 - 0.5; x += 1.2) { if (Math.abs(x) < 1.9 && ry === 0) continue; const g = new THREE.BoxGeometry(0.9, 1.2, 0.04); g.translate(x, 0.9, z); g.rotateY(0); B.add('darkwood', g); void ry; }
  // ceiling with beams
  B.box('plaster', 0, H + 0.1, 0, W + 0.8, 0.2, D + 0.8);
  for (let x = -W / 2 + 1; x < W / 2; x += 1.6) B.box('darkwood', x, H - 0.12, 0, 0.25, 0.25, D);
  // the tall stained window behind the desk
  wallWindow(B, scene, glassMat(1.25), 0, 0.9, -D / 2 + 0.03, 2.6, 3.5, 0);
  // bookcases on the right wall, floor to frieze
  for (let z = -3.2; z <= 1.8; z += 1.25) {
    B.box('darkwood', W / 2 - 0.25, 1.75, z, 0.5, 3.5, 1.2);
    for (let k = 0; k < 5; k++) { const g = new THREE.PlaneGeometry(1.05, 0.55); g.rotateY(-Math.PI / 2); g.translate(W / 2 - 0.51, 0.45 + k * 0.68, z); B.add('books', g, false); B.box('darkwood', W / 2 - 0.3, 0.16 + k * 0.68, z, 0.44, 0.05, 1.16); }
  }
  // fireplace on the left wall with a fire
  B.box('trim', -W / 2 + 0.35, 0.65, -0.4, 0.5, 1.3, 2.4);
  B.box('trim', -W / 2 + 0.4, 1.4, -0.4, 0.7, 0.16, 2.7);
  B.box('soot', -W / 2 + 0.36, 0.5, -0.4, 0.52, 0.9, 1.4);
  const flames: THREE.Mesh[] = [];
  const fireMat = new THREE.MeshBasicMaterial({ color: '#ffb040', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  for (let i = 0; i < 6; i++) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.45, 8), fireMat); f.position.set(-W / 2 + 0.5, 0.3, -0.85 + i * 0.18); scene.add(f); flames.push(f); }
  for (let i = 0; i < 3; i++) B.put('darkwood', new THREE.CylinderGeometry(0.07, 0.07, 0.7, 6).rotateX(Math.PI / 2), -W / 2 + 0.5, 0.12 + (i === 2 ? 0.1 : 0), -0.4 + (i - 1) * 0.12, 0, i * 0.4);
  // the Headmaster's own portrait over the fireplace, slightly too large
  portrait(scene, M, 0, -W / 2 + 0.06, 2.6, -0.4, Math.PI / 2, 1.25);
  portrait(scene, M, 2, -W / 2 + 0.06, 2.3, 2.6, Math.PI / 2, 0.9);
  portrait(scene, M, 3, -W / 2 + 0.06, 2.3, -3.1, Math.PI / 2, 0.9);
  // motto board over the window
  const motto = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.5), std({ map: DRAWN.sign(['SEMPER SUPRA'], '#2a1a10', '#d4af5a', 1024, 150), roughness: 0.6 }));
  motto.position.set(0, 4.15, -D / 2 + 0.03); scene.add(motto);
  // the desk: a huge partners' desk with a green leather top
  B.box('darkwood', 0, 0.72, -1.7, 2.8, 0.12, 1.35);
  B.box('green', 0, 0.785, -1.7, 2.5, 0.02, 1.1);
  for (const s of [-1, 1]) B.box('darkwood', s * 1.0, 0.36, -1.7, 0.7, 0.72, 1.25);
  B.box('darkwood', 0, 0.45, -1.15, 1.25, 0.5, 0.06);
  // things on the desk: blotter, inkwell, quill, brass lamp, a framed photograph, a bell, a stack of reports, a little brass bust
  B.box('leather', 0, 0.8, -1.55, 0.8, 0.012, 0.5);
  B.put('brass', new THREE.CylinderGeometry(0.06, 0.07, 0.07, 10), 0.6, 0.83, -1.4);
  B.put('cloth', new THREE.ConeGeometry(0.012, 0.32, 5), 0.63, 0.98, -1.4, 0.3, 0, 0.3);
  B.put('brass', new THREE.CylinderGeometry(0.02, 0.02, 0.45, 6), -0.95, 1.02, -2.0);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.22, 0.2, 14, 1, true), std({ color: '#2f5a3a', roughness: 0.4, side: THREE.DoubleSide, emissive: '#1a3a22', emissiveIntensity: 0.5 })); shade.position.set(-0.95, 1.27, -2.0); scene.add(shade);
  B.box('gold', 0.95, 0.9, -2.15, 0.24, 0.2, 0.03);
  B.box('cloth', 0.55, 0.85, -1.95, 0.28, 0.12, 0.36);
  B.put('brass', new THREE.SphereGeometry(0.05, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), -0.45, 0.8, -1.3);
  B.put('brass', new THREE.SphereGeometry(0.07, 10, 8), -1.12, 0.92, -1.35);
  B.box('brass', -1.12, 0.82, -1.35, 0.1, 0.06, 0.1);
  // his high-backed chair
  B.box('leather', 0, 0.55, -2.75, 0.75, 0.14, 0.7);
  B.box('leather', 0, 1.25, -3.08, 0.8, 1.4, 0.14);
  for (const s of [-1, 1]) B.box('leather', s * 0.4, 0.75, -2.75, 0.12, 0.4, 0.7);
  // two small hard chairs for visitors, one rather lower than the other
  for (const [x, h] of [[-0.7, 0.4], [0.7, 0.34]] as [number, number][]) { B.box('darkwood', x, h, -0.25, 0.5, 0.06, 0.5); B.box('darkwood', x, h + 0.4, 0.0, 0.5, 0.8, 0.05); for (const a of [-1, 1]) for (const b of [-1, 1]) B.box('darkwood', x + a * 0.22, h / 2, -0.25 + b * 0.22, 0.04, h, 0.04); }
  // rug
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 3.6), std({ map: DRAWN.rug(), roughness: 0.95 })); rug.rotation.x = -Math.PI / 2; rug.position.set(0, 0.01, 0.2); rug.receiveShadow = true; scene.add(rug);
  // a globe, a grandfather clock, a stuffed raven under a dome, a cabinet of trophies
  const globe = new THREE.Group(); globe.position.set(3.4, 0, 2.8);
  const gs = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 14), std({ color: '#c7a868', roughness: 0.5 })); gs.position.y = 1.0; globe.add(gs);
  const gr = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.015, 6, 30), M.brass); gr.position.y = 1.0; gr.rotation.z = 0.4; globe.add(gr);
  const gst = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.2, 0.7, 8), M.darkwood); gst.position.y = 0.35; globe.add(gst);
  scene.add(globe);
  B.box('darkwood', -3.9, 1.1, 3.4, 0.6, 2.2, 0.45);
  B.box('darkwood', -3.9, 2.35, 3.4, 0.7, 0.3, 0.5);
  const cf = new THREE.Mesh(new THREE.CircleGeometry(0.2, 24), std({ map: DRAWN.clock(), roughness: 0.5 })); cf.position.set(-3.9, 1.85, 3.17); cf.rotation.y = Math.PI; scene.add(cf);
  const pend = new THREE.Group(); pend.position.set(-3.9, 1.6, 3.16); scene.add(pend);
  const bob = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.02, 14).rotateX(Math.PI / 2), M.brass); bob.position.y = -0.7; pend.add(bob);
  const rod = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.7, 0.01), M.brass); rod.position.y = -0.35; pend.add(rod);
  B.box('darkwood', 2.9, 0.45, -3.6, 1.6, 0.9, 0.6);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), std({ color: '#ffffff', transparent: true, opacity: 0.18, roughness: 0.05, depthWrite: false })); dome.position.set(2.9, 0.92, -3.6); dome.scale.y = 1.6; scene.add(dome);
  const rv = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), std({ color: '#121214', roughness: 0.4 })); rv.scale.set(0.8, 1, 1.4); rv.position.set(2.9, 1.06, -3.6); scene.add(rv);
  for (let i = 0; i < 3; i++) { B.put('gold', new THREE.CylinderGeometry(0.05, 0.08, 0.12, 10), 2.4 + i * 0.5, 0.97, -3.6); B.put('gold', new THREE.SphereGeometry(0.09, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), 2.4 + i * 0.5, 1.03 + 0.1, -3.6); }
  // ---- richer room: coffered ceiling with gilded bosses, cornice, picture rail, raised panels on every wall,
  // velvet curtains at the great window, sconces, a brass chandelier, armchairs by the fire with a decanter
  for (let z = -D / 2 + 1.05; z < D / 2; z += 1.7) B.box('darkwood', 0, H - 0.12, z, W, 0.22, 0.2);
  for (let x = -W / 2 + 1; x < W / 2; x += 1.6) for (let z = -D / 2 + 1.05; z < D / 2; z += 1.7) B.put('gold', new THREE.SphereGeometry(0.07, 8, 6), x, H - 0.26, z);
  for (let x = -W / 2 + 1.8; x < W / 2; x += 1.6) for (let z = -D / 2 + 1.9; z < D / 2; z += 1.7) B.box('panel', x, H - 0.02, z, 1.1, 0.04, 1.2);
  for (const [x, z, sx, sz] of [[0, -D / 2 + 0.06, W, 0.12], [0, D / 2 - 0.06, W, 0.12], [-W / 2 + 0.06, 0, 0.12, D], [W / 2 - 0.06, 0, 0.12, D]] as [number, number, number, number][]) {
    B.box('darkwood', x, H - 0.3, z, sx, 0.3, sz);           // cornice
    B.box('gold', x, H * 0.76 + 0.09, z, sx, 0.025, sz);       // gilt line on the dado
    B.box('darkwood', x, 0.1, z, sx, 0.2, sz);                 // skirting
  }
  for (let z = -D / 2 + 0.8; z < D / 2 - 0.5; z += 1.2) { if (Math.abs(z + 0.4) < 1.6) continue; const g = new THREE.BoxGeometry(0.04, 1.2, 0.9); g.translate(-W / 2 + 0.01, 0.9, z); B.add('darkwood', g); const g2 = new THREE.BoxGeometry(0.04, 1.1, 0.9); g2.translate(-W / 2 + 0.01, 2.45, z); B.add('darkwood', g2); }
  for (let x = -W / 2 + 0.7; x < W / 2 - 0.5; x += 1.2) { if (Math.abs(x) < 1.9) continue; const g = new THREE.BoxGeometry(0.9, 1.1, 0.04); g.translate(x, 2.45, -D / 2 + 0.01); B.add('darkwood', g); }
  const velvet = std({ map: DRAWN.leaves('#5a1220'), color: '#a04050', roughness: 0.85 });
  for (const sx of [-1, 1]) {
    const cg = new THREE.CylinderGeometry(0.32, 0.42, 4.0, 10, 1, true, 0, Math.PI); const curtain = new THREE.Mesh(cg, velvet);
    curtain.position.set(sx * 1.75, 2.15, -D / 2 + 0.3); curtain.rotation.y = Math.PI; curtain.scale.set(1, 1, 0.5); curtain.castShadow = true; scene.add(curtain);
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.03, 6, 16), M.gold); tie.rotation.x = Math.PI / 2; tie.position.set(sx * 1.75, 1.3, -D / 2 + 0.25); tie.scale.set(1, 0.6, 1); scene.add(tie);
  }
  B.box('darkwood', 0, 4.25, -D / 2 + 0.25, 4.4, 0.35, 0.3);
  B.box('gold', 0, 4.1, -D / 2 + 0.41, 4.4, 0.04, 0.02);
  const sconces: THREE.PointLight[] = [];
  for (const [x, z, ry] of [[W / 2 - 0.08, 2.7, -Math.PI / 2], [-W / 2 + 0.08, 1.6, Math.PI / 2], [-W / 2 + 0.08, -2.4, Math.PI / 2]] as [number, number, number][]) {
    B.box('brass', x, 2.25, z, ry ? 0.06 : 0.2, 0.25, ry ? 0.2 : 0.06);
    for (const d of [-0.12, 0.12]) { B.put('cloth', new THREE.CylinderGeometry(0.02, 0.02, 0.14, 6), x - Math.sin(ry) * 0.14, 2.42, z + d); B.put('candle', new THREE.SphereGeometry(0.025, 6, 5), x - Math.sin(ry) * 0.14, 2.53, z + d, 0, 0, 0, [1, 1.8, 1]); }
    const pl = new THREE.PointLight('#ffc070', 0.9, 3.2, 1.6); pl.position.set(x - Math.sin(ry) * 0.25, 2.55, z); scene.add(pl); sconces.push(pl);
  }
  chandelier(scene, M, 0, H - 0.95, 0.6, 0.55);
  for (const [z, ry] of [[1.0, -Math.PI / 2 - 0.5], [-1.9, -Math.PI / 2 + 0.5]] as [number, number][]) {
    const ch = new THREE.Group(); ch.position.set(-W / 2 + 1.7, 0, z); ch.rotation.y = ry;
    const part = (g: THREE.BufferGeometry, x: number, y: number, zz: number) => { const mm = new THREE.Mesh(g, M.leather); mm.position.set(x, y, zz); mm.castShadow = true; ch.add(mm); };
    part(new RoundedBoxGeometry(0.85, 0.42, 0.8, 3, 0.1), 0, 0.21, 0);
    part(new RoundedBoxGeometry(0.85, 0.5, 0.2, 3, 0.09), 0, 0.62, -0.32);
    for (const sx of [-1, 1]) part(new RoundedBoxGeometry(0.16, 0.32, 0.8, 3, 0.07), sx * 0.38, 0.55, 0);
    part(new RoundedBoxGeometry(0.62, 0.1, 0.55, 2, 0.04), 0, 0.46, 0.05);
    scene.add(ch);
  }
  B.put('darkwood', new THREE.CylinderGeometry(0.28, 0.28, 0.04, 16), -W / 2 + 2.0, 0.6, -0.4);
  B.put('darkwood', new THREE.CylinderGeometry(0.04, 0.08, 0.58, 8), -W / 2 + 2.0, 0.3, -0.4);
  const crystal = std({ color: '#f2d9a8', transparent: true, opacity: 0.5, roughness: 0.05, metalness: 0.2 });
  const dec = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), crystal); dec.position.set(-W / 2 + 2.0, 0.7, -0.45); scene.add(dec);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.12, 8), crystal); neck.position.set(-W / 2 + 2.0, 0.81, -0.45); scene.add(neck);
  for (const dz of [-0.25, -0.33]) { const gl = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.025, 0.07, 8), crystal); gl.position.set(-W / 2 + 2.08, 0.66, dz + 0.0); scene.add(gl); }
  // the door (closed behind the pupil)
  B.box('darkwood', 0, 1.25, D / 2 - 0.05, 1.3, 2.5, 0.1);
  B.box('trim', 0, 2.6, D / 2 - 0.1, 1.6, 0.2, 0.2);
  B.build(scene);
  scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && (m.name === 'panel' || m.name === 'plaster')) m.castShadow = false; });

  scene.add(new THREE.HemisphereLight('#ffe6c4', '#4a2e1a', 0.9));
  softSun(scene, new THREE.Vector3(0.2, 0.7, -0.7), new THREE.Vector3(0, 0, -0.5), 6, 1.5, '#ffd7a0');
  const fire = new THREE.PointLight('#ff9a40', 6, 7, 1.5); fire.position.set(-W / 2 + 0.9, 0.6, -0.4); scene.add(fire);
  const lamp = new THREE.PointLight('#ffd38a', 2.2, 4, 1.6); lamp.position.set(-0.95, 1.25, -1.9); scene.add(lamp);
  shaft(scene, 0, 4.0, -D / 2 + 0.2, 2.6, 5, 0, 0.55, 0.15);

  return {
    scene, walk: [{ x0: -3.6, z0: -0.9, x1: 3.6, z1: 3.8 }],
    spots: { door: new THREE.Vector3(0, 0, 3.5), stand: new THREE.Vector3(0, 0, -0.55), head: new THREE.Vector3(0, 0, -2.6), window: new THREE.Vector3(0.9, 0, -3.5), fire: new THREE.Vector3(-3.2, 0, -0.4) },
    update: (_dt, t) => {
      flames.forEach((f, i) => { const k = 0.8 + Math.sin(t * 11 + i * 2.1) * 0.25 + Math.sin(t * 17 + i) * 0.1; f.scale.set(1, k, 1); f.position.y = 0.2 + k * 0.22; });
      fire.intensity = 6 + Math.sin(t * 13) * 0.8 + Math.sin(t * 7.7) * 0.6;
      pend.rotation.z = Math.sin(t * Math.PI) * 0.12;
    },
    groundY: () => 0,
  };
}

// ============================================================================================== the Upper Corridor
/** Pointed-arch profile of a vault: half-width w2, springing at y0, rising `rise` to the apex. Returns (x, y) from left to right. */
function vaultProfile(w2: number, y0: number, rise: number, n = 14): [number, number][] {
  const a = (rise * rise - w2 * w2) / (2 * w2);   // centre of the left arc sits at x = a (right of the middle when pointed)
  const R = a + w2, th1 = Math.atan2(rise, -a);
  const left: [number, number][] = [];
  for (let i = 0; i <= n; i++) { const th = Math.PI + (th1 - Math.PI) * (i / n); left.push([a + Math.cos(th) * R, y0 + Math.sin(th) * R]); }
  const right = left.slice(0, -1).reverse().map(([x, y]) => [-x, y] as [number, number]);
  return [...left, ...right];
}
/** The vault's stone shell, run along Z from z0 to z1 (or along X when `alongX`), facing inwards. */
function vaultShell(prof: [number, number][], z0: number, z1: number, cx: number, cz: number, alongX = false): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [];
  let arc = 0; const arcs = [0];
  for (let i = 1; i < prof.length; i++) { arc += Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]); arcs.push(arc); }
  const place = (x: number, y: number, z: number) => alongX ? [cx + z, y, cz + x] : [cx + x, y, z];
  for (let i = 0; i < prof.length - 1; i++) {
    const [x0, y0] = prof[i], [x1, y1] = prof[i + 1];
    let nx = -(y1 - y0), ny = (x1 - x0); const l = Math.hypot(nx, ny); nx /= l; ny /= l;   // inward normal
    if (ny > 0) { nx = -nx; ny = -ny; }
    const quad = [[x0, y0, z0, arcs[i]], [x1, y1, z0, arcs[i + 1]], [x1, y1, z1, arcs[i + 1]], [x0, y0, z0, arcs[i]], [x1, y1, z1, arcs[i + 1]], [x0, y0, z1, arcs[i]]];
    for (const [x, y, z, u] of quad) {
      pos.push(...place(x, y, z));
      nor.push(...(alongX ? [0, ny, nx] : [nx, ny, 0]));
      uv.push(u / 2.4, z / 2.4);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
function lantern(scene: THREE.Scene, M: Record<string, THREE.Material>, x: number, top: number, z: number, hang: number): void {
  const g = new THREE.Group(); g.position.set(x, top - hang, z);
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, hang, 4), M.iron); chain.position.y = hang / 2 + 0.3; g.add(chain);
  const core = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.26), M.lamp); g.add(core);
  for (const a of [-1, 1]) for (const b of [-1, 1]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.42, 0.035), M.iron); post.position.set(a * 0.15, 0, b * 0.15); g.add(post); }
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.22, 4), M.iron); cap.rotation.y = Math.PI / 4; cap.position.y = 0.3; g.add(cap);
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 0.34), M.iron); base.position.y = -0.2; g.add(base);
  scene.add(g);
}

export function buildCorridor(): Room {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#14100c');
  scene.fog = new THREE.Fog('#2a2016', 18, 46);
  const M = mats();
  M.wall = weather(std({ map: TEX.stone2(), normalMap: TEX.stone2N(), normalScale: new THREE.Vector2(0.7, 0.7), color: '#f6efe2', roughness: 0.92 }), 0.35);
  M.vault = std({ map: TEX.stone2(), color: '#efe6d4', roughness: 0.95, side: THREE.DoubleSide });
  M.rib = std({ map: TEX.stone(), color: '#d9c9a8', roughness: 0.85 });
  M.lamp = std({ color: '#ffe2a8', emissive: '#ffb04a', emissiveIntensity: 1.8 });
  const B = new Builder(M, { floor: 2.2, panel: 1.3, stone: 2.6, trim: 1.4, darkwood: 1.3, plaster: 3, wall: 2.8, rib: 1.2 });
  const W = 4.2, L = 34, SPRING = 3.4, RISE = 2.4, APEX = SPRING + RISE, BAY = 3.4;  // x -W/2..W/2, z 0..L; at the far end it turns right
  const prof = vaultProfile(W / 2, SPRING, RISE);
  B.box('floor', 0, -0.1, L / 2 + 2, W, 0.2, L + 4);
  B.box('floor', 6, -0.1, L + 0.1, 12, 0.2, W);
  // walls up to the springing line; the vault does the rest
  B.box('wall', -W / 2 - 0.3, SPRING / 2, L / 2 + 2, 0.6, SPRING, L + 4.4);
  B.box('wall', W / 2 + 0.3, SPRING / 2, (L - W / 2) / 2, 0.6, SPRING, L - W / 2);
  B.box('panel', W / 2 - 0.02, 0.55, (L - W / 2) / 2, 0.1, 1.1, L - W / 2);
  B.box('darkwood', W / 2 - 0.06, 1.12, (L - W / 2) / 2, 0.14, 0.08, L - W / 2);
  B.box('wall', -W / 2 + 0.05, 0.12, L / 2, 0.12, 0.24, L);                      // plinth
  // end walls rise into the arch
  B.box('wall', 0, APEX / 2, L + W / 2 + 0.3, W + 1, APEX + 0.2, 0.6);
  B.box('wall', 6.5, APEX / 2, L + W / 2 + 0.3, 13, APEX + 0.2, 0.6);
  B.box('wall', 7.2, SPRING / 2, L - W / 2 - 0.3, 10, SPRING, 0.6);
  B.box('wall', 12.3, APEX / 2, L, 0.6, APEX + 0.2, W + 1);
  B.box('wall', 0, APEX / 2, -0.3, W + 1, APEX + 0.2, 0.6);
  // the ribbed vault: stone shell, transverse ribs at every bay, diagonal ribs crossing each bay, a ridge rib
  B.add('vault', vaultShell(prof, -0.1, L + W / 2 + 0.1, 0, 0), false);
  B.add('vault', vaultShell(prof, W / 2 - 0.2, 12.1, 0, L, true), false);
  const profCurve = (z: number, alongX = false, cx = 0, cz = 0) => new THREE.CatmullRomCurve3(prof.map(([x, y]) => alongX ? new THREE.Vector3(cx + z, y - 0.04, cz + x) : new THREE.Vector3(cx + x * 0.985, y - 0.04, z)));
  const heightAt = (x: number) => { for (let i = 0; i < prof.length - 1; i++) { const [x0, y0] = prof[i], [x1, y1] = prof[i + 1]; if (x >= x0 && x <= x1) return y0 + (y1 - y0) * (x - x0) / (x1 - x0); } return SPRING; };
  const diag = (z0: number, dir: number, alongX = false, cx = 0, cz = 0) => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 16; i++) { const t = i / 16; const x = (-W / 2 + W * t) * 0.985 * dir; const y = heightAt(x) - 0.05; const z = z0 + BAY * t; pts.push(alongX ? new THREE.Vector3(cx + z, y, cz + x) : new THREE.Vector3(x, y, z)); }
    return new THREE.CatmullRomCurve3(pts);
  };
  for (let z = 0; z <= L + 0.1; z += BAY) {
    B.add('rib', new THREE.TubeGeometry(profCurve(z), 40, 0.1, 5, false));
    if (z + BAY <= L + W / 2) { B.add('rib', new THREE.TubeGeometry(diag(z, 1), 24, 0.065, 5, false)); B.add('rib', new THREE.TubeGeometry(diag(z, -1), 24, 0.065, 5, false)); }
    // wall shafts carrying the ribs, with a carved capital and a little corbel on the right where the panelling is
    for (const sx of [-1, 1]) {
      if (sx > 0 && z > L - W / 2) continue;
      B.put('rib', new THREE.CylinderGeometry(0.13, 0.15, SPRING, 10), sx * (W / 2 - 0.08), SPRING / 2, z);
      B.box('rib', sx * (W / 2 - 0.1), SPRING - 0.08, z, 0.42, 0.18, 0.42);
      B.box('rib', sx * (W / 2 - 0.1), 0.15, z, 0.4, 0.3, 0.4);
    }
  }
  for (let x = W / 2 + BAY * 0.3; x <= 12; x += BAY) {
    B.add('rib', new THREE.TubeGeometry(profCurve(x, true, 0, L), 40, 0.1, 5, false));
    if (x + BAY <= 12.2) { B.add('rib', new THREE.TubeGeometry(diag(x, 1, true, 0, L), 24, 0.065, 5, false)); B.add('rib', new THREE.TubeGeometry(diag(x, -1, true, 0, L), 24, 0.065, 5, false)); }
  }
  B.add('rib', new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(0, APEX - 0.06, 0), new THREE.Vector3(0, APEX - 0.06, L + W / 2)), 8, 0.07, 5, false));
  B.add('rib', new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(0, APEX - 0.06, L), new THREE.Vector3(12, APEX - 0.06, L)), 8, 0.07, 5, false));
  // iron lanterns hanging in every other bay
  for (let z = BAY * 1.5; z < L + 1; z += BAY * 2) lantern(scene, M, 0, APEX, z, 1.7);
  lantern(scene, M, 7.5, APEX, L, 1.7);
  // tall lancet windows on the left, one per bay, lit by the afternoon
  const gm = std({ map: TEX.lancet(), emissiveMap: TEX.lancet(), emissive: '#ffffff', emissiveIntensity: 1.05, roughness: 0.4 });
  for (let z = BAY / 2; z < L; z += BAY) { wallWindow(B, scene, gm, -W / 2 + 0.02, 0.95, z, 1.25, 2.3, Math.PI / 2); B.box('darkwood', -W / 2 + 0.3, 0.45, z, 0.45, 0.06, 1.5); /* window seat */ }
  // classroom doors on the right, in pointed arches, with signs
  const rooms = ['CLASSICS', 'LATIN', 'PREFECTS', 'HISTORY'];
  [5.1, 11.9, 22.1, 28.9].forEach((z, i) => {
    B.box('darkwood', W / 2 - 0.06, 1.15, z, 0.1, 2.3, 1.1);
    const ring = new THREE.ExtrudeGeometry((() => { const o = archShape(1.5, 2.2, 2.75); o.holes.push(archShape(1.12, 2.2, 2.5)); return o; })(), { depth: 0.14, bevelEnabled: false, curveSegments: 8 });
    ring.rotateY(-Math.PI / 2); ring.translate(W / 2 - 0.02, 0, z); B.add('rib', ring);
    B.box('brass', W / 2 - 0.14, 1.1, z - 0.4, 0.04, 0.05, 0.12);
    const s = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.22), std({ map: DRAWN.sign([rooms[i]], '#1f2d52', '#e7c879', 512, 120), roughness: 0.6 })); s.position.set(W / 2 - 0.13, 2.98, z); s.rotation.y = -Math.PI / 2; scene.add(s);
  });
  // coat pegs with blazers and scarves, a noticeboard, portraits, a trophy cabinet, radiators
  for (let i = 0; i < 6; i++) { const z = 7.3 + i * 0.45; B.put('brass', new THREE.CylinderGeometry(0.02, 0.02, 0.12, 6).rotateZ(Math.PI / 2), W / 2 - 0.1, 1.85, z); const coat = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.7, 0.4), i % 3 === 1 ? M.burgundy : M.navy); coat.position.set(W / 2 - 0.13, 1.5, z); coat.castShadow = true; scene.add(coat); }
  const nb = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.1), std({ map: DRAWN.noticeboard(), roughness: 0.8 })); nb.position.set(W / 2 - 0.08, 1.75, 14.5); nb.rotation.y = -Math.PI / 2; scene.add(nb);
  portrait(scene, M, 1, W / 2 - 0.1, 2.2, 18.7, -Math.PI / 2, 0.85);
  portrait(scene, M, 3, W / 2 - 0.1, 2.2, 25.5, -Math.PI / 2, 0.85);
  portrait(scene, M, 2, 0, 3.0, L + W / 2 - 0.02, Math.PI, 1.0);
  B.box('darkwood', W / 2 - 0.3, 0.9, 32.0, 0.5, 1.8, 1.4);
  for (let i = 0; i < 4; i++) B.put('gold', new THREE.CylinderGeometry(0.06, 0.09, 0.22, 10), W / 2 - 0.3, 1.2 + (i % 2) * 0.5, 31.6 + Math.floor(i / 2) * 0.7);
  for (let z = 4; z < L; z += 10) B.box('iron', -W / 2 + 0.12, 0.45, z + 2.5 - 0.8, 0.1, 0.6, 1.0);
  // the way out to Raven House, at the far end round the corner
  B.box('darkwood', 12.0, 1.25, L, 0.1, 2.5, 1.3);
  { const s2 = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.24), std({ map: DRAWN.sign(['RAVEN HOUSE'], '#1f2d52', '#e7c879', 512, 112), roughness: 0.6 })); s2.position.set(11.93, 2.75, L); s2.rotation.y = -Math.PI / 2; scene.add(s2); }
  B.box('brass', 11.9, 1.15, L - 0.45, 0.05, 0.05, 0.14);
  // the office door behind the start
  B.box('darkwood', 0, 1.25, 0.05, 1.3, 2.5, 0.1);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.2), std({ map: DRAWN.sign(['HEADMASTER'], '#d4af5a', '#2a1a10', 512, 128), roughness: 0.4, metalness: 0.4 })); plate.position.set(0, 1.9, 0.12); scene.add(plate);
  const H = APEX;
  B.build(scene);
  scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && ['stone', 'panel', 'wall', 'vault', 'rib'].includes(m.name)) m.castShadow = false; });

  scene.add(new THREE.HemisphereLight('#ffeedd', '#4a3420', 1.1));
  const sun = softSun(scene, new THREE.Vector3(-0.8, 0.6, 0.15), new THREE.Vector3(0, 0, 16), 20, 1.8, '#ffdcaa');
  for (let z = BAY / 2; z < L; z += BAY) shaft(scene, -W / 2 + 0.1, 2.6, z, 1.2, 3.6, Math.PI / 2, -0.8, 0.07);
  const lamps: THREE.PointLight[] = [];
  for (let z = BAY * 1.5; z < L + 1; z += BAY * 4) { const p = new THREE.PointLight('#ffc070', 6, 10, 1.6); p.position.set(0, H - 1.9, z); scene.add(p); lamps.push(p); }
  void sun;
  return {
    scene,
    walk: [{ x0: -1.5, z0: 0.8, x1: 1.5, z1: L + 1.4 }, { x0: -1.5, z0: L - 1.4, x1: 11.5, z1: L + 1.4 }],
    spots: { start: new THREE.Vector3(0, 0, 1.4), gang: new THREE.Vector3(0, 0, 18), wall: new THREE.Vector3(1.55, 0, 19), corner: new THREE.Vector3(4, 0, L) , far: new THREE.Vector3(10, 0, L) },
    update: () => {},
    groundY: () => 0,
  };
}

// ============================================================================================== Day One's rooms
/** An iron bedstead with a mattress, a blanket in house colours, a pillow, a trunk at its foot and a locker. */
function bed(B: Builder, x: number, z: number, side: number, blanket: string): void {
  const hx = x + side * 0.0; // head against the wall at x, foot towards the aisle
  const fx = x - side * 1.95;
  const cx = (hx + fx) / 2;
  // iron ends: two posts, top and bottom rails, upright bars
  for (const [ex, h] of [[hx - side * 0.04, 1.05], [fx, 0.75]] as [number, number][]) {
    for (const dz of [-0.46, 0.46]) B.put('iron', new THREE.CylinderGeometry(0.025, 0.025, h, 8), ex, h / 2, z + dz);
    for (const y of [h - 0.03, 0.28]) B.put('iron', new THREE.CylinderGeometry(0.014, 0.014, 0.92, 6).rotateX(Math.PI / 2), ex, y, z);
    for (let k = -3; k <= 3; k++) B.put('iron', new THREE.CylinderGeometry(0.008, 0.008, h - 0.31, 5), ex, (h + 0.25) / 2, z + k * 0.12);
    B.put('brass', new THREE.SphereGeometry(0.035, 8, 6), ex, h + 0.01, z - 0.46); B.put('brass', new THREE.SphereGeometry(0.035, 8, 6), ex, h + 0.01, z + 0.46);
  }
  for (const dz of [-0.45, 0.45]) B.box('iron', cx, 0.42, z + dz, 1.95, 0.04, 0.04);
  B.put('cloth', new RoundedBoxGeometry(1.9, 0.16, 0.88, 2, 0.05), cx, 0.5, z);
  B.put(blanket, new RoundedBoxGeometry(1.45, 0.07, 0.96, 2, 0.03), cx - side * 0.2, 0.6, z);
  B.put('cloth', new RoundedBoxGeometry(0.62, 0.11, 0.38, 2, 0.05), hx - side * 0.3, 0.65, z, 0, Math.PI / 2, 0);
  B.box('darkwood', fx - side * 0.42, 0.25, z, 0.5, 0.5, 0.8);       // trunk
  B.box('brass', fx - side * 0.42, 0.51, z, 0.52, 0.03, 0.06);
  B.box('darkwood', hx - side * 0.25, 0.4, z + 0.85, 0.42, 0.8, 0.42); // locker
}

/** Raven House dormitory: six iron beds, trunks, a sash window at the end, a desk to write home at. */
export function buildDorm(): Room {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#120e0a');
  const M = mats();
  M.boards = std({ map: TEX.wood(), color: '#9a7048', roughness: 0.7 });
  M.navyB = std({ color: '#25345e', roughness: 0.95 });
  M.burgB = std({ color: '#6e2230', roughness: 0.95 });
  M.paper = std({ color: '#f4ecd8', roughness: 0.9 });
  M.lampshade = std({ color: '#f6e2b0', emissive: '#ffc070', emissiveIntensity: 1.2, side: THREE.DoubleSide });
  M.plaster = std({ color: '#e6d3b0', roughness: 0.95 });
  M.rugM = std({ map: DRAWN.rug(), roughness: 0.95 });
  const B = new Builder(M, { boards: 1.4, panel: 1.3, plaster: 3, darkwood: 1.3, stone: 2.6 });
  const W = 7, L = 11, H = 3.6;
  B.box('boards', 0, -0.1, L / 2, W, 0.2, L);
  for (const s of [-1, 1]) {
    B.box('plaster', s * (W / 2 + 0.15), H / 2, L / 2, 0.3, H, L);
    B.box('panel', s * (W / 2 - 0.04), 0.6, L / 2, 0.08, 1.2, L);
    B.box('darkwood', s * (W / 2 - 0.07), 1.22, L / 2, 0.1, 0.06, L);
  }
  B.box('plaster', 0, H / 2, -0.15, W, H, 0.3);
  B.box('plaster', 0, H / 2, L + 0.15, W, H, 0.3);
  B.box('plaster', 0, H + 0.1, L / 2, W + 0.6, 0.2, L + 0.6);
  for (let z = 1; z < L; z += 2.2) B.box('darkwood', 0, H - 0.08, z, W, 0.16, 0.22);
  B.box('rugM', 0, 0.012, 5.3, 1.3, 0.02, 8.6);
  // the door in (a real door that can swing: the raid comes through it)
  B.box('darkwood', 0, 1.15, 0.02, 1.5, 2.4, 0.08); // frame backing
  const door = new THREE.Group(); door.position.set(-0.6, 0, 0.08);
  { const d = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.2, 0.06), M.darkwood); d.position.set(0.6, 1.1, 0); d.castShadow = true; door.add(d); const k = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), M.brass); k.position.set(1.05, 1.05, 0.05); door.add(k); }
  scene.add(door);
  // sash window at the far end, with curtains and a window seat
  const winTex = TEX.window();
  const glass = std({ map: winTex, emissiveMap: winTex, emissive: '#ffffff', emissiveIntensity: 0.9, roughness: 0.4 });
  const win = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.0), glass); win.position.set(0, 1.9, L - 0.01); win.rotation.y = Math.PI; scene.add(win);
  B.box('darkwood', 0, 1.9, L - 0.04, 1.8, 0.08, 0.06); B.box('darkwood', 0, 0.86, L - 0.06, 1.9, 0.1, 0.18); B.box('darkwood', 0, 2.94, L - 0.06, 1.9, 0.1, 0.12);
  for (const s of [-1, 1]) B.box('burgB', s * 1.15, 1.9, L - 0.12, 0.35, 2.3, 0.08);
  // six beds: navy and burgundy blankets; yours is on the right by the window
  [2.3, 5.4, 8.5].forEach((z, i) => { bed(B, W / 2 - 0.08, z, 1, i % 2 ? 'burgB' : 'navyB'); bed(B, -W / 2 + 0.08, z, -1, i % 2 ? 'navyB' : 'burgB'); });
  // the desk to write home at, a chair, paper and ink
  B.box('darkwood', -1.9, 0.76, 10.25, 1.2, 0.06, 0.6);
  for (const [dx, dz] of [[-0.55, -0.25], [0.55, -0.25], [-0.55, 0.25], [0.55, 0.25]]) B.box('darkwood', -1.9 + dx, 0.38, 10.25 + dz, 0.05, 0.76, 0.05);
  B.box('paper', -1.95, 0.8, 10.2, 0.3, 0.01, 0.4); B.box('soot', -1.6, 0.83, 10.3, 0.06, 0.06, 0.06);
  B.box('darkwood', -1.9, 0.45, 9.7, 0.45, 0.05, 0.45); B.box('darkwood', -1.9, 0.75, 9.5, 0.45, 0.6, 0.05);
  // posters, a house list, a hook with dressing gowns
  const list = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.9), std({ map: DRAWN.noticeboard(), roughness: 0.8 })); list.position.set(1.3, 1.7, 0.1); scene.add(list);
  portrait(scene, M, 0, -W / 2 + 0.08, 2.2, 5.4, Math.PI / 2, 0.6);
  // a pendant lamp
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.25, 16, 1, true), M.lampshade); shade.position.set(0, H - 0.75, 5.5); scene.add(shade);
  B.build(scene);
  scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && ['plaster', 'panel'].includes(m.name)) m.castShadow = false; });

  const hemi = new THREE.HemisphereLight('#ffeedd', '#4a3420', 1.0); scene.add(hemi);
  const sun = softSun(scene, new THREE.Vector3(0.2, 0.7, 1), new THREE.Vector3(0, 0, 6), 9, 1.4, '#ffe2b8');
  const lamp = new THREE.PointLight('#ffc27a', 7, 9, 1.6); lamp.position.set(0, H - 1.0, 5.5); scene.add(lamp);
  const moonGlow = new THREE.PointLight('#7f9bd6', 0, 8, 1.4); moonGlow.position.set(0, 2.2, L - 1.2); scene.add(moonGlow);
  // the raid's torch, carried in by Rupert's lot
  const torch = new THREE.SpotLight('#fff1d0', 0, 12, 0.45, 0.6, 1.2); torch.position.set(0, 1.5, 0.5); torch.target.position.set(0, 0.8, 5); scene.add(torch, torch.target);
  let night = false;
  return {
    scene,
    walk: [{ x0: -1.35, z0: 0.6, x1: 1.35, z1: 10.3 }, { x0: -2.6, z0: 9.4, x1: 1.35, z1: 10.3 }],
    spots: {
      door: new THREE.Vector3(0, 0, 0.9), myBed: new THREE.Vector3(2.4, 0, 8.5), fixerBed: new THREE.Vector3(-2.4, 0, 8.5),
      desk: new THREE.Vector3(-1.9, 0, 9.6), trapDoor: new THREE.Vector3(0, 0, 1.3), trapWire: new THREE.Vector3(0, 0, 4.0), window: new THREE.Vector3(0, 0, 10.2),
    },
    setNight(on: boolean) {
      night = on;
      hemi.color.set(on ? '#3a4a78' : '#ffeedd'); hemi.groundColor.set(on ? '#07080c' : '#4a3420'); hemi.intensity = on ? 0.22 : 1.0;
      sun.color.set(on ? '#8aa6e6' : '#ffe2b8'); sun.intensity = on ? 0.32 : 1.4;
      scene.environmentIntensity = on ? 0.03 : 0.32;
      lamp.intensity = on ? 0 : 7; (M.lampshade as THREE.MeshStandardMaterial).emissiveIntensity = on ? 0 : 1.2;
      moonGlow.intensity = on ? 1.6 : 0; glass.emissive.set(on ? '#7f95c8' : '#ffffff'); glass.emissiveIntensity = on ? 0.5 : 0.9;
      scene.background = new THREE.Color(on ? '#06080f' : '#120e0a');
    },
    update: (_dt, t) => { if (night) torch.intensity = (scene.userData.torch ?? 0) * (1 + Math.sin(t * 9) * 0.05); else torch.intensity = 0; door.rotation.y = -(scene.userData.door ?? 0); if (scene.userData.torchAt) { torch.position.copy(scene.userData.torchAt); torch.target.position.copy(scene.userData.torchLook ?? torch.target.position); } },
    groundY: () => 0,
  };
}

/** Room 4: the Latin classroom. Rows of old desks, a blackboard covered in conjugations, the master's lectern. */
export function buildClassroom(): Room {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#14100c');
  const M = mats();
  M.boards = std({ map: TEX.wood(), color: '#8e6640', roughness: 0.7 });
  M.board = std({ map: DRAWN.sign(['AMO  AMAS  AMAT', 'AMAMUS  AMATIS  AMANT', 'SVM ES EST'], '#1d2a22', '#e8e4d4', 1024, 420), roughness: 0.9 });
  const B = new Builder(M, { boards: 1.4, panel: 1.3, plaster: 3, darkwood: 1.2, stone: 2.6, trim: 1.4 });
  const W = 9, L = 10, H = 4.2;
  B.box('boards', 0, -0.1, L / 2, W, 0.2, L);
  for (const s of [-1, 1]) { B.box('plaster', s * (W / 2 + 0.15), H / 2, L / 2, 0.3, H, L); B.box('panel', s * (W / 2 - 0.04), 0.65, L / 2, 0.08, 1.3, L); }
  B.box('plaster', 0, H / 2, -0.15, W, H, 0.3); B.box('plaster', 0, H / 2, L + 0.15, W, H, 0.3); B.box('plaster', 0, H + 0.1, L / 2, W + 0.6, 0.2, L + 0.6);
  B.box('panel', 0, 0.65, L - 0.04, W, 1.3, 0.08);
  // blackboard, chalk ledge, the master's dais and lectern
  B.box('darkwood', 0, 2.0, L - 0.06, 4.4, 1.9, 0.06);
  const bb = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.72), M.board); bb.position.set(0, 2.0, L - 0.1); bb.rotation.y = Math.PI; scene.add(bb);
  B.box('darkwood', 0, 1.06, L - 0.14, 4.3, 0.04, 0.1);
  B.box('darkwood', 0, 0.1, L - 1.3, W - 0.4, 0.2, 2.2);
  B.box('darkwood', 1.6, 0.75, L - 1.6, 0.7, 1.1, 0.5); B.box('darkwood', 1.6, 1.32, L - 1.6, 0.8, 0.06, 0.6, 0.0);
  // three rows of three desks
  for (const x of [-2.6, 0, 2.6]) for (const z of [2.4, 4.4, 6.4]) {
    B.box('darkwood', x, 0.74, z, 1.1, 0.06, 0.6);
    B.box('darkwood', x, 0.4, z + 0.27, 1.1, 0.68, 0.04);
    for (const dx of [-0.5, 0.5]) B.box('darkwood', x + dx, 0.37, z - 0.25, 0.05, 0.74, 0.05);
    B.box('darkwood', x, 0.44, z - 0.62, 0.9, 0.05, 0.36); B.box('darkwood', x, 0.7, z - 0.82, 0.9, 0.5, 0.04);
  }
  // tall windows on the left; a globe, a bust of Caesar, books
  const gm = glassMat(1.0);
  for (const z of [2.6, 6.6]) wallWindow(B, scene, gm, -W / 2 + 0.02, 1.1, z, 1.3, 2.4, Math.PI / 2);
  B.box('darkwood', W / 2 - 0.22, 1.2, 4, 0.36, 2.4, 2.4);
  for (let i = 0; i < 4; i++) { B.box('darkwood', W / 2 - 0.4, 0.3 + i * 0.58, 4, 0.08, 0.04, 2.3); B.put('books', new THREE.BoxGeometry(0.28, 0.36, 2.2), W / 2 - 0.3, 0.5 + i * 0.58, 4, 0, -Math.PI / 2 * 0, 0); }
  B.put('stone', new THREE.SphereGeometry(0.22, 12, 10), -3.4, 1.6, L - 1.0); B.box('stone', -3.4, 0.7, L - 1.0, 0.35, 1.4, 0.35);
  B.put('brass', new THREE.SphereGeometry(0.2, 14, 10), 3.4, 1.15, L - 1.0); B.box('darkwood', 3.4, 0.45, L - 1.0, 0.4, 0.9, 0.4);
  portrait(scene, M, 3, W / 2 - 0.1, 2.6, 7.8, -Math.PI / 2, 0.8);
  B.build(scene);
  scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && ['plaster', 'panel'].includes(m.name)) m.castShadow = false; });
  scene.add(new THREE.HemisphereLight('#ffeedd', '#4a3420', 1.15));
  softSun(scene, new THREE.Vector3(-0.8, 0.6, 0.2), new THREE.Vector3(0, 0, 5), 9, 1.6, '#ffe2b8');
  for (const z of [2.6, 6.6]) shaft(scene, -W / 2 + 0.1, 3.2, z, 1.3, 3.8, Math.PI / 2, -0.8, 0.08);
  return {
    scene, walk: [{ x0: -3.8, z0: 0.6, x1: 3.8, z1: 8.4 }],
    spots: { door: new THREE.Vector3(3.6, 0, 0.8), mySeat: new THREE.Vector3(0, 0, 3.8), lectern: new THREE.Vector3(1.6, 0.2, 8.1), front: new THREE.Vector3(0, 0.2, 8.6) },
    update: () => {}, groundY: (x, z) => (z > L - 2.4 && Math.abs(x) < W / 2 - 0.2 ? 0.2 : 0),
  };
}

/** The Prefects' Common Room: leather armchairs by the fire, trophies, a desk at the window. Out of bounds. */
export function buildPrefects(): Room {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#120e0a');
  const M = mats();
  M.boards = std({ map: TEX.wood(), color: '#7e5838', roughness: 0.65 });
  M.rugM = std({ map: DRAWN.rug(), roughness: 0.95 });
  M.fire = std({ color: '#ffb060', emissive: '#ff7a20', emissiveIntensity: 2.4 });
  const B = new Builder(M, { boards: 1.4, panel: 1.3, plaster: 3, darkwood: 1.2, stone: 2.2 });
  const W = 7, L = 8, H = 3.8;
  B.box('boards', 0, -0.1, L / 2, W, 0.2, L);
  for (const s of [-1, 1]) { B.box('panel', s * (W / 2 + 0.1), H / 2, L / 2, 0.2, H, L); }
  B.box('panel', 0, H / 2, -0.1, W, H, 0.2); B.box('panel', 0, H / 2, L + 0.1, W, H, 0.2); B.box('plaster', 0, H + 0.1, L / 2, W + 0.6, 0.2, L + 0.6);
  B.box('rugM', 0, 0.01, 4.2, 3.2, 0.02, 2.6);
  // fireplace on the left wall
  B.box('stone', -W / 2 + 0.3, 0.75, 4.2, 0.6, 1.5, 1.9); B.box('soot', -W / 2 + 0.55, 0.45, 4.2, 0.12, 0.8, 1.0); B.box('stone', -W / 2 + 0.35, 1.55, 4.2, 0.8, 0.1, 2.2);
  B.put('fire', new THREE.ConeGeometry(0.2, 0.4, 7), -W / 2 + 0.55, 0.3, 4.1); B.put('fire', new THREE.ConeGeometry(0.15, 0.3, 7), -W / 2 + 0.55, 0.25, 4.4);
  // two armchairs and a chesterfield facing the fire
  const RB = (w: number, h: number, d: number) => new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * 0.3);
  const chair = (x: number, z: number, ry: number) => {
    B.put('leather', RB(0.85, 0.42, 0.85), x, 0.24, z, 0, ry);
    B.put('leather', RB(0.85, 0.62, 0.2), x + Math.sin(ry) * -0.35, 0.72, z + Math.cos(ry) * -0.35, 0, ry);
    for (const sd of [-1, 1]) B.put('leather', RB(0.16, 0.3, 0.8), x + Math.cos(ry) * sd * 0.38, 0.55, z - Math.sin(ry) * sd * 0.38, 0, ry);
  };
  chair(-1.2, 2.6, -Math.PI / 2 - 0.5); chair(-1.2, 5.8, -Math.PI / 2 + 0.5);
  B.put('leather', RB(0.9, 0.42, 2.2), 0.4, 0.24, 4.2); B.put('leather', RB(0.22, 0.62, 2.3), 0.78, 0.72, 4.2);
  for (const sz of [-1, 1]) B.put('leather', RB(0.85, 0.32, 0.18), 0.42, 0.58, 4.2 + sz * 1.08);
  // the desk chair Rupert sits on
  B.box('darkwood', 1.8, 0.44, 6.45, 0.5, 0.05, 0.45); B.box('darkwood', 1.8, 0.75, 6.2, 0.5, 0.6, 0.05);
  // the desk at the window (where Rupert sits with his back to the room) and trophies
  B.box('darkwood', 1.8, 0.76, L - 0.7, 1.6, 0.06, 0.7);
  for (const [dx, dz] of [[-0.75, -0.3], [0.75, -0.3], [-0.75, 0.3], [0.75, 0.3]]) B.box('darkwood', 1.8 + dx, 0.38, L - 0.7 + dz, 0.05, 0.76, 0.05);
  const gm = glassMat(1.0); wallWindow(B, scene, gm, 1.8, 1.0, L - 0.02, 1.4, 2.2, Math.PI);
  B.box('darkwood', W / 2 - 0.25, 1.1, 2.2, 0.4, 2.2, 1.6);
  for (let i = 0; i < 6; i++) B.put('gold', new THREE.CylinderGeometry(0.06, 0.1, 0.26, 10), W / 2 - 0.25, 0.9 + (i % 3) * 0.55, 1.7 + Math.floor(i / 3) * 0.9);
  portrait(scene, M, 2, 0, 2.3, L - 0.02 - 0.06, Math.PI, 0.75);
  B.build(scene);
  scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && ['plaster', 'panel'].includes(m.name)) m.castShadow = false; });
  scene.add(new THREE.HemisphereLight('#ffe9cc', '#4a3420', 0.9));
  softSun(scene, new THREE.Vector3(0.2, 0.7, 1), new THREE.Vector3(0, 0, 4), 7, 1.2, '#ffdcaa');
  const fire = new THREE.PointLight('#ff9a40', 10, 7, 1.6); fire.position.set(-W / 2 + 1.0, 0.8, 4.2); scene.add(fire);
  return {
    scene, walk: [{ x0: -2.2, z0: 0.6, x1: 3.0, z1: 7.0 }],
    spots: { door: new THREE.Vector3(0, 0, 0.9), desk: new THREE.Vector3(1.8, 0, 6.9), bag: new THREE.Vector3(-2.0, 0, 6.6) },
    update: (_dt, t) => { fire.intensity = 10 + Math.sin(t * 11) * 1.4 + Math.sin(t * 5.3) * 1.0; },
    groundY: () => 0,
  };
}
