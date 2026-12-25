// Helpers for building big architecture cheaply: geometry is made in world space with world-scaled UVs (so stone
// courses stay the same size on every wall) and merged into one mesh per material.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const tmpN = new THREE.Vector3();

/** Planar UVs picked per vertex from its normal: walls get (x|z, y), floors get (x, z). `size` = metres per repeat. */
export function worldUV(geo: THREE.BufferGeometry, size: number): THREE.BufferGeometry {
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const p = geo.attributes.position as THREE.BufferAttribute, n = geo.attributes.normal as THREE.BufferAttribute;
  let uv = geo.attributes.uv as THREE.BufferAttribute | undefined;
  if (!uv) { uv = new THREE.BufferAttribute(new Float32Array(p.count * 2), 2); geo.setAttribute('uv', uv); }
  for (let i = 0; i < p.count; i++) {
    tmpN.set(n.getX(i), n.getY(i), n.getZ(i));
    const ax = Math.abs(tmpN.x), ay = Math.abs(tmpN.y), az = Math.abs(tmpN.z);
    let u: number, v: number;
    if (ay >= ax && ay >= az) { u = p.getX(i); v = p.getZ(i); }
    else if (ax >= az) { u = p.getZ(i) * Math.sign(tmpN.x || 1); v = p.getY(i); }
    else { u = -p.getX(i) * Math.sign(tmpN.z || 1); v = p.getY(i); }
    uv.setXY(i, u / size, v / size);
  }
  uv.needsUpdate = true;
  return geo;
}

export class Builder {
  private parts = new Map<string, THREE.BufferGeometry[]>();
  constructor(private mats: Record<string, THREE.Material>, private uvSize: Record<string, number> = {}) {}

  /** Add geometry already placed in world space (it is consumed). */
  add(key: string, geo: THREE.BufferGeometry, uv = true): void {
    let g = geo.index ? geo.toNonIndexed() : geo;
    if (!g.attributes.normal) g.computeVertexNormals();
    if (uv && this.uvSize[key]) g = worldUV(g, this.uvSize[key]);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    let arr = this.parts.get(key);
    if (!arr) { arr = []; this.parts.set(key, arr); }
    arr.push(g);
  }

  /** A box by centre and size, optionally turned about Y. */
  box(key: string, cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, rotY = 0): void {
    const g = new THREE.BoxGeometry(sx, sy, sz);
    if (rotY) g.rotateY(rotY);
    g.translate(cx, cy, cz);
    this.add(key, g);
  }

  /** Any geometry, transformed by position / rotation / scale before adding. */
  put(key: string, geo: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s: number | [number, number, number] = 1, uv = true): void {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s));
    geo.applyMatrix4(m);
    this.add(key, geo, uv);
  }

  build(parent: THREE.Object3D, shadows = true): THREE.Mesh[] {
    const out: THREE.Mesh[] = [];
    for (const [key, list] of this.parts) {
      if (!list.length) continue;
      const merged = mergeGeometries(list, false);
      if (!merged) continue;
      const m = new THREE.Mesh(merged, this.mats[key]);
      m.castShadow = shadows; m.receiveShadow = true;
      m.name = key;
      parent.add(m); out.push(m);
    }
    this.parts.clear();
    return out;
  }
}

/** Rectangles the player may stand in; anything outside is blocked. */
export interface Rect { x0: number; z0: number; x1: number; z1: number }
export interface Blocker { x: number; z: number; r: number }

export function inRects(rects: Rect[], x: number, z: number, pad = 0): boolean {
  for (const r of rects) if (x >= r.x0 + pad && x <= r.x1 - pad && z >= r.z0 + pad && z <= r.z1 - pad) return true;
  return false;
}
