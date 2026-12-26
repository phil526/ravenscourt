// The family car: a slightly tired, much-loved British estate in racing green. It faces +Z in its own space.
// Dad drives (right-hand drive, it is England), Mum sits beside him, the new pupil sits behind Dad, on the right
// (-X), so they step out on the school side when the car pulls up facing along the front of the building.
//
// The body is built from one side profile (bumpers, bonnet, beltline, boot, wheel arches) that is cut into pieces
// along its length: a solid engine bay and boot, a hollow cabin with thin side skins, and the rear right door as its
// own hinged piece, so it opens onto a real gap the pupil can climb out through. The glasshouse, interior, wheels and
// trim are added on top.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { DRAWN } from '../render/textures';

type P2 = [number, number];   // (z, y) in car space

const L2 = 2.42;     // half length
const W = 1.82;      // width
const ZWS = 1.1;     // windscreen base
const ZBOOT = -1.78; // back of the cabin
const DOOR_F = -0.1, DOOR_R = -1.02; // rear door edges
const ARCH_R = 0.44, ARCH_Y = 0.34, WHEEL_Z = 1.42;

/** the body's side outline, front bumper round over the top to the back and along the sills with the arches cut */
function outline(): P2[] {
  const top: P2[] = [[2.3, 0.26], [2.38, 0.31], [2.42, 0.42], [2.43, 0.55], [2.41, 0.65], [2.34, 0.73], [2.18, 0.79], [1.9, 0.85], [1.5, 0.92], [1.25, 0.955], [ZWS, 0.975],
    [0.5, 0.99], [-0.5, 1.0], [-1.5, 1.0], [-2.05, 0.995], [-2.28, 0.97], [-2.39, 0.9], [-2.43, 0.72], [-2.43, 0.5], [-2.4, 0.36], [-2.32, 0.28], [-2.24, 0.26]];
  const pts = [...top];
  const yb = 0.26, dz = Math.sqrt(ARCH_R * ARCH_R - (ARCH_Y - yb) ** 2), a0 = Math.asin((ARCH_Y - yb) / ARCH_R);
  for (const zc of [-WHEEL_Z, WHEEL_Z]) {
    pts.push([zc - dz, yb]);
    for (let i = 1; i < 18; i++) { const a = Math.PI + a0 - (i / 18) * (Math.PI + 2 * a0); pts.push([zc + ARCH_R * Math.cos(a), ARCH_Y + ARCH_R * Math.sin(a)]); }
    pts.push([zc + dz, yb]);
  }
  return pts;
}

/** the windows' outline: windscreen up to the roof, along it and down the tailgate glass */
const GLASS: P2[] = [[ZWS, 0.975], [0.62, 1.32], [0.3, 1.5], [0.1, 1.545], [-1.0, 1.56], [-1.95, 1.555], [-2.12, 1.52], [-2.22, 1.42], [-2.31, 1.0], [-1.5, 0.995], [-0.5, 0.99], [0.5, 0.985]];

/** clip a closed polygon to za <= z <= zb */
function clip(poly: P2[], za: number, zb: number): P2[] {
  const cut = (pts: P2[], k: number, keepAbove: boolean): P2[] => {
    const out: P2[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const ina = keepAbove ? a[0] >= k : a[0] <= k, inb = keepAbove ? b[0] >= k : b[0] <= k;
      if (ina) out.push(a);
      if (ina !== inb) { const t = (k - a[0]) / (b[0] - a[0]); out.push([k, a[1] + (b[1] - a[1]) * t]); }
    }
    return out;
  };
  return cut(cut(poly, za, true), zb, false);
}

/** extrude a (z, y) outline across the car from x0 to x1 */
function slab(poly: P2[], x0: number, x1: number, bevel = 0.0): THREE.ExtrudeGeometry {
  const s = new THREE.Shape(poly.map(([z, y]) => new THREE.Vector2(z, y)));
  const depth = Math.abs(x1 - x0) - bevel * 2;
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 4 });
  // shape x -> car z, shape y -> car y, depth -> car x
  g.rotateY(-Math.PI / 2);
  g.translate(Math.max(x0, x1) - bevel, 0, 0);
  g.computeVertexNormals();
  return g;
}

function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat = 1): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); t.anisotropy = 4;
  return t;
}

export class Car {
  readonly root = new THREE.Group();
  readonly body = new THREE.Group();
  readonly rearDoor = new THREE.Group();
  readonly frontDoor = new THREE.Group();
  readonly boot = new THREE.Group();
  private wheels: THREE.Group[] = [];
  /** seats in car space: where a sitting character's root (their feet) goes */
  readonly seats = { driver: new THREE.Vector3(-0.42, 0.27, 0.12), mum: new THREE.Vector3(0.42, 0.27, 0.12), rear: new THREE.Vector3(-0.42, 0.27, -0.88) };
  /** how high the seat cushions are above the feet */
  readonly sitH = 0.3;
  /** the rear door's opening, in car space: where the pupil's feet go as they swing out, and where they stand */
  readonly exit = { sill: new THREE.Vector3(-0.86, 0.27, -0.6), stand: new THREE.Vector3(-1.45, 0, -0.62) };
  /** distance travelled (drives the wheels) */
  private dist = 0;
  speed = 0;
  private bounce = 0; private pitch = 0;

  constructor(colour = '#24493b') {
    const paint = new THREE.MeshPhysicalMaterial({ color: colour, roughness: 0.42, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.06 });
    const black = new THREE.MeshStandardMaterial({ color: '#141518', roughness: 0.7 });
    const plastic = new THREE.MeshStandardMaterial({ color: '#232427', roughness: 0.55 });
    const rubber = new THREE.MeshStandardMaterial({ color: '#17171a', roughness: 0.92 });
    const chrome = new THREE.MeshStandardMaterial({ color: '#e4e6ea', roughness: 0.12, metalness: 1 });
    const alloy = new THREE.MeshStandardMaterial({ color: '#b9bcc2', roughness: 0.3, metalness: 0.9 });
    const glass = new THREE.MeshPhysicalMaterial({ color: '#203038', roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide, clearcoat: 1 });
    const lens = new THREE.MeshPhysicalMaterial({ color: '#f4f1e6', roughness: 0.05, metalness: 0.2, emissive: '#fff2cf', emissiveIntensity: 0.25, clearcoat: 1 });
    const tail = new THREE.MeshPhysicalMaterial({ color: '#b3161c', roughness: 0.15, emissive: '#6a0a0e', emissiveIntensity: 0.6, clearcoat: 1 });
    const amber = new THREE.MeshPhysicalMaterial({ color: '#f09a22', roughness: 0.15, emissive: '#6a3a06', emissiveIntensity: 0.4, clearcoat: 1 });
    const fabric = new THREE.MeshStandardMaterial({ roughness: 0.95, map: canvas(128, 128, g => {
      g.fillStyle = '#5b4c42'; g.fillRect(0, 0, 128, 128);
      for (let y = 0; y < 128; y += 4) for (let x = 0; x < 128; x += 4) { g.fillStyle = ((x + y) / 4) % 2 ? '#665548' : '#4f423a'; g.fillRect(x, y, 4, 2); }
      g.fillStyle = 'rgba(160,40,40,0.35)'; for (let x = 8; x < 128; x += 32) g.fillRect(x, 0, 3, 128);
    }, 3) });
    const trim = new THREE.MeshStandardMaterial({ color: '#3b342f', roughness: 0.8 });
    const carpet = new THREE.MeshStandardMaterial({ color: '#2a2622', roughness: 1 });
    const dash = new THREE.MeshStandardMaterial({ color: '#2b2a2c', roughness: 0.6 });
    const wood = new THREE.MeshStandardMaterial({ color: '#6b3d22', roughness: 0.35 });

    let outside = true;   // pieces made while this is set are the coded body, replaced by the Blender model once it loads
    const m = (g: THREE.BufferGeometry, mt: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0, parent: THREE.Object3D = this.body) => {
      const o = new THREE.Mesh(g, mt); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; parent.add(o);
      if (outside) this.coded.push(o);
      return o;
    };
    this.mats = { paint, black, plastic, rubber, chrome, alloy, glass, lens, tail, amber, trim, mirror: new THREE.MeshStandardMaterial({ color: '#c8d4dc', metalness: 1, roughness: 0.05 }),
      disc: new THREE.MeshStandardMaterial({ color: '#5a5856', metalness: 0.8, roughness: 0.45 }) };
    this.root.add(this.body);
    const O = outline();
    const hw = W / 2, skin = 0.055;

    // ---- body: engine bay and boot are solid; the cabin is a floor pan with thin side skins
    m(slab(clip(O, ZWS - 0.02, 3), -hw, hw, 0.03), paint);
    m(slab(clip(O, -3, ZBOOT + 0.02), -hw, hw, 0.03), paint);
    m(new THREE.BoxGeometry(W - 0.1, 0.06, ZWS - ZBOOT), carpet, 0, 0.27, (ZWS + ZBOOT) / 2);
    m(new THREE.BoxGeometry(W - 0.06, 0.12, ZWS - ZBOOT), black, 0, 0.2, (ZWS + ZBOOT) / 2);
    const cabin = clip(O, ZBOOT, ZWS);
    m(slab(cabin, hw - skin, hw), paint);                                    // left side, one piece
    m(slab(clip(O, DOOR_F + 0.012, ZWS), -hw, -hw + skin), paint);           // right: front door
    m(slab(clip(O, ZBOOT, DOOR_R - 0.012), -hw, -hw + skin), paint);         // right: rear quarter
    // door shut lines on the static skins (a thin dark groove where each panel meets)
    const seam = (x: number, z: number, y0: number, y1: number) => m(new THREE.BoxGeometry(0.012, y1 - y0, 0.012), black, x, (y0 + y1) / 2, z);
    seam(hw + 0.002, DOOR_F, 0.3, 0.99); seam(hw + 0.002, DOOR_R, 0.3, 0.99); seam(-hw - 0.002, DOOR_F, 0.3, 0.99); seam(-hw - 0.002, DOOR_R, 0.3, 0.99);
    seam(hw + 0.002, ZWS - 0.15, 0.4, 0.97); seam(-hw - 0.002, ZWS - 0.15, 0.4, 0.97);
    // the rear right door: its own skin, door card, window and handle, hinged at its front edge
    this.rearDoor.position.set(-hw, 0, DOOR_F);
    const dskin = m(slab(clip(O, DOOR_R, DOOR_F), 0, skin), paint, 0, 0, -DOOR_F, this.rearDoor);
    dskin.position.x = 0;
    outside = false;
    m(new THREE.BoxGeometry(0.03, 0.5, DOOR_F - DOOR_R - 0.08), trim, skin + 0.015, 0.68, (DOOR_R - DOOR_F) / 2, this.rearDoor);
    m(new THREE.BoxGeometry(0.05, 0.04, 0.3), wood, skin + 0.035, 0.86, (DOOR_R - DOOR_F) / 2, this.rearDoor);
    outside = true;
    this.body.add(this.rearDoor);
    this.body.add(this.frontDoor);
    // door cards on the other doors (inside)
    outside = false;
    for (const [x, z0, z1] of [[hw - skin - 0.015, DOOR_R + 0.04, DOOR_F - 0.04], [hw - skin - 0.015, DOOR_F + 0.04, ZWS - 0.2], [-hw + skin + 0.015, DOOR_F + 0.04, ZWS - 0.2]] as [number, number, number][])
      m(new THREE.BoxGeometry(0.03, 0.5, z1 - z0), trim, x, 0.68, (z0 + z1) / 2);
    outside = true;
    // bonnet and boot shut lines, bonnet bulge, scuttle panel, fuel cap
    m(new THREE.BoxGeometry(W - 0.2, 0.008, 0.012), black, 0, 0.965, ZWS - 0.02);
    m(new THREE.BoxGeometry(W - 0.12, 0.015, 0.012), black, 0, 0.995, ZBOOT + 0.02);
    m(new THREE.BoxGeometry(W - 0.16, 0.03, 0.14), plastic, 0, 0.985, ZWS - 0.08);
    m(new THREE.CylinderGeometry(0.075, 0.075, 0.01, 18).rotateZ(Math.PI / 2), paint, hw + 0.004, 0.82, -1.95);
    m(new THREE.TorusGeometry(0.075, 0.006, 4, 18).rotateY(Math.PI / 2), black, hw + 0.006, 0.82, -1.95);

    // ---- glasshouse: windscreen, side windows, tailgate glass; pillars, roof, rails
    const gw = hw - 0.09; // the side glass sits a little in from the body
    const sideGlass = (z0: number, z1: number, x: number, parent: THREE.Object3D = this.body, ox = 0, oz = 0) => {
      const p = clip(GLASS, z0, z1).map(([z, y]) => [z, Math.min(y, 1.53)] as P2);
      const g = slab(p, x - 0.008, x + 0.008); const o = m(g, glass, ox, 0, oz, parent); o.castShadow = false; o.renderOrder = 2; return o;
    };
    for (const s of [-1, 1]) {
      if (s > 0) { sideGlass(ZBOOT - 0.4, DOOR_R - 0.04, gw); sideGlass(DOOR_R + 0.04, DOOR_F - 0.04, gw); sideGlass(DOOR_F + 0.04, ZWS, gw); }
      else { sideGlass(ZBOOT - 0.4, DOOR_R - 0.04, -gw); sideGlass(DOOR_F + 0.04, ZWS, -gw); }
    }
    // the door's own window, built in the door's space
    sideGlass(DOOR_R + 0.04, DOOR_F - 0.04, 0.09 + 0.0, this.rearDoor, 0, -DOOR_F);
    const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) => {
      const g = new THREE.BufferGeometry().setFromPoints([a, b, c, a, c, d]); g.computeVertexNormals();
      const o = new THREE.Mesh(g, glass); o.renderOrder = 2; this.body.add(o); return o;
    };
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    quad(V(-gw, 0.985, ZWS - 0.02), V(gw, 0.985, ZWS - 0.02), V(gw - 0.06, 1.53, 0.22), V(-gw + 0.06, 1.53, 0.22));
    quad(V(gw, 1.0, -2.32), V(-gw, 1.0, -2.32), V(-gw + 0.06, 1.5, -2.17), V(gw - 0.06, 1.5, -2.17));
    // pillars: a bar between two points
    const bar = (a: THREE.Vector3, b: THREE.Vector3, r: number, mt: THREE.Material, parent: THREE.Object3D = this.body) => {
      const len = a.distanceTo(b);
      const o = m(new RoundedBoxGeometry(r, len + r * 0.6, r * 1.3, 2, r * 0.35), mt, 0, 0, 0, parent);
      o.position.copy(a).add(b).multiplyScalar(0.5);
      o.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
      return o;
    };
    for (const s of [-1, 1]) {
      const x = s * (gw + 0.005);
      bar(V(x, 0.98, ZWS - 0.02), V(s * (gw - 0.05), 1.54, 0.22), 0.075, paint);                    // A
      bar(V(x, 0.99, DOOR_F), V(s * (gw - 0.02), 1.55, DOOR_F), 0.085, black);                       // B
      bar(V(x, 0.99, DOOR_R), V(s * (gw - 0.02), 1.55, DOOR_R), 0.085, black);                       // C
      bar(V(x, 1.0, -2.3), V(s * (gw - 0.05), 1.53, -2.14), 0.11, paint);                            // D
      bar(V(x, 0.995, ZWS), V(x, 0.995, -2.3), 0.03, chrome);                                        // window line
      bar(V(s * (gw - 0.03), 1.56, 0.2), V(s * (gw - 0.03), 1.56, -2.12), 0.05, black);              // drip rail
      // roof rails on little feet
      bar(V(s * 0.62, 1.66, 0.05), V(s * 0.62, 1.66, -2.0), 0.035, chrome);
      for (const z of [0.05, -0.95, -2.0]) m(new RoundedBoxGeometry(0.05, 0.08, 0.1, 2, 0.015), black, s * 0.62, 1.615, z);
    }
    // roof: the top of the glass outline, as a thin panel
    const roofLine: P2[] = [[0.3, 1.5], [0.1, 1.55], [-1.0, 1.585], [-1.95, 1.58], [-2.14, 1.53], [-2.14, 1.5], [-1.95, 1.535], [-1.0, 1.54], [0.1, 1.51]];
    m(slab(roofLine, -gw + 0.02, gw - 0.02, 0.02), paint);
    // headlining (so the roof is not see-through from inside)
    outside = false;
    m(new THREE.BoxGeometry(W - 0.3, 0.02, 1.95), new THREE.MeshStandardMaterial({ color: '#8c8377', roughness: 1 }), 0, 1.475, -0.86);
    outside = true;
    // wipers
    for (const x of [-0.42, 0.25]) bar(V(x, 1.0, ZWS - 0.04), V(x + 0.42, 1.07, ZWS - 0.17), 0.018, black);
    bar(V(0, 1.03, -2.33), V(0.36, 1.2, -2.29), 0.016, black);
    // mirrors on stalks
    for (const s of [-1, 1]) {
      m(new RoundedBoxGeometry(0.1, 0.05, 0.08, 2, 0.02), black, s * (hw + 0.03), 0.99, 0.86);
      const h = m(new RoundedBoxGeometry(0.2, 0.13, 0.11, 3, 0.04), paint, s * (hw + 0.13), 1.04, 0.84); h.rotation.y = s * 0.12;
      m(new THREE.PlaneGeometry(0.16, 0.09), new THREE.MeshStandardMaterial({ color: '#c8d4dc', metalness: 1, roughness: 0.05 }), s * (hw + 0.13), 1.04, 0.78).rotation.y = Math.PI;
    }
    // aerial
    m(new THREE.CylinderGeometry(0.004, 0.008, 0.42, 5), black, 0.3, 1.78, -1.85).rotation.x = -0.35;

    // ---- front: grille, badge, headlamps, indicators, bumper, fog lamps, plate
    const zf = L2 + 0.005;
    m(new RoundedBoxGeometry(0.86, 0.2, 0.06, 2, 0.02), chrome, 0, 0.64, zf - 0.03);
    m(new RoundedBoxGeometry(0.8, 0.15, 0.06, 2, 0.015), black, 0, 0.64, zf - 0.02);
    for (let i = 0; i < 4; i++) m(new THREE.BoxGeometry(0.78, 0.012, 0.02), chrome, 0, 0.585 + i * 0.036, zf + 0.008);
    m(new THREE.CylinderGeometry(0.045, 0.045, 0.02, 20).rotateX(Math.PI / 2), chrome, 0, 0.64, zf + 0.02);
    for (const s of [-1, 1]) {
      const hl = m(new RoundedBoxGeometry(0.34, 0.15, 0.08, 3, 0.04), chrome, s * 0.63, 0.645, zf - 0.04);
      hl.rotation.y = s * 0.06;
      m(new RoundedBoxGeometry(0.3, 0.12, 0.06, 3, 0.035), lens, s * 0.63, 0.645, zf - 0.01);
      m(new THREE.SphereGeometry(0.04, 12, 8), chrome, s * 0.68, 0.645, zf + 0.005);
      m(new RoundedBoxGeometry(0.1, 0.05, 0.05, 2, 0.015), amber, s * 0.82, 0.55, zf - 0.04);
      m(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 14).rotateX(Math.PI / 2), lens, s * 0.6, 0.38, zf + 0.04);
      // side repeater
      m(new RoundedBoxGeometry(0.02, 0.025, 0.06, 1, 0.008), amber, s * (hw + 0.004), 0.82, 1.75);
    }
    m(new RoundedBoxGeometry(W + 0.04, 0.17, 0.2, 3, 0.07), plastic, 0, 0.36, L2 - 0.03);
    m(new RoundedBoxGeometry(0.7, 0.07, 0.04, 2, 0.02), black, 0, 0.42, L2 + 0.075);
    const plateTex = DRAWN.sign(['R4V 3N'], '#f6f3e6', '#151515', 512, 128);
    const rearPlateTex = DRAWN.sign(['R4V 3N'], '#f2c93a', '#151515', 512, 128);
    m(new THREE.PlaneGeometry(0.52, 0.12), new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.4 }), 0, 0.33, L2 + 0.075);
    // ---- back: lamp clusters, bumper, plate, handle, exhaust
    const zr = -L2 - 0.005;
    for (const s of [-1, 1]) {
      m(new RoundedBoxGeometry(0.08, 0.36, 0.08, 2, 0.025), tail, s * 0.8, 0.78, zr + 0.06);
      m(new RoundedBoxGeometry(0.08, 0.08, 0.081, 2, 0.02), amber, s * 0.8, 0.66, zr + 0.06);
      m(new RoundedBoxGeometry(0.081, 0.06, 0.082, 2, 0.02), lens, s * 0.8, 0.88, zr + 0.06);
      m(new RoundedBoxGeometry(0.06, 0.06, 0.04, 2, 0.02), tail, s * 0.68, 0.34, zr - 0.04);
    }
    m(new RoundedBoxGeometry(W + 0.04, 0.18, 0.22, 3, 0.07), plastic, 0, 0.36, -L2 + 0.04);
    const rp = m(new THREE.PlaneGeometry(0.52, 0.12), new THREE.MeshStandardMaterial({ map: rearPlateTex, roughness: 0.4 }), 0, 0.66, zr - 0.012); rp.rotation.y = Math.PI;
    m(new RoundedBoxGeometry(0.4, 0.04, 0.03, 2, 0.012), chrome, 0, 0.76, zr - 0.01);
    m(new THREE.CylinderGeometry(0.035, 0.035, 0.2, 12).rotateX(Math.PI / 2), chrome, 0.55, 0.27, zr);
    // side rubbing strips and sills
    for (const s of [-1, 1]) {
      m(new RoundedBoxGeometry(0.03, 0.05, ZWS - ZBOOT + 1.2, 2, 0.012), plastic, s * (hw + 0.012), 0.56, (ZWS + ZBOOT) / 2);
      m(new RoundedBoxGeometry(0.06, 0.08, ZWS - ZBOOT - 0.25, 2, 0.02), plastic, s * (hw - 0.01), 0.3, (ZWS + ZBOOT) / 2 + 0.05);
    }
    // door handles
    for (const [x, z] of [[hw + 0.012, DOOR_F - 0.2], [hw + 0.012, ZWS - 0.38], [-hw - 0.012, ZWS - 0.38]] as P2[]) m(new RoundedBoxGeometry(0.03, 0.035, 0.15, 1, 0.012), chrome, x, 0.86, z);
    m(new RoundedBoxGeometry(0.03, 0.035, 0.15, 1, 0.012), chrome, -0.012, 0.86, DOOR_F - 0.2 - DOOR_F, this.rearDoor);

    // ---- wheels: tyre with a rounded sidewall and tread, five-spoke alloy, wheel nuts; dark arch liners
    const tyreG = new THREE.LatheGeometry([[0.2, -0.11], [0.29, -0.115], [0.325, -0.1], [0.34, -0.06], [0.342, 0], [0.34, 0.06], [0.325, 0.1], [0.29, 0.115], [0.2, 0.11]].map(([r, y]) => new THREE.Vector2(r, y)), 28);
    tyreG.rotateZ(Math.PI / 2);
    const rimG = new THREE.CylinderGeometry(0.215, 0.215, 0.2, 24, 1, true).rotateZ(Math.PI / 2);
    for (const [x, z] of [[-1, WHEEL_Z], [1, WHEEL_Z], [-1, -WHEEL_Z], [1, -WHEEL_Z]]) {
      const g = new THREE.Group(); g.position.set(x * (hw - 0.13), 0.34, z); this.root.add(g);
      const t = new THREE.Mesh(tyreG, rubber); t.castShadow = true; g.add(t);
      g.add(new THREE.Mesh(rimG, alloy));
      const face = new THREE.Group(); face.position.x = x * 0.1; g.add(face);
      face.add(new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.01, 24).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#202124', roughness: 0.6 })));
      face.add(new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.014, 6, 28).rotateY(Math.PI / 2), alloy));
      for (let k = 0; k < 5; k++) {
        const sp = new THREE.Mesh(new RoundedBoxGeometry(0.03, 0.19, 0.05, 1, 0.012), alloy); sp.position.x = x * 0.006;
        const a = k / 5 * Math.PI * 2; sp.position.y = Math.cos(a) * 0.1; sp.position.z = Math.sin(a) * 0.1; sp.rotation.x = a; face.add(sp);
        const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.02, 6).rotateZ(Math.PI / 2), chrome);
        nut.position.set(x * 0.01, Math.cos(a + 0.63) * 0.045, Math.sin(a + 0.63) * 0.045); face.add(nut);
      }
      face.add(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 16).rotateZ(Math.PI / 2), chrome));
      this.wheels.push(g); this.coded.push(...g.children);
      // arch liner
      const liner = m(new THREE.CylinderGeometry(ARCH_R - 0.01, ARCH_R - 0.01, 0.34, 20, 1, true, -Math.PI / 2 - 1.75, 3.5).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#0d0d0f', roughness: 1, side: THREE.DoubleSide }), x * (hw - 0.19), ARCH_Y, z);
      liner.castShadow = false;
      // mud flap behind each wheel
      m(new THREE.BoxGeometry(0.2, 0.16, 0.012), rubber, x * (hw - 0.14), 0.27, z - Math.sign(z + 0.001) * 0 - 0.44);
    }

    // ---- interior: dashboard, wheel, instruments, mirror, seats, belts, console, parcel shelf
    outside = false;
    m(new RoundedBoxGeometry(W - 0.14, 0.24, 0.42, 3, 0.08), dash, 0, 0.86, ZWS - 0.12);
    m(new RoundedBoxGeometry(W - 0.3, 0.035, 0.08, 2, 0.015), wood, 0, 0.8, ZWS - 0.34);
    m(new RoundedBoxGeometry(0.36, 0.13, 0.12, 2, 0.04), dash, -0.42, 1.0, ZWS - 0.22);
    for (const dx of [-0.08, 0.08]) {
      const dial = m(new THREE.CylinderGeometry(0.05, 0.05, 0.01, 20).rotateX(Math.PI / 2 - 0.3), new THREE.MeshStandardMaterial({ color: '#0f1012', emissive: '#e9a84a', emissiveIntensity: 0.12 }), -0.42 + dx, 0.99, ZWS - 0.285);
      dial.castShadow = false;
    }
    const sw = new THREE.Group(); sw.position.set(-0.42, 0.93, ZWS - 0.42); sw.rotation.x = -0.45; this.body.add(sw);
    sw.add(new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.018, 8, 28), black));
    for (const a of [0, 2.1, -2.1]) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.15, 0.015), black); sp.rotation.z = a; sp.position.set(Math.sin(-a) * 0.075, Math.cos(a) * -0.075, 0); sw.add(sp); }
    sw.add(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.04, 16).rotateX(Math.PI / 2), black));
    m(new THREE.CylinderGeometry(0.025, 0.03, 0.3, 8).rotateX(Math.PI / 2 - 0.45), black, -0.42, 0.88, ZWS - 0.28);
    m(new RoundedBoxGeometry(0.2, 0.06, 0.02, 2, 0.01), black, 0, 1.44, 0.3);
    m(new RoundedBoxGeometry(0.22, 0.22, 0.9, 2, 0.05), dash, 0, 0.42, 0.35);
    m(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 6), chrome, 0, 0.58, 0.48);
    m(new THREE.SphereGeometry(0.03, 10, 8), wood, 0, 0.66, 0.48);
    const seat = (x: number, z: number, w: number, bench = false) => {
      m(new RoundedBoxGeometry(w, 0.16, 0.5, 3, 0.06), fabric, x, 0.5, z);
      const back = m(new RoundedBoxGeometry(w, 0.62, 0.14, 3, 0.06), fabric, x, 0.86, z - 0.3); back.rotation.x = -0.14;
      const heads = bench ? [x - w / 3, x + w / 3] : [x];
      for (const hx of heads) {
        m(new RoundedBoxGeometry(0.24, 0.16, 0.1, 3, 0.04), fabric, hx, 1.25, z - 0.36);
        for (const dx of [-0.06, 0.06]) m(new THREE.CylinderGeometry(0.007, 0.007, 0.1, 5), chrome, hx + dx, 1.15, z - 0.35);
      }
      // seat belt down the outer side of the back
      const bx = x + Math.sign(x) * (w / 2 - 0.05);
      m(new THREE.BoxGeometry(0.01, 0.7, 0.05), black, bx, 0.9, z - 0.38).rotation.z = Math.sign(x) * 0.08;
    };
    seat(-0.42, 0.18, 0.56); seat(0.42, 0.18, 0.56); seat(0, -0.82, W - 0.24, true);
    m(new THREE.BoxGeometry(W - 0.2, 0.025, 0.55), trim, 0, 1.0, ZBOOT + 0.25);
    // the start of term: a school trunk and a holdall in the boot, a roof box on top
    m(new RoundedBoxGeometry(0.8, 0.34, 0.45, 2, 0.03), new THREE.MeshStandardMaterial({ color: '#203a5e', roughness: 0.6 }), -0.25, 1.17, -2.02);
    for (const dx of [-0.6, 0.1]) m(new THREE.BoxGeometry(0.04, 0.345, 0.46), new THREE.MeshStandardMaterial({ color: '#8a6a3a', roughness: 0.5, metalness: 0.4 }), dx, 1.17, -2.02);
    m(new THREE.CapsuleGeometry(0.13, 0.4, 4, 10).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#7a2f2a', roughness: 0.8 }), 0.48, 1.13, -2.0);
    this.roofBox.push(m(new THREE.BoxGeometry(0.93, 0.02, 0.06), chrome, 0, 1.8, -0.95));
    const box = m(new THREE.SphereGeometry(1, 24, 12).scale(0.46, 0.17, 0.85), new THREE.MeshPhysicalMaterial({ color: '#16171a', roughness: 0.35, clearcoat: 0.6 }), 0, 1.82, -0.95);
    box.scale.set(1, 1, 1); this.roofBox.push(box);
  }

  private coded: THREE.Object3D[] = [];
  private roofBox: THREE.Object3D[] = [];
  private mats: Record<string, THREE.Material> = {};

  /** Swap the coded body for the Blender model (car_body, car_door, wheel nodes laid out in this car's own space). */
  useModel(scene: THREE.Object3D): void {
    const bodyN = scene.getObjectByName('car_body'), doorN = scene.getObjectByName('car_door'), wheelN = scene.getObjectByName('wheel');
    if (!bodyN || !doorN || !wheelN) return;
    const plates: Record<string, THREE.Texture> = { plate_f: DRAWN.sign(['R4V 3N'], '#f6f3e6', '#151515', 512, 128), plate_r: DRAWN.sign(['R4V 3N'], '#f2c93a', '#151515', 512, 128) };
    const dress = (root: THREE.Object3D) => root.traverse(o => {
      const me = o as THREE.Mesh; if (!me.isMesh) return;
      me.castShadow = true; me.receiveShadow = true;
      const name = (me.material as THREE.Material).name;
      if (plates[name]) {
        // the plates come without UVs: lay the sign texture across the plate's own box
        const g = me.geometry; g.computeBoundingBox(); const bb = g.boundingBox!, pos = g.attributes.position, uv = new Float32Array(pos.count * 2);
        for (let i = 0; i < pos.count; i++) {
          const u = (pos.getX(i) - bb.min.x) / (bb.max.x - bb.min.x), v = (pos.getY(i) - bb.min.y) / (bb.max.y - bb.min.y);
          uv[i * 2] = name === 'plate_r' ? 1 - u : u; uv[i * 2 + 1] = v;
        }
        g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        me.material = new THREE.MeshStandardMaterial({ map: plates[name], roughness: 0.4 });
      } else if (this.mats[name]) me.material = this.mats[name];
      if (name === 'glass') { me.castShadow = false; me.renderOrder = 2; }
    });
    // tinted, reflective glass: the cabin reads as a cabin behind it, not an open frame
    this.mats.glass = new THREE.MeshPhysicalMaterial({ color: '#152027', roughness: 0.04, metalness: 0.35, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide, clearcoat: 1, clearcoatRoughness: 0.03 });
    for (const o of this.coded) o.visible = false;
    dress(bodyN); dress(doorN); dress(wheelN);
    this.body.add(bodyN);
    doorN.position.sub(this.rearDoor.position); this.rearDoor.add(doorN);
    for (const g of this.wheels) {
      const w = wheelN.clone(); w.position.set(0, 0, 0);
      if (g.position.x < 0) w.scale.x = -1;     // the model's outer face is towards +X
      g.add(w);
    }
    // the roof box sits on the new rails
    for (const o of this.roofBox) o.position.y -= 0.03;
  }

  /** Put the car on a curve at a distance (metres) from its start. Returns false once past the end. */
  follow(curve: THREE.CatmullRomCurve3, d: number, dt: number): boolean {
    // fine arc-length table, so equal steps along the drive are equal steps on screen
    if (curve.arcLengthDivisions < 2000) { curve.arcLengthDivisions = 2000; curve.updateArcLengths(); }
    const len = curve.getLength();
    const u = Math.min(1, Math.max(0, d / len));
    const p = curve.getPointAt(u), tg = curve.getTangentAt(u);
    const before = this.root.position.clone();
    this.root.position.copy(p);
    this.root.rotation.y = Math.atan2(tg.x, tg.z);
    const moved = before.distanceTo(p);
    this.spin(moved, dt);
    return u < 1;
  }

  spin(moved: number, dt: number): void {
    this.dist += moved;
    for (const w of this.wheels) w.rotation.x = this.dist / 0.34;
    const sp = dt > 0 ? moved / dt : 0;
    const prev = this.speed;
    this.speed += (sp - this.speed) * Math.min(1, dt * 3);
    // a well-sprung estate: a slow, gentle float on its springs, and a soft nose-dip when braking
    const k = Math.min(1, this.speed / 4);
    this.bounce += dt;
    this.body.position.y = (Math.sin(this.bounce * 7.0) * 0.0035 + Math.sin(this.bounce * 4.3 + 1.3) * 0.0025) * k;
    const acc = dt > 0 ? (this.speed - prev) / dt : 0;
    this.pitch += (Math.max(-0.018, Math.min(0.018, -acc * 0.006)) - this.pitch) * Math.min(1, dt * 2.5);
    this.body.rotation.x = this.pitch;
  }

  /** World position of a seat (for placing characters). */
  seatWorld(which: keyof Car['seats'], out = new THREE.Vector3()): THREE.Vector3 { return this.body.localToWorld(out.copy(this.seats[which])); }
}
