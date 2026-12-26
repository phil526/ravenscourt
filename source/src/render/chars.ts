// The cast, built in code: soft rounded bodies with big heads and big glossy eyes in the style of the Nano Banana
// character sheets (concept/05-new-pupils-cute-3d.jpg). Every character is a small rig of joints (hips, spine, neck,
// head, shoulders, elbows, hips, knees) animated by hand each frame: walk and run cycles, idle breathing, arm poses for
// acting (wave, steeple, pin to the wall...), sitting, looking at things, blinking, talking and facial expressions.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mouthTexture, cheekTexture, type Mouth } from './mouths';

export type Kind = 'kid' | 'teen' | 'adult' | 'tall' | 'stout';
export type Hair = 'twists' | 'puffs' | 'messy' | 'swept' | 'buzz' | 'ponytail' | 'gelled' | 'slick' | 'bun' | 'bald' | 'braids' | 'short' | 'waves';
export type Outfit = 'blazer' | 'head' | 'tweed' | 'matron' | 'cardigan' | 'dadjumper';
export type Lower = 'trousers' | 'skirt' | 'dress' | 'jeans';

export interface Spec {
  id: string;
  name: string;
  kind: Kind;
  build?: number;            // width multiplier (Hugo is big, the Headmaster is thin)
  skin: string;
  hair: string;
  hairStyle: Hair;
  eyes: string;
  outfit: Outfit;
  lower: Lower;
  legs?: string;             // tights colour under a skirt
  bag?: string;              // rucksack colour
  freckles?: boolean;
  glasses?: 'round' | 'wire';
  plaster?: boolean;
  prefect?: boolean;
  blush?: string;
  bobbles?: string;          // hair ties
  moustache?: boolean;
  faceLong?: number;         // stretches the head (the Headmaster's long face)
  trouser?: string;
  scale?: number;
  model?: string;            // a background pupil: borrow this 3D model
  tint?: string;             // ...tinted a little so they don't all look alike
}

interface Prop { headR: number; neck: number; torso: number; thigh: number; shin: number; shoulder: number; armUp: number; armLo: number; limbR: number; torsoW: number; hipW: number; handR: number; foot: number }

const PROPS: Record<Kind, Prop> = {
  kid: { headR: 0.178, neck: 0.03, torso: 0.3, thigh: 0.27, shin: 0.26, shoulder: 0.135, armUp: 0.19, armLo: 0.17, limbR: 0.042, torsoW: 0.148, hipW: 0.066, handR: 0.05, foot: 0.17 },
  teen: { headR: 0.165, neck: 0.05, torso: 0.4, thigh: 0.37, shin: 0.36, shoulder: 0.165, armUp: 0.25, armLo: 0.23, limbR: 0.046, torsoW: 0.168, hipW: 0.085, handR: 0.052, foot: 0.2 },
  adult: { headR: 0.158, neck: 0.06, torso: 0.46, thigh: 0.42, shin: 0.4, shoulder: 0.18, armUp: 0.28, armLo: 0.26, limbR: 0.05, torsoW: 0.18, hipW: 0.09, handR: 0.054, foot: 0.22 },
  tall: { headR: 0.145, neck: 0.11, torso: 0.56, thigh: 0.5, shin: 0.5, shoulder: 0.18, armUp: 0.33, armLo: 0.31, limbR: 0.045, torsoW: 0.16, hipW: 0.08, handR: 0.05, foot: 0.24 },
  stout: { headR: 0.156, neck: 0.05, torso: 0.42, thigh: 0.33, shin: 0.32, shoulder: 0.2, armUp: 0.25, armLo: 0.23, limbR: 0.058, torsoW: 0.2, hipW: 0.1, handR: 0.054, foot: 0.2 },
};

// ------------------------------------------------------------------------------------------------ materials
const matCache = new Map<string, THREE.Material>();
function mat(color: string, rough = 0.7, extra: Partial<THREE.MeshStandardMaterialParameters> = {}): THREE.MeshStandardMaterial {
  const key = color + rough + JSON.stringify(extra);
  let m = matCache.get(key) as THREE.MeshStandardMaterial | undefined;
  if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra }); matCache.set(key, m); }
  return m;
}
function skinMat(color: string): THREE.MeshStandardMaterial {
  // a touch of warm emissive stands in for light passing through skin, so faces never go grey in shadow
  const c = new THREE.Color(color);
  return mat(color, 0.6, { emissive: c.clone().multiplyScalar(0.12) });
}

function noise3(x: number, y: number, z: number): number {
  return Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 0.5 + Math.sin(x * 4.1 + y * 3.7 + z * 5.3) * 0.5;
}

function mesh(geo: THREE.BufferGeometry, m: THREE.Material, cast = true): THREE.Mesh {
  const o = new THREE.Mesh(geo, m);
  o.castShadow = cast; o.receiveShadow = true;
  return o;
}

/** A capsule from a joint downwards (the limb hangs along -Y from its parent's origin). */
function limb(len: number, r0: number, r1: number, m: THREE.Material): THREE.Mesh {
  const g = new THREE.CylinderGeometry(r1, r0, len, 14, 1);
  g.translate(0, -len / 2, 0);
  const cap = new THREE.SphereGeometry(r0, 20, 14); // the rounded joint at the top
  const o = mesh(g, m);
  o.add(mesh(cap, m));
  return o;
}

// ------------------------------------------------------------------------------------------------ painted torsos
// Lathe UVs run round the body (u) with the front at u = 0.5 and from the waist (v = 0) to the neck (v = 1).
const torsoCache = new Map<string, THREE.CanvasTexture>();
function torsoTexture(outfit: Outfit, prefect: boolean): THREE.CanvasTexture {
  const key = outfit + prefect;
  const hit = torsoCache.get(key); if (hit) return hit;
  const W = 1024, H = 512;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const cx = W / 2;
  const cloth = (col: string, grain = 0.06) => {
    g.fillStyle = col; g.fillRect(0, 0, W, H);
    // woven texture: fine noise so the cloth isn't plastic
    const img = g.getImageData(0, 0, W, H), d = img.data;
    for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 255 * grain; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    g.putImageData(img, 0, 0);
  };
  const vee = (topW: number, bottomY: number, col: string) => {
    g.fillStyle = col; g.beginPath(); g.moveTo(cx - topW, 0); g.lineTo(cx + topW, 0); g.lineTo(cx, bottomY); g.closePath(); g.fill();
  };
  const tie = (col: string, stripe: string | null, endY: number) => {
    g.fillStyle = col;
    g.beginPath(); g.moveTo(cx - 13, 0); g.lineTo(cx + 13, 0); g.lineTo(cx + 22, endY - 24); g.lineTo(cx, endY); g.lineTo(cx - 22, endY - 24); g.closePath(); g.fill();
    if (stripe) {
      g.save(); g.clip(); g.strokeStyle = stripe; g.lineWidth = 7;
      for (let y = -40; y < endY + 40; y += 26) { g.beginPath(); g.moveTo(cx - 40, y); g.lineTo(cx + 40, y + 34); g.stroke(); }
      g.restore();
    }
    g.fillStyle = col; g.beginPath(); g.ellipse(cx, 8, 15, 11, 0, 0, Math.PI * 2); g.fill(); // knot
  };
  const buttons = (col: string, xs: number[], ys: number[]) => { g.fillStyle = col; for (const x of xs) for (const y of ys) { g.beginPath(); g.arc(cx + x, y, 7, 0, Math.PI * 2); g.fill(); } };
  const lapelEdge = (col: string, topW: number, bottomY: number) => {
    g.strokeStyle = col; g.lineWidth = 5;
    g.beginPath(); g.moveTo(cx - topW - 18, 0); g.lineTo(cx, bottomY + 26); g.lineTo(cx + topW + 18, 0); g.stroke();
  };
  if (outfit === 'blazer') {
    cloth('#1f2d52', 0.05);
    vee(128, 330, '#8b9099');            // grey jumper
    vee(70, 210, '#f6f3ec');             // shirt
    tie('#7c1d2c', '#d4a43a', 250);
    lapelEdge('#162140', 128, 330);
    buttons('#d6ac4c', [0], [360, 430]);
    // crest on the wearer's left breast
    g.fillStyle = '#d6ac4c';
    g.beginPath(); g.moveTo(cx + 150, 150); g.lineTo(cx + 196, 150); g.lineTo(cx + 196, 182); g.quadraticCurveTo(cx + 173, 214, cx + 150, 182); g.closePath(); g.fill();
    g.fillStyle = '#1f2d52'; g.beginPath(); g.arc(cx + 173, 172, 9, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#162140'; g.lineWidth = 4; g.strokeRect(cx + 130, 300, 80, 6); g.strokeRect(cx - 210, 300, 80, 6); // pocket flaps
    if (prefect) { g.fillStyle = '#e8c35a'; g.beginPath(); g.arc(cx - 168, 120, 16, 0, Math.PI * 2); g.fill(); g.fillStyle = '#7c1d2c'; g.beginPath(); g.arc(cx - 168, 120, 7, 0, Math.PI * 2); g.fill(); }
  } else if (outfit === 'head') {
    cloth('#1c2236', 0.04);
    g.strokeStyle = 'rgba(200,205,220,0.35)'; g.lineWidth = 2;
    for (let x = 6; x < W; x += 22) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } // pinstripes
    vee(90, 230, '#f8f6f0');
    tie('#14182a', null, 230);
    lapelEdge('#0f1424', 90, 210);
    buttons('#2a3048', [-46, 46], [300, 370, 440]);
    g.fillStyle = '#f2efe6'; g.beginPath(); g.moveTo(cx + 150, 170); g.lineTo(cx + 196, 166); g.lineTo(cx + 186, 188); g.lineTo(cx + 154, 190); g.closePath(); g.fill(); // pocket square
    g.strokeStyle = '#d9b14a'; g.lineWidth = 4; g.beginPath(); g.moveTo(cx - 46, 330); g.quadraticCurveTo(cx - 90, 380, cx - 150, 340); g.stroke(); // watch chain
  } else if (outfit === 'tweed') {
    cloth('#6d4c30', 0.16);
    g.strokeStyle = 'rgba(40,24,10,0.25)'; g.lineWidth = 2;
    for (let y = 0; y < H; y += 12) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    for (let x = 0; x < W; x += 12) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
    vee(150, 420, '#c9992e');            // mustard waistcoat
    buttons('#5b3f1c', [0], [300, 350, 400]);
    vee(70, 200, '#efe8d8');
    tie('#4a2a18', null, 230);
    lapelEdge('#4a321e', 150, 420);
  } else if (outfit === 'matron') {
    cloth('#26386a', 0.04);
    g.fillStyle = '#fbfaf6'; g.fillRect(cx - 120, 150, 240, H - 150);    // apron bib
    g.fillRect(cx - 150, 120, 26, H); g.fillRect(cx + 124, 120, 26, H);  // straps
    vee(80, 120, '#fbfaf6');
    g.fillStyle = '#c0c4cc'; g.beginPath(); g.arc(cx + 70, 200, 16, 0, Math.PI * 2); g.fill(); // fob watch
    g.fillStyle = '#fbfaf6'; g.fillRect(cx - 150, 0, 300, 26); // collar
  } else if (outfit === 'cardigan') {
    cloth('#c9b08c', 0.1);
    vee(110, 380, '#a8526a');
    buttons('#6b5236', [-100, 100], [260, 330, 400]);
  } else {
    cloth('#5a6b4e', 0.12);
    g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 3;
    for (let y = 0; y < H; y += 10) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }  // knit rows
    vee(60, 70, '#cfd8e6');
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  torsoCache.set(key, t);
  return t;
}

function skirtTexture(col: string, pleats: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 512; c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = col; g.fillRect(0, 0, 512, 64);
  if (pleats) for (let x = 0; x < 512; x += 16) { g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(x, 0, 4, 64); g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(x + 4, 0, 4, 64); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping;
  return t;
}

function lathe(points: [number, number][], segs = 28, phiStart = Math.PI, phiLen = Math.PI * 2): THREE.LatheGeometry {
  return new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segs, phiStart, phiLen);
}

// ------------------------------------------------------------------------------------------------ expressions
export type Expr = 'neutral' | 'happy' | 'grin' | 'nervous' | 'scared' | 'sad' | 'angry' | 'smug' | 'sneer' | 'surprised' | 'fake' | 'cold' | 'determined' | 'bored' | 'disdain' | 'kind' | 'wince';
interface ExprDef { raise: [number, number]; angle: [number, number]; mouth: Mouth; open: number; look?: [number, number] }
const EXPRS: Record<Expr, ExprDef> = {
  neutral: { raise: [0, 0], angle: [0, 0], mouth: 'flat', open: 1 },
  happy: { raise: [0.01, 0.01], angle: [0.05, 0.05], mouth: 'smile', open: 1 },
  grin: { raise: [0.015, 0.015], angle: [0.08, 0.08], mouth: 'grin', open: 0.92 },
  fake: { raise: [0.02, 0.02], angle: [0.0, 0.0], mouth: 'bigGrin', open: 0.75 },
  kind: { raise: [0.012, 0.012], angle: [0.18, 0.18], mouth: 'smile', open: 0.85 },
  nervous: { raise: [0.012, 0.012], angle: [0.3, 0.3], mouth: 'worried', open: 1 },
  scared: { raise: [0.022, 0.022], angle: [0.35, 0.35], mouth: 'gasp', open: 1.12 },
  wince: { raise: [-0.005, -0.005], angle: [0.3, 0.3], mouth: 'teeth', open: 0.35 },
  sad: { raise: [0.006, 0.006], angle: [0.32, 0.32], mouth: 'frown', open: 0.85 },
  angry: { raise: [-0.012, -0.012], angle: [-0.35, -0.35], mouth: 'frown', open: 0.8 },
  determined: { raise: [-0.006, -0.006], angle: [-0.22, -0.22], mouth: 'flat', open: 0.9 },
  smug: { raise: [0.004, 0.022], angle: [-0.05, 0.1], mouth: 'smirk', open: 0.62 },
  sneer: { raise: [-0.01, 0.006], angle: [-0.3, -0.1], mouth: 'sneer', open: 0.66 },
  cold: { raise: [-0.006, -0.006], angle: [-0.12, -0.12], mouth: 'flat', open: 0.6 },
  disdain: { raise: [0.0, 0.03], angle: [-0.08, 0.14], mouth: 'smirk', open: 0.55 },
  surprised: { raise: [0.03, 0.03], angle: [0.12, 0.12], mouth: 'o', open: 1.15 },
  bored: { raise: [-0.004, -0.004], angle: [0.05, 0.05], mouth: 'flat', open: 0.5 },
};

// ------------------------------------------------------------------------------------------------ arm poses
// Each pose sets the shoulder (x forward-back, y twist, z out to the side) and elbow bend for both arms. Left arm is
// the character's left (+X). Negative x swings an arm forwards; negative elbow x bends the forearm forwards.
interface Arm { x: number; y: number; z: number; e: number }
export type Pose = 'none' | 'idle' | 'clutch' | 'wave' | 'point' | 'steeple' | 'cross' | 'hips' | 'phone' | 'grab' | 'pin' | 'shove' | 'hug' | 'shrug' | 'behind' | 'write' | 'defend' | 'lapel' | 'clipboard' | 'hold' | 'present' | 'reach' | 'pocket' | 'wag' | 'push';
const P0: Arm = { x: 0.05, y: 0, z: 0.1, e: -0.15 };
const POSES: Record<Pose, [Arm, Arm]> = {
  none: [P0, P0],
  idle: [P0, P0],
  clutch: [{ x: -0.15, y: -0.3, z: 0.22, e: -2.15 }, { x: -0.15, y: 0.3, z: 0.22, e: -2.15 }],
  // upper arm out to the side, forearm straight up, palm facing out towards whoever is being waved at
  wave: [P0, { x: -1.423, y: 0.074, z: 1.267, e: -1.6 }],
  point: [P0, { x: -1.45, y: 0, z: 0.12, e: -0.05 }],
  steeple: [{ x: -0.7, y: -0.55, z: 0.32, e: -1.55 }, { x: -0.7, y: 0.55, z: 0.32, e: -1.55 }],
  cross: [{ x: -0.5, y: -0.95, z: 0.3, e: -2.1 }, { x: -0.62, y: 0.95, z: 0.3, e: -2.0 }],
  hips: [{ x: 0.25, y: 1.25, z: 0.62, e: -1.5 }, { x: 0.25, y: -1.25, z: 0.62, e: -1.5 }],
  phone: [P0, { x: -1.05, y: 0.35, z: 0.25, e: -1.75 }],
  grab: [P0, { x: -1.3, y: 0.15, z: 0.15, e: -0.35 }],
  pin: [P0, { x: -1.12, y: 0.12, z: 0.1, e: -0.12 }],
  shove: [{ x: -1.35, y: -0.25, z: 0.1, e: -0.2 }, { x: -1.35, y: 0.25, z: 0.1, e: -0.2 }],
  push: [{ x: -1.2, y: -0.2, z: 0.15, e: -0.55 }, { x: -1.2, y: 0.2, z: 0.15, e: -0.55 }],
  hug: [{ x: -1.15, y: -0.9, z: 0.2, e: -1.0 }, { x: -1.15, y: 0.9, z: 0.2, e: -1.0 }],
  shrug: [{ x: -0.2, y: -0.4, z: 0.45, e: -1.5 }, { x: -0.2, y: 0.4, z: 0.45, e: -1.5 }],
  behind: [{ x: 0.42, y: 0.35, z: 0.2, e: -1.25 }, { x: 0.42, y: -0.35, z: 0.2, e: -1.25 }],
  write: [{ x: -0.75, y: -0.45, z: 0.3, e: -1.35 }, { x: -0.85, y: 0.35, z: 0.25, e: -1.25 }],
  defend: [{ x: -0.85, y: -0.5, z: 0.3, e: -2.3 }, { x: -0.95, y: 0.5, z: 0.3, e: -2.3 }],
  lapel: [P0, { x: -0.35, y: 0.6, z: 0.18, e: -2.35 }],
  clipboard: [{ x: -0.5, y: -0.6, z: 0.2, e: -1.65 }, P0],
  hold: [{ x: -0.6, y: -0.5, z: 0.2, e: -1.2 }, { x: -0.6, y: 0.5, z: 0.2, e: -1.2 }],
  present: [{ x: -0.6, y: 0, z: 0.6, e: -0.5 }, { x: -0.6, y: 0, z: 0.6, e: -0.5 }],
  reach: [P0, { x: -1.1, y: 0.1, z: 0.25, e: -0.4 }],
  pocket: [{ x: 0.2, y: 0.2, z: 0.18, e: -0.7 }, { x: 0.2, y: -0.2, z: 0.18, e: -0.7 }],
  wag: [P0, { x: -0.9, y: 0.3, z: 0.25, e: -1.9 }],
};

const tmpV = new THREE.Vector3();
const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
const tmpM = new THREE.Matrix4();

export class Character {
  readonly spec: Spec;
  readonly root = new THREE.Group();
  readonly p: Prop;
  readonly height: number;
  readonly hips = new THREE.Group();
  readonly spine = new THREE.Group();
  readonly neck = new THREE.Group();
  readonly head = new THREE.Group();
  readonly sh: [THREE.Group, THREE.Group] = [new THREE.Group(), new THREE.Group()];
  readonly el: [THREE.Group, THREE.Group] = [new THREE.Group(), new THREE.Group()];
  readonly hands: [THREE.Group, THREE.Group] = [new THREE.Group(), new THREE.Group()];
  readonly hip: [THREE.Group, THREE.Group] = [new THREE.Group(), new THREE.Group()];
  readonly kn: [THREE.Group, THREE.Group] = [new THREE.Group(), new THREE.Group()];
  private eyes: THREE.Group[] = [];
  private irises: THREE.Group[] = [];
  private brows: THREE.Group[] = [];
  private mouthMat!: THREE.MeshBasicMaterial;
  private gown: THREE.Mesh | null = null;
  bag: THREE.Group | null = null;
  phone: THREE.Mesh | null = null;
  readonly hipY: number;

  // animation state
  speed = 0;                 // m/s along the ground, drives the walk/run cycle
  private phase = 0;
  private t = Math.random() * 10;
  pose: Pose = 'idle';
  private poseW = 0;          // blend into the pose (0 = walk/idle arms)
  private armNow: [Arm, Arm] = [{ ...P0 }, { ...P0 }];
  expr: Expr = 'neutral';
  private exprNow: ExprDef = { ...EXPRS.neutral, raise: [0, 0], angle: [0, 0] };
  talking = false;
  private talkT = 0;
  private mouthShown: Mouth | '' = '';
  private blinkIn = 2;
  private blinkT = 0;
  lookTarget: THREE.Vector3 | null = null;
  private lookNow = { yaw: 0, pitch: 0 };
  gaze: [number, number] = [0, 0];
  sitting = 0;               // 0..1
  sitH = 0.45;
  lean = 0;                  // body lean forward (x) for acting
  private climb = 0; private plantY = [NaN, NaN]; private ikOff = [0, 0]; private hipDrop = 0;
  twist = 0;                 // body yaw for acting
  headTilt = 0;
  sitNow = 0;
  /** A motion-capture move held on a real 3D model (loops until cleared), e.g. 'guard'. Rig-only figures ignore it. */
  move: string | null = null;
  /** A one-off motion-capture move (a punch, taking a hit); n changes each time so the same move can repeat. */
  once: { name: string; n: number } | null = null;
  private onceN = 0;
  playOnce(name: string): void { this.once = { name, n: ++this.onceN }; }
  /** How far the arms are in an acting pose (0 = free to swing) */
  get poseWeight(): number { return this.poseW; }
  /** -0.4..0.6 when going down or up steps */
  get climbing(): number { return this.climb; }
  /** extra wiggle for waving */
  waving = false;
  stomp = 0;
  /** heading the body turns to smoothly (radians, 0 faces +Z) */
  heading = 0;
  turnRate = 9;
  onStep: ((foot: number) => void) | null = null;
  private lastStep = 0;

  constructor(spec: Spec) {
    this.spec = spec;
    const p = this.p = { ...PROPS[spec.kind] };
    const b = spec.build ?? 1;
    p.torsoW *= b; p.limbR *= Math.sqrt(b); p.hipW *= b; p.shoulder *= (0.7 + 0.3 * b);
    const footH = 0.055;
    this.hipY = p.thigh + p.shin + footH;
    const R = p.headR;
    const long = spec.faceLong ?? 1;
    this.height = (this.hipY + p.torso + p.neck + R * 2 * long) * (spec.scale ?? 1);

    const skin = skinMat(spec.skin);
    const hairM = mat(spec.hair, 0.55);

    this.root.add(this.hips);
    if (spec.scale) this.root.scale.setScalar(spec.scale);
    this.hips.position.y = this.hipY;
    this.hips.add(this.spine);

    // ---------------------------------------------------------------- torso (painted lathe)
    const tw = p.torsoW, T = p.torso;
    const torsoPts: [number, number][] = [[tw * 0.92, -0.04], [tw * 0.98, T * 0.18], [tw * 1.02, T * 0.55], [tw * 1.0, T * 0.8], [tw * 0.86, T * 0.93], [tw * 0.55, T * 0.99], [p.limbR * 0.9, T * 1.01]];
    const tg = lathe(torsoPts, 32);
    tg.scale(1, 1, spec.outfit === 'matron' ? 0.82 : 0.74);
    const torsoM = mat('#ffffff', 0.78, { map: torsoTexture(spec.outfit, !!spec.prefect) });
    const torso = mesh(tg, torsoM);
    this.spine.add(torso);
    // jacket skirt below the waist (blazers, suits, tweed)
    const jacketCol: Partial<Record<Outfit, string>> = { blazer: '#1f2d52', head: '#1c2236', tweed: '#6d4c30', cardigan: '#c9b08c' };
    if (jacketCol[spec.outfit]) {
      const jg = lathe([[tw * 0.93, 0.0], [tw * 0.97, -0.05], [tw * 1.0, -0.09 - T * 0.06]], 32, 0.22, Math.PI * 2 - 0.44);
      jg.scale(1, 1, 0.76);
      const jm = mat(jacketCol[spec.outfit]!, 0.8, { side: THREE.DoubleSide });
      this.spine.add(mesh(jg, jm));
    }

    // ---------------------------------------------------------------- pelvis + lower body
    const lowerCol = spec.trouser ?? ({ blazer: '#5a5e66', head: '#1c2236', tweed: '#5d4630', matron: '#26386a', cardigan: '#3f4f73', dadjumper: '#3b3f4a' } as Record<Outfit, string>)[spec.outfit];
    const pelvis = mesh(new THREE.SphereGeometry(tw * 0.92, 20, 12), mat(lowerCol, 0.8));
    pelvis.scale.set(1, 0.55, 0.74); pelvis.position.y = -0.02;
    this.hips.add(pelvis);
    if (spec.lower === 'skirt' || spec.lower === 'dress') {
      const len = spec.lower === 'dress' ? (p.thigh + p.shin) * 0.82 : p.thigh * 0.95;
      const sg = lathe([[tw * 0.9, 0.02], [tw * 1.05, -len * 0.3], [tw * 1.35, -len]], 40, Math.PI, Math.PI * 2);
      sg.scale(1, 1, 0.82);
      const col = spec.lower === 'dress' ? lowerCol : '#5d6068';
      const sm = mat('#ffffff', 0.85, { map: skirtTexture(col, spec.lower === 'skirt'), side: THREE.DoubleSide });
      this.hips.add(mesh(sg, sm));
    }

    // ---------------------------------------------------------------- legs
    const legCol = spec.lower === 'skirt' || spec.lower === 'dress' ? (spec.legs ?? spec.skin) : lowerCol;
    const legM = spec.lower === 'skirt' || spec.lower === 'dress' ? (spec.legs ? mat(spec.legs, 0.6) : skin) : mat(legCol, 0.82);
    const shoeM = mat('#141418', 0.28, { metalness: 0.1 });
    for (let s = 0; s < 2; s++) {
      const side = s === 0 ? 1 : -1;
      const hip = this.hip[s], kn = this.kn[s];
      hip.position.set(side * p.hipW, -0.03, 0);
      this.hips.add(hip);
      const lr = p.limbR * (spec.lower === 'trousers' || spec.lower === 'jeans' ? 1.12 : 0.92);
      hip.add(limb(p.thigh, lr * 1.08, lr, legM));
      kn.position.y = -p.thigh; hip.add(kn);
      kn.add(limb(p.shin, lr, lr * 0.85, legM));
      const foot = new THREE.Group(); foot.position.y = -p.shin; kn.add(foot);
      const shoe = mesh(new RoundedBoxGeometry(p.limbR * 2.1, footH * 1.5, p.foot, 3, footH * 0.7), shoeM);
      shoe.position.set(0, -footH * 0.4, p.foot * 0.28);
      foot.add(shoe);
    }

    // ---------------------------------------------------------------- arms
    const sleeveCol = ({ blazer: '#1f2d52', head: '#1c2236', tweed: '#6d4c30', matron: '#26386a', cardigan: '#c9b08c', dadjumper: '#5a6b4e' } as Record<Outfit, string>)[spec.outfit];
    const sleeveM = mat(sleeveCol, 0.8);
    const cuffM = mat(spec.outfit === 'matron' ? '#fbfaf6' : spec.outfit === 'dadjumper' ? '#cfd8e6' : '#f4f1ea', 0.7);
    for (let s = 0; s < 2; s++) {
      const side = s === 0 ? 1 : -1;
      const sh = this.sh[s], el = this.el[s], hand = this.hands[s];
      sh.position.set(side * p.shoulder, T * 0.84, 0);
      this.spine.add(sh);
      const ar = p.limbR * 1.02;
      sh.add(limb(p.armUp, ar * 1.05, ar, sleeveM));
      el.position.y = -p.armUp; sh.add(el);
      el.add(limb(p.armLo, ar, ar * 0.95, sleeveM));
      const cuff = mesh(new THREE.CylinderGeometry(ar * 0.9, ar * 0.9, 0.022, 14), cuffM);
      cuff.position.y = -p.armLo + 0.004; el.add(cuff);
      hand.position.y = -p.armLo - p.handR * 0.7; el.add(hand);
      const palm = mesh(new THREE.SphereGeometry(p.handR, 14, 10), skin);
      palm.scale.set(0.9, 1.1, 0.7); hand.add(palm);
      const thumb = mesh(new THREE.SphereGeometry(p.handR * 0.42, 10, 8), skin);
      thumb.position.set(-side * p.handR * 0.2, p.handR * 0.2, p.handR * 0.62); hand.add(thumb);
      if (spec.plaster && s === 1) {
        const pl = mesh(new THREE.BoxGeometry(p.handR * 0.9, p.handR * 0.35, p.handR * 0.05), mat('#e8b98f', 0.7));
        pl.position.set(0, -p.handR * 0.25, p.handR * 0.7); pl.rotation.z = 0.3; hand.add(pl);
      }
    }

    // gown (the Headmaster): open at the front, from the shoulders to below the knee, plus wide sleeves
    if (spec.outfit === 'head') {
      const gm = mat('#121216', 0.9, { side: THREE.DoubleSide });
      const L = T + p.thigh + p.shin * 0.5;
      const gg = lathe([[p.limbR, T * 1.0], [p.shoulder * 1.05, T * 0.94], [p.shoulder * 1.25, T * 0.6], [p.shoulder * 1.35, 0], [p.shoulder * 1.6, T - L]], 32, 0.55, Math.PI * 2 - 1.1);
      gg.scale(1, 1, 0.8);
      this.gown = mesh(gg, gm);
      this.spine.add(this.gown);
      for (let s = 0; s < 2; s++) {
        const sl = mesh(new THREE.CylinderGeometry(p.limbR * 1.4, p.limbR * 3.2, p.armUp * 1.15, 16, 1, true), gm);
        sl.position.y = -p.armUp * 0.55; this.sh[s].add(sl);
      }
    }
    // apron skirt (Matron)
    if (spec.outfit === 'matron') {
      const ag = lathe([[tw * 0.95, 0.0], [tw * 1.15, -0.3], [tw * 1.35, -(p.thigh + p.shin) * 0.7]], 20, -0.75, 1.5);
      ag.scale(1, 1, 0.86);
      const am = mat('#fbfaf6', 0.8, { side: THREE.DoubleSide });
      const apron = mesh(ag, am); apron.position.z = 0.012; this.hips.add(apron);
    }

    // ---------------------------------------------------------------- neck + head
    this.neck.position.y = T * 0.98;
    this.spine.add(this.neck);
    const nk = mesh(new THREE.CylinderGeometry(p.limbR * 1.05, p.limbR * 1.2, p.neck + 0.05, 14), skin);
    nk.position.y = p.neck * 0.5; this.neck.add(nk);
    if (spec.outfit !== 'cardigan') {
      const collar = mesh(new THREE.TorusGeometry(p.limbR * 1.2, 0.01, 8, 20), mat(spec.outfit === 'matron' ? '#fbfaf6' : '#f6f3ec', 0.7));
      collar.rotation.x = Math.PI / 2; collar.position.y = 0.012; this.neck.add(collar);
    }
    this.head.position.y = p.neck + R * 0.92;
    this.neck.add(this.head);
    const headGeo = new THREE.SphereGeometry(R, 40, 28);
    headGeo.scale(1, 1.02 * long, 0.97);
    // a fuller lower face for the kids: cheeks push out a little
    const shapeFace = (geo: THREE.BufferGeometry, r: number) => {
      const pos = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        if (z > 0 && y < 0) { const k = (z / r) * (-y / r) * (spec.kind === 'kid' ? 0.12 : 0.06); pos.setX(i, x * (1 + k * 0.6)); pos.setZ(i, z * (1 + k * 0.4)); }
        if (long > 1.05 && y < 0) pos.setX(i, pos.getX(i) * (1 - (-y / (r * long)) * 0.18)); // narrow long chin
      }
      geo.computeVertexNormals();
    };
    shapeFace(headGeo, R);
    this.head.add(mesh(headGeo, skin));
    // ears
    for (const side of [1, -1]) {
      const ear = mesh(new THREE.SphereGeometry(R * 0.24, 12, 10), skin);
      ear.scale.set(0.55, 1, 0.8); ear.position.set(side * R * 0.97, -R * 0.06, -R * 0.02); this.head.add(ear);
    }
    // nose
    const nose = mesh(new THREE.SphereGeometry(R * (spec.kind === 'kid' ? 0.11 : spec.kind === 'tall' ? 0.15 : 0.13), 12, 10), skin);
    nose.scale.set(1, long > 1.05 ? 1.6 : 1, 1.1);
    nose.position.set(0, -R * 0.12 * long, R * 0.98); this.head.add(nose);

    // face decals: cheeks/freckles and the mouth
    const decal = (r: number, phiW: number, th0: number, thL: number, m: THREE.Material) => {
      const g = new THREE.SphereGeometry(r, 24, 12, Math.PI / 2 - phiW / 2, phiW, th0, thL);
      g.scale(1, 1.02 * long, 0.97);
      shapeFace(g, r);
      const o = new THREE.Mesh(g, m); o.renderOrder = 2; return o;
    };
    const cheekM = new THREE.MeshBasicMaterial({ map: cheekTexture(spec.blush ?? 'rgba(255,110,110,0.32)', !!spec.freckles, spec.id.length * 999 + 7), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    // MeshBasic ignores light, so cheeks are drawn faintly and multiplied: use a lit material instead for shading
    const cheekLit = new THREE.MeshStandardMaterial({ map: cheekM.map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, roughness: 0.7 });
    this.head.add(decal(R * 1.004, 1.7, Math.PI * 0.42, Math.PI * 0.3, cheekLit));
    this.mouthMat = new THREE.MeshBasicMaterial({ map: mouthTexture('flat'), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
    const mouthMesh = decal(R * 1.006, spec.kind === 'kid' ? 1.3 : 1.1, Math.PI * (0.6 + (long - 1) * 0.12), Math.PI * 0.17, this.mouthMat);
    this.head.add(mouthMesh);

    // eyes
    const kidEye = spec.kind === 'kid';
    const eR = R * (kidEye ? 0.3 : spec.kind === 'teen' ? 0.26 : 0.21);
    const eyeYaw = kidEye ? 0.39 : 0.35;
    const eyePitch = kidEye ? -0.04 : 0.06;
    const whiteM = new THREE.MeshStandardMaterial({ color: '#fbfbf7', roughness: 0.18 });
    const irisM = new THREE.MeshStandardMaterial({ color: spec.eyes, roughness: 0.25 });
    const pupilM = new THREE.MeshStandardMaterial({ color: '#0b0908', roughness: 0.15 });
    const shineM = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    for (const side of [1, -1]) {
      const pivot = new THREE.Group();
      const dir = new THREE.Vector3(Math.sin(side * eyeYaw), Math.sin(eyePitch) * long, Math.cos(side * eyeYaw)).normalize();
      pivot.position.copy(dir).multiplyScalar(R * 0.84);
      pivot.lookAt(pivot.position.clone().multiplyScalar(2));
      this.head.add(pivot);
      const eye = new THREE.Group(); pivot.add(eye);
      const white = mesh(new THREE.SphereGeometry(eR, 24, 18), whiteM, false);
      white.scale.set(0.92, kidEye ? 1.22 : 1.05, 0.6); eye.add(white);
      const iris = new THREE.Group(); eye.add(iris);
      const ir = mesh(new THREE.SphereGeometry(eR * (kidEye ? 0.6 : 0.52), 20, 14), irisM, false);
      ir.scale.set(1, 1.08, 0.35); ir.position.z = eR * 0.42; iris.add(ir);
      const pu = mesh(new THREE.SphereGeometry(eR * (kidEye ? 0.34 : 0.28), 16, 12), pupilM, false);
      pu.scale.set(1, 1.08, 0.3); pu.position.z = eR * 0.5; iris.add(pu);
      const s1 = new THREE.Mesh(new THREE.SphereGeometry(eR * 0.17, 10, 8), shineM); s1.position.set(eR * 0.22, eR * 0.28, eR * 0.6); iris.add(s1);
      const s2 = new THREE.Mesh(new THREE.SphereGeometry(eR * 0.08, 8, 6), shineM); s2.position.set(-eR * 0.18, -eR * 0.2, eR * 0.6); iris.add(s2);
      // upper lid line: a thin dark arc so the eye reads at a distance
      const lid = mesh(new THREE.TorusGeometry(eR * 1.0, eR * 0.08, 6, 20, Math.PI * 0.9), mat('#1a1210', 0.5), false);
      lid.rotation.z = Math.PI * 0.05; lid.position.z = eR * 0.12; lid.scale.set(1, kidEye ? 1.12 : 1, 1); eye.add(lid);
      this.eyes.push(eye); this.irises.push(iris);
      // brow
      const bp = new THREE.Group();
      const bd = new THREE.Vector3(Math.sin(side * (eyeYaw - 0.02)), Math.sin(eyePitch + (kidEye ? 0.36 : 0.33)) * long, Math.cos(side * eyeYaw)).normalize();
      bp.position.copy(bd).multiplyScalar(R * 0.99);
      bp.lookAt(bp.position.clone().multiplyScalar(2));
      this.head.add(bp);
      const brow = new THREE.Group(); bp.add(brow);
      const bw = (spec.kind === 'tall' ? 0.1 : 0.085) * (R / 0.16);
      const bg = new THREE.CapsuleGeometry(R * (spec.outfit === 'tweed' ? 0.07 : 0.05), bw, 4, 8);
      bg.rotateZ(Math.PI / 2);
      const browM = mat(spec.hairStyle === 'bald' ? '#7a6a5a' : spec.hair, 0.6);
      brow.add(mesh(bg, browM, false));
      this.brows.push(brow);
    }
    if (spec.glasses) {
      const gm = mat(spec.glasses === 'wire' ? '#b8a46a' : '#2a2a2e', 0.3, { metalness: 0.6 });
      for (const side of [1, -1]) {
        const ring = mesh(new THREE.TorusGeometry(eR * 1.25, eR * 0.1, 8, 24), gm, false);
        ring.position.set(Math.sin(side * eyeYaw) * R * 1.05, Math.sin(eyePitch) * R * long, Math.cos(eyeYaw) * R * 1.05);
        ring.rotation.y = side * eyeYaw * 0.9;
        this.head.add(ring);
        const arm = mesh(new THREE.CylinderGeometry(eR * 0.07, eR * 0.07, R * 0.9, 6), gm, false);
        arm.rotation.x = Math.PI / 2; arm.position.set(side * R * 0.9, Math.sin(eyePitch) * R * long, R * 0.4); this.head.add(arm);
      }
      const bridge = mesh(new THREE.CylinderGeometry(eR * 0.08, eR * 0.08, R * 0.3, 6), gm, false);
      bridge.rotation.z = Math.PI / 2; bridge.position.set(0, Math.sin(eyePitch) * R * long + eR * 0.3, R * 1.05); this.head.add(bridge);
    }
    if (spec.moustache) {
      const mg = new THREE.CapsuleGeometry(R * 0.08, R * 0.5, 4, 8); mg.rotateZ(Math.PI / 2);
      const m = mesh(mg, mat('#5b4636', 0.7), false); m.position.set(0, -R * 0.33, R * 0.94); m.scale.set(1, 1.2, 0.8); this.head.add(m);
    }

    this.buildHair(spec.hairStyle, R, long, hairM);

    // ---------------------------------------------------------------- rucksack
    if (spec.bag) {
      const bm = mat(spec.bag, 0.75);
      const bag = new THREE.Group();
      const body = mesh(new RoundedBoxGeometry(tw * 1.55, T * 0.85, tw * 0.75, 4, 0.05), bm);
      body.position.set(0, T * 0.5, -tw * 1.05);
      bag.add(body);
      const pocket = mesh(new RoundedBoxGeometry(tw * 1.1, T * 0.35, tw * 0.3, 3, 0.03), mat(new THREE.Color(spec.bag).multiplyScalar(0.8).getStyle(), 0.8));
      pocket.position.set(0, T * 0.3, -tw * 1.45); bag.add(pocket);
      const flap = mesh(new RoundedBoxGeometry(tw * 1.5, T * 0.12, tw * 0.8, 3, 0.03), mat(new THREE.Color(spec.bag).multiplyScalar(0.85).getStyle(), 0.8));
      flap.position.set(0, T * 0.9, -tw * 1.05); bag.add(flap);
      // straps over the shoulders, down the chest to the armpits
      const strapM = mat(new THREE.Color(spec.bag).multiplyScalar(0.7).getStyle(), 0.7);
      for (const side of [1, -1]) {
        const x = side * tw * 0.5;
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(x * 0.8, T * 0.85, -tw * 0.75), new THREE.Vector3(x, T * 1.0, -tw * 0.2),
          new THREE.Vector3(x * 1.05, T * 0.93, tw * 0.5), new THREE.Vector3(x * 1.12, T * 0.6, tw * 0.7), new THREE.Vector3(x * 1.55, T * 0.3, tw * 0.6)]);
        const st = mesh(new THREE.TubeGeometry(curve, 24, 0.011, 6), strapM);
        st.scale.set(1.3, 1, 1);
        bag.add(st);
      }
      // a couple of patches / badges
      const patchCols = ['#d9534f', '#3f88c5', '#f2c14e', '#5cb85c'];
      for (let i = 0; i < 3; i++) {
        const pt = mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.01, 12), mat(patchCols[(i + spec.id.length) % 4], 0.6), false);
        pt.rotation.x = Math.PI / 2; pt.position.set((i - 1) * tw * 0.4, T * (0.45 + (i % 2) * 0.2), -tw * 1.43);
        bag.add(pt);
      }
      this.spine.add(bag);
      this.bag = bag;
    }
  }

  private buildHair(style: Hair, R: number, long: number, m: THREE.Material): void {
    const H = this.head;
    const cap = (cover: number, scale = 1.06, squashY = 1, front = 0.27) => {
      // a shell over the skull with a real hairline: high at the forehead, dipping at the temples, low at the nape.
      // cover is how far down the back it reaches (0.5 = ear level); front is the forehead line (fraction of pi).
      const g = new THREE.SphereGeometry(R * scale, 48, 30, 0, Math.PI * 2, 0, Math.PI * Math.max(cover, 0.62));
      const pa = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pa.count; i++) {
        const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i);
        const r = Math.hypot(x, y, z);
        const az = Math.abs(Math.atan2(x, z)) / Math.PI;               // 0 front .. 1 back
        const temple = Math.exp(-Math.pow((az - 0.32) / 0.12, 2)) * 0.06;  // a little dip in front of the ears
        const lim = Math.PI * (front + (cover - front) * Math.pow(Math.min(1, az / 0.75), 1.4) + temple);
        const th = Math.acos(Math.max(-1, Math.min(1, y / r)));
        if (th > lim) {
          const hr = Math.hypot(x, z) || 1e-6;
          const ny = r * Math.cos(lim), nh = r * Math.sin(lim);
          pa.setXYZ(i, x / hr * nh, ny, z / hr * nh);
        }
      }
      g.computeVertexNormals();
      g.scale(1, long * squashY, 1);
      const o = mesh(g, m); H.add(o); return o;
    };
    const bump = (geo: THREE.BufferGeometry, amt: number, freq: number) => {
      const p = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        tmpV.set(p.getX(i), p.getY(i), p.getZ(i));
        const n = noise3(tmpV.x * freq, tmpV.y * freq, tmpV.z * freq);
        tmpV.multiplyScalar(1 + n * amt);
        p.setXYZ(i, tmpV.x, tmpV.y, tmpV.z);
      }
      geo.computeVertexNormals();
      return geo;
    };
    switch (style) {
      case 'twists': {
        const c = cap(0.5, 1.04, 1, 0.24); void c;
        let s = 11;
        const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
        for (let i = 0; i < 46; i++) {
          // twists over the crown, standing up and leaning out, longer on top
          const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * 0.85;
          const x = Math.cos(a) * rr * R * 0.85, z = Math.sin(a) * rr * R * 0.8 + R * 0.02;
          const y = Math.sqrt(Math.max(0, 1 - rr * rr * 0.75)) * R * 0.98;
          const len = R * (0.32 + (1 - rr) * 0.25 + rnd() * 0.1);
          const g = new THREE.CapsuleGeometry(R * 0.07, len, 3, 6);
          const tw = mesh(g, m);
          tw.position.set(x, y + len * 0.3, z);
          tw.lookAt(new THREE.Vector3(x * 2.2, y * 2 + R * 0.6, z * 2.2 + R * 0.25).add(H.position.clone().multiplyScalar(0)));
          tw.rotateX(Math.PI / 2);
          H.add(tw);
        }
        break;
      }
      case 'puffs': {
        cap(0.56, 1.045, 1, 0.25);
        const bobM = mat(this.spec.bobbles ?? '#7c1d2c', 0.35);
        for (const side of [1, -1]) {
          const g = bump(new THREE.SphereGeometry(R * 0.62, 28, 20), 0.07, 22);
          const puff = mesh(g, m);
          puff.position.set(side * R * 0.72, R * 0.78, -R * 0.08); H.add(puff);
          for (let k = 0; k < 2; k++) {
            const bob = mesh(new THREE.SphereGeometry(R * 0.1, 12, 10), bobM);
            bob.position.set(side * R * (0.42 + k * 0.08), R * (0.52 - k * 0.1), R * 0.12 + k * R * 0.05); H.add(bob);
          }
        }
        // centre parting line
        const part = mesh(new THREE.BoxGeometry(R * 0.02, R * 0.02, R * 0.9), mat('#3a2418', 0.8), false);
        part.position.set(0, R * 1.02, 0); H.add(part);
        break;
      }
      case 'messy': case 'swept': case 'short': case 'waves': {
        const c = cap(style === 'short' ? 0.5 : 0.56, 1.06, 1, style === 'swept' ? 0.24 : 0.26);
        void c;
        let s = style.length * 77 + 3;
        const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
        // locks: soft cones lying along the skull, combed towards a direction; more and bigger for messy hair
        const n = style === 'short' ? 18 : style === 'messy' ? 40 : 30;
        const flow = style === 'swept' ? new THREE.Vector3(-0.3, 0.1, -1) : new THREE.Vector3(0.15, 0.25, 1);
        for (let i = 0; i < n; i++) {
          const a = rnd() * Math.PI * 2, el = Math.acos(1 - rnd() * 1.15);
          const dir = new THREE.Vector3(Math.sin(el) * Math.sin(a), Math.cos(el), Math.sin(el) * Math.cos(a));
          if (dir.z > 0.35 && dir.y < 0.62) continue; // keep the forehead clear (the fringe covers it)
          if (dir.y < -0.05) continue;
          const len = R * (style === 'messy' ? 0.55 : 0.48) * (0.7 + rnd() * 0.5);
          const rad = R * (style === 'messy' ? 0.24 : 0.2) * (0.8 + rnd() * 0.4);
          const g = new THREE.ConeGeometry(rad, len, 12); g.translate(0, len / 2, 0);
          const lock = mesh(g, m);
          lock.position.copy(dir).multiplyScalar(R * 0.93); lock.position.y *= long;
          // tangent direction along the surface, towards the flow, lifted a little off the skull
          const tan = flow.clone().sub(dir.clone().multiplyScalar(flow.dot(dir))).normalize();
          const aim = tan.multiplyScalar(1).add(dir.clone().multiplyScalar(style === 'messy' ? 0.18 + rnd() * 0.3 : 0.12));
          lock.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), aim.normalize());
          H.add(lock);
        }
        // fringe: locks falling forward over the forehead
        const fn = style === 'swept' ? 3 : 6;
        for (let i = 0; i < fn; i++) {
          const u = i / (fn - 1) - 0.5;
          const len = R * (style === 'swept' ? 0.7 : 0.5) * (0.85 + rnd() * 0.3);
          const g = new THREE.ConeGeometry(R * 0.22, len, 12); g.translate(0, len / 2, 0);
          const lock = mesh(g, m);
          const ang = u * (style === 'swept' ? 0.8 : 1.3);
          lock.position.set(Math.sin(ang) * R * 0.62, R * 0.78 * long, Math.cos(ang) * R * 0.62);
          const aim = style === 'swept' ? new THREE.Vector3(-1, 0.25, 0.35) : new THREE.Vector3(Math.sin(ang) * 0.6 + 0.25, -0.65, 0.75);
          lock.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), aim.normalize());
          H.add(lock);
        }
        if (style === 'swept') { // a big swoop up and back off the forehead
          const sw = mesh(bump(new THREE.SphereGeometry(R * 0.6, 20, 12), 0.05, 14), m);
          sw.scale.set(1.25, 0.6, 0.9); sw.position.set(R * 0.1, R * 0.98 * long, R * 0.38); sw.rotation.set(-0.5, 0, -0.25); H.add(sw);
        }
        if (style === 'messy') { // cowlick
          const g = new THREE.ConeGeometry(R * 0.12, R * 0.5, 6); g.translate(0, R * 0.25, 0);
          const ck = mesh(g, m); ck.position.set(R * 0.05, R * 1.0 * long, -R * 0.2); ck.rotation.set(-0.6, 0, 0.5); H.add(ck);
        }
        break;
      }
      case 'buzz': cap(0.52, 1.02, 1, 0.24); break;
      case 'gelled': {
        cap(0.5, 1.04, 1, 0.26);
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 1.1 - Math.PI * 0.05;
          const sp = mesh(new THREE.ConeGeometry(R * 0.11, R * 0.38, 6), m);
          sp.position.set(Math.cos(a) * R * 0.5, R * 0.98, Math.sin(a) * R * 0.35 + R * 0.1);
          sp.rotation.set(0.5, 0, -Math.cos(a) * 0.5); H.add(sp);
        }
        break;
      }
      case 'ponytail': {
        cap(0.56, 1.05, 1, 0.24);
        const band = mesh(new THREE.TorusGeometry(R * 1.07, R * 0.07, 8, 28, Math.PI), mat('#2a1d4a', 0.4));
        band.rotation.x = -0.45; band.position.set(0, R * 0.05, 0); H.add(band);
        const tail = mesh(new THREE.CapsuleGeometry(R * 0.2, R * 1.4, 6, 10), m);
        tail.position.set(0, R * 0.2, -R * 1.05); tail.rotation.x = 0.35; H.add(tail);
        const tie = mesh(new THREE.TorusGeometry(R * 0.16, R * 0.05, 6, 12), mat('#1d1d3a', 0.4));
        tie.position.set(0, R * 0.78, -R * 0.88); tie.rotation.x = 1.2; H.add(tie);
        break;
      }
      case 'slick': {
        const c = cap(0.5, 1.035, 0.95, 0.24);
        // side parting: a thin line and a slight swoop
        const part = mesh(new THREE.BoxGeometry(R * 0.02, R * 0.02, R * 0.9), mat('#c79a7a', 0.8), false);
        part.position.set(R * 0.35, R * 0.95 * long, 0.0); H.add(part);
        const sw = mesh(new THREE.SphereGeometry(R * 0.5, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), m);
        sw.scale.set(1.5, 0.4, 1.1); sw.position.set(-R * 0.15, R * 0.88 * long, R * 0.25); H.add(sw);
        void c;
        break;
      }
      case 'bun': {
        cap(0.55, 1.05, 1, 0.25);
        const bn = mesh(bump(new THREE.SphereGeometry(R * 0.38, 16, 12), 0.06, 20), m);
        bn.position.set(0, R * 0.95, -R * 0.55); H.add(bn);
        break;
      }
      case 'bald': {
        // a fringe ring of hair round the back and sides
        const g = new THREE.SphereGeometry(R * 1.04, 28, 12, Math.PI * 0.85, Math.PI * 1.3, Math.PI * 0.36, Math.PI * 0.2);
        g.scale(1, long, 1);
        H.add(mesh(g, m));
        break;
      }
      case 'braids': {
        cap(0.56, 1.05, 1, 0.24);
        for (const side of [1, -1]) for (let k = 0; k < 5; k++) {
          const bd = mesh(new THREE.SphereGeometry(R * 0.13, 10, 8), m);
          bd.position.set(side * R * 0.55, R * 0.1 - k * R * 0.22, -R * 0.75); H.add(bd);
        }
        const bun = mesh(bump(new THREE.SphereGeometry(R * 0.35, 16, 12), 0.08, 20), m); bun.position.set(0, R * 0.9, -R * 0.5); H.add(bun);
        break;
      }
    }
  }

  // ------------------------------------------------------------------------------------------------ control
  setPose(p: Pose): void { this.pose = p; }
  setExpr(e: Expr): void { this.expr = e; }
  /** Put the character down at a place, facing a heading (radians). */
  place(x: number, z: number, heading = this.heading, y = 0): void { this.root.position.set(x, y, z); this.heading = heading; this.root.rotation.y = heading; }
  faceTowards(x: number, z: number, snap = false): void {
    const h = Math.atan2(x - this.root.position.x, z - this.root.position.z);
    this.heading = h; if (snap) this.root.rotation.y = h;
  }
  /** World position of the eyes (for camera framing). */
  eyePos(out = new THREE.Vector3()): THREE.Vector3 { return this.head.getWorldPosition(out); }

  update(dt: number): void {
    this.t += dt;
    const p = this.p;
    // heading
    let dh = this.heading - this.root.rotation.y;
    dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    this.root.rotation.y += dh * Math.min(1, dt * this.turnRate);

    // sitting blend
    this.sitNow += (this.sitting - this.sitNow) * Math.min(1, dt * 5);
    const sit = this.sitNow;

    // gait
    const sp = this.speed;
    const run = Math.min(1, Math.max(0, (sp - 2.2) / 1.6));
    // one step carries the body as far as the planted foot sweeps back, so feet don't skate
    const stride = this.hipY * this.root.scale.y * 2 * Math.sin(0.55 + run * 0.35) * 0.98;
    this.phase += (sp / stride) * Math.PI * dt;
    const amt = Math.min(1, sp / 1.2) * (1 - sit);
    const ph = this.phase;
    // going up steps: lift the knees higher, flex the hips and lean into it
    if (this.ground) {
      const hx = Math.sin(this.root.rotation.y), hz = Math.cos(this.root.rotation.y), x = this.root.position.x, z = this.root.position.z;
      const rise = (this.ground(x + hx * 0.7, z + hz * 0.7) - this.ground(x - hx * 0.2, z - hz * 0.2)) / 0.9;
      this.climb += (Math.max(-0.4, Math.min(0.6, rise)) * Math.min(1, sp) - this.climb) * Math.min(1, dt * 4);
    } else this.climb *= Math.max(0, 1 - dt * 4);
    const up = Math.max(0, this.climb), down = Math.max(0, -this.climb);
    const legA = (0.55 + run * 0.35) * amt;
    for (let s = 0; s < 2; s++) {
      const o = s === 0 ? 0 : Math.PI;
      const sw = Math.sin(ph + o);
      const thigh = -sw * legA - up * 0.5 * amt * Math.max(0, Math.sin(ph + o + 0.9));
      const knee = Math.max(0, Math.sin(ph + o + 1.1)) * (0.75 + run * 0.6 + up * 1.1 + down * 0.4) * amt + (0.08 * amt);
      this.hip[s].rotation.x = thigh * (1 - sit) + (-1.5) * sit;
      this.hip[s].rotation.z = (s === 0 ? 1 : -1) * 0.03 * sit;
      this.kn[s].rotation.x = knee * (1 - sit) + 1.45 * sit;
    }
    // footsteps
    if (amt > 0.3) {
      const k = Math.floor((ph + 0.4) / Math.PI);
      if (k !== this.lastStep) { this.lastStep = k; this.onStep?.(k & 1); }
    }
    const bob = Math.abs(Math.cos(ph)) * 0.035 * amt * (1 + run * 0.6);
    const breathe = Math.sin(this.t * 1.7) * 0.006;
    this.hips.position.y = this.hipY * (1 - sit) + (this.sitH + 0.02) * sit + bob - 0.02 * amt + breathe * 0.3 - this.stomp;
    this.hips.position.z = -0.05 * sit;
    this.hips.rotation.y = Math.sin(ph) * 0.12 * amt;
    this.spine.rotation.y = -Math.sin(ph) * 0.2 * amt + this.twist;
    this.spine.rotation.x = (0.06 + run * 0.18) * amt + this.lean + breathe * 0.5 - sit * 0.05 + this.climb * 0.28 * amt;
    this.spine.rotation.z = Math.sin(this.t * 0.6) * 0.012;
    this.spine.scale.y = 1 + breathe;
    if (this.gown) this.gown.rotation.x = -this.spine.rotation.x * 0.6 - amt * 0.12;

    if (this.ground && sit < 0.5) this.footIK(p, dt); else { this.plantY[0] = this.plantY[1] = NaN; this.hipDrop = 0; this.ikOff[0] = this.ikOff[1] = 0; }

    // arms: walk swing blended with acting pose
    const target = POSES[this.pose] ?? POSES.idle;
    const wantPose = this.pose !== 'idle' && this.pose !== 'none' ? 1 : 0;
    this.poseW += (wantPose - this.poseW) * Math.min(1, dt * 6);
    for (let s = 0; s < 2; s++) {
      const side = s === 0 ? 1 : -1;
      const o = s === 0 ? Math.PI : 0;
      const swing = Math.sin(ph + o) * (0.5 + run * 0.5) * amt;
      const walkArm: Arm = { x: -swing + 0.05, y: 0, z: 0.1 + 0.05 * run, e: -0.2 - run * 1.0 - Math.max(0, swing) * 0.4 };
      const pt = target[s];
      const w = this.poseW;
      const cur = this.armNow[s];
      const k = Math.min(1, dt * 10);
      cur.x += ((walkArm.x * (1 - w) + pt.x * w) - cur.x) * k;
      cur.y += ((walkArm.y * (1 - w) + pt.y * w) - cur.y) * k;
      cur.z += ((walkArm.z * (1 - w) + pt.z * w) - cur.z) * k;
      cur.e += ((walkArm.e * (1 - w) + pt.e * w) - cur.e) * k;
      let wz = 0, we = 0;
      let ew = 0;
      if (this.pose === 'wave' && s === 1) { ew = Math.sin(this.t * 9) * 0.32 * this.poseW; }
      if (this.pose === 'wag' && s === 1) { we = Math.sin(this.t * 9) * 0.25; }
      if (this.pose === 'shrug') wz = Math.sin(Math.min(1, this.poseW) * Math.PI) * 0.1;
      this.sh[s].rotation.set(cur.x, side * cur.y, side * (cur.z + wz), 'XYZ');
      this.el[s].rotation.set(cur.e + ew, 0, side * we, 'XYZ');
      this.sh[s].position.y = p.torso * 0.84 + (this.pose === 'shrug' ? 0.025 * this.poseW : 0);
    }
    if (this.phone) this.phone.visible = this.pose === 'phone';

    // head look-at, as yaw/pitch relative to the body
    let yaw = 0, pitch = 0;
    if (this.lookTarget) {
      this.root.updateMatrixWorld();
      this.neck.getWorldPosition(tmpV);
      const d = this.lookTarget.clone().sub(tmpV);
      tmpM.copy(this.spine.matrixWorld).invert();
      tmpQ.setFromRotationMatrix(this.spine.matrixWorld).invert();
      d.applyQuaternion(tmpQ);
      yaw = Math.atan2(d.x, d.z);
      pitch = -Math.atan2(d.y, Math.hypot(d.x, d.z));
      yaw = Math.max(-1.1, Math.min(1.1, yaw)); pitch = Math.max(-0.6, Math.min(0.7, pitch));
    }
    const lk = Math.min(1, dt * 6);
    this.lookNow.yaw += (yaw - this.lookNow.yaw) * lk;
    this.lookNow.pitch += (pitch - this.lookNow.pitch) * lk;
    this.neck.rotation.set(this.lookNow.pitch * 0.35, this.lookNow.yaw * 0.35, 0);
    this.head.rotation.set(this.lookNow.pitch * 0.65 + (this.talking ? Math.sin(this.t * 7) * 0.025 : 0), this.lookNow.yaw * 0.65, this.headTilt + Math.sin(this.t * 0.9) * 0.02);

    // expression blend
    const e = EXPRS[this.expr];
    const ek = Math.min(1, dt * 9);
    const en = this.exprNow;
    for (let i = 0; i < 2; i++) { en.raise[i] += (e.raise[i] - en.raise[i]) * ek; en.angle[i] += (e.angle[i] - en.angle[i]) * ek; }
    en.open += (e.open - en.open) * ek;
    const R = p.headR;
    for (let i = 0; i < 2; i++) {
      const b = this.brows[i];
      b.position.y = en.raise[i] * (R / 0.16) * 1.0;
      b.rotation.z = (i === 0 ? -1 : 1) * en.angle[i];
    }
    // blinking
    this.blinkIn -= dt;
    if (this.blinkIn <= 0) { this.blinkT = 0.14; this.blinkIn = 1.8 + Math.random() * 3.2; }
    let lid = en.open;
    if (this.blinkT > 0) { this.blinkT -= dt; lid *= Math.abs(this.blinkT / 0.07 - 1); }
    for (const eye of this.eyes) eye.scale.y = Math.max(0.06, Math.min(1.15, lid));
    // eyes follow the look target a little more than the head does
    const gx = this.gaze[0] + (yaw - this.lookNow.yaw) * 0.6, gy = this.gaze[1] + (pitch - this.lookNow.pitch) * 0.6;
    for (const ir of this.irises) ir.rotation.set(Math.max(-0.3, Math.min(0.3, gy)), Math.max(-0.4, Math.min(0.4, gx)), 0);

    // mouth: talking flaps between shapes; otherwise the expression's mouth
    let m: Mouth = e.mouth;
    if (this.talking) {
      this.talkT += dt;
      const shapes: Mouth[] = ['talkA', 'talkE', 'talkO', 'talkA', e.mouth === 'bigGrin' || e.mouth === 'grin' ? 'grin' : e.mouth, 'talkE'];
      m = shapes[Math.floor(this.talkT * 9) % shapes.length];
    }
    if (m !== this.mouthShown) { this.mouthShown = m; this.mouthMat.map = mouthTexture(m); this.mouthMat.needsUpdate = true; }
  }

  /** Where the floor really is (stairs as steps, not a ramp). When set, the feet land on each tread. */
  ground?: (x: number, z: number) => number;
  /** Bend each leg so its foot sits on the real floor under it (and clears a step edge while swinging). */
  /** Plant each foot on the real treads. A standing foot keeps the height it landed at (no popping when it crosses
   *  a step nose), a swinging foot rises towards the tread ahead, and the hips sink when a foot can't otherwise reach. */
  private footIK(p: Prop, dt: number): void {
    const T = p.thigh, S = p.shin, footH = 0.055;
    this.root.updateMatrixWorld(true);
    const sc = this.root.getWorldScale(tmpV).y;
    const fx = Math.sin(this.root.rotation.y), fz = Math.cos(this.root.rotation.y);
    const g = this.ground!;
    const k = Math.min(1, dt * 18);
    const want: number[] = [0, 0], reach: number[] = [0, 0];
    for (let s = 0; s < 2; s++) {
      const ankle = this.kn[s].localToWorld(tmpA.set(0, -S, 0));
      const lift = Math.max(0, ankle.y - (this.root.position.y + footH * sc));
      // the ball of the foot sits a little ahead of the ankle: stand on whichever is higher
      const gHere = Math.max(g(ankle.x, ankle.z), g(ankle.x + fx * 0.1, ankle.z + fz * 0.1));
      let base: number;
      if (lift < 0.02 * sc) {
        if (Number.isNaN(this.plantY[s]) || Math.abs(gHere - this.plantY[s]) > 0.3) this.plantY[s] = gHere;
        base = this.plantY[s];
      } else {
        this.plantY[s] = NaN;
        const gAhead = Math.max(gHere, g(ankle.x + fx * 0.32, ankle.z + fz * 0.32));
        base = gHere + (gAhead - gHere) * Math.min(1, lift / (0.05 * sc));
      }
      const dy = base + footH * sc + lift - ankle.y;
      this.ikOff[s] += (dy - this.ikOff[s]) * k;
      want[s] = ankle.y + this.ikOff[s];
      // how far the hip joint would have to stretch to put the ankle there
      const hipW = this.hip[s].getWorldPosition(tmpB);
      reach[s] = Math.hypot(hipW.x - ankle.x, hipW.y - want[s], hipW.z - ankle.z) - (T + S) * sc * 0.97;
    }
    // sink the hips when a leg can't reach its tread (the natural dip of each step going down, or the low foot going up)
    const drop = Math.min(0.14 * sc, Math.max(0, reach[0], reach[1]));
    this.hipDrop += (drop - this.hipDrop) * Math.min(1, dt * 10);
    if (this.hipDrop > 0.0005) { this.hips.position.y -= this.hipDrop / sc; this.root.updateMatrixWorld(true); }
    for (let s = 0; s < 2; s++) {
      const hip = this.hip[s], kn = this.kn[s];
      const ankle = kn.localToWorld(tmpA.set(0, -S, 0));
      const dy = want[s] - ankle.y;
      if (Math.abs(dy) < 0.003) continue;
      const par = hip.parent!;
      const a = par.worldToLocal(tmpB.set(ankle.x, ankle.y + dy, ankle.z));
      const h = hip.position;
      const ly = a.y - h.y, lz = a.z - h.z;
      const D = Math.min(T + S - 0.002, Math.max(Math.abs(T - S) + 0.01, Math.hypot(ly, lz)));
      const phi = Math.atan2(-lz, -ly);
      const alpha = Math.acos(Math.max(-1, Math.min(1, (T * T + D * D - S * S) / (2 * T * D))));
      const kappa = Math.PI - Math.acos(Math.max(-1, Math.min(1, (T * T + S * S - D * D) / (2 * T * S))));
      hip.rotation.x = phi - alpha;
      kn.rotation.x = kappa;
    }
  }

  addPhone(): void {
    const ph = mesh(new RoundedBoxGeometry(0.075, 0.14, 0.012, 2, 0.006), mat('#e9b7c4', 0.4));
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.065, 0.12), new THREE.MeshBasicMaterial({ color: '#9fd6ff' }));
    scr.position.z = -0.007; scr.rotation.y = Math.PI; ph.add(scr);
    ph.position.set(0, -0.03, 0.04); ph.rotation.x = -0.3;
    this.hands[1].add(ph);
    this.phone = ph; ph.visible = false;
  }

  /** Take the rucksack off (it becomes a separate object the caller can move). */
  detachBag(): THREE.Group | null {
    const b = this.bag; if (!b) return null;
    b.removeFromParent();
    this.bag = null;
    return b;
  }
  attachBag(b: THREE.Group): void { this.spine.add(b); b.position.set(0, 0, 0); b.rotation.set(0, 0, 0); this.bag = b; }
}

// ------------------------------------------------------------------------------------------------ the cast
export const KIDS: Spec[] = [
  { id: 'tobi', name: 'Tobi', kind: 'teen', scale: 0.96, skin: '#80502f', hair: '#1b1210', hairStyle: 'twists', eyes: '#4a2a16', outfit: 'blazer', lower: 'trousers', bag: '#8a8460', blush: 'rgba(200,70,60,0.22)' },
  { id: 'amara', name: 'Amara', kind: 'teen', scale: 0.96, skin: '#653a22', hair: '#1a110e', hairStyle: 'puffs', eyes: '#3c2010', outfit: 'blazer', lower: 'skirt', legs: '#3a3b40', bag: '#e0b430', bobbles: '#8a1f3a', blush: 'rgba(200,70,70,0.22)' },
  { id: 'ollie', name: 'Ollie', kind: 'teen', scale: 0.96, skin: '#f2c9ab', hair: '#c79a55', hairStyle: 'messy', eyes: '#5d8fb8', outfit: 'blazer', lower: 'trousers', bag: '#3f7a46', freckles: true, plaster: true, blush: 'rgba(255,110,110,0.38)' },
];

export const CAST: Record<string, Spec> = {
  head: { id: 'head', name: 'The Headmaster', kind: 'tall', build: 0.82, skin: '#eac2a6', hair: '#2a211b', hairStyle: 'slick', eyes: '#3d4a52', outfit: 'head', lower: 'trousers', glasses: 'round', faceLong: 1.18, blush: 'rgba(255,120,120,0.12)' },
  briggs: { id: 'briggs', name: 'Mr Briggs', kind: 'adult', build: 1.18, skin: '#e4b495', hair: '#6b5848', hairStyle: 'bald', eyes: '#4a3a2a', outfit: 'tweed', lower: 'trousers', moustache: true, blush: 'rgba(230,90,80,0.28)' },
  matron: { id: 'matron', name: 'Matron', kind: 'stout', build: 1.25, skin: '#f0c9b0', hair: '#b9b4ae', hairStyle: 'bun', eyes: '#5a6a7a', outfit: 'matron', lower: 'dress', legs: '#d8c2b0', blush: 'rgba(255,110,110,0.35)' },
  rupert: { id: 'rupert', name: 'Rupert', kind: 'teen', skin: '#f0c8aa', hair: '#7a4a2a', hairStyle: 'swept', eyes: '#3f6b4a', outfit: 'blazer', lower: 'trousers', prefect: true, blush: 'rgba(255,110,110,0.2)' },
  hugo: { id: 'hugo', name: 'Hugo', kind: 'teen', build: 1.5, scale: 1.12, skin: '#ecbfa0', hair: '#4a3628', hairStyle: 'buzz', eyes: '#4a3a2a', outfit: 'blazer', lower: 'trousers', blush: 'rgba(240,90,80,0.32)' },
  minty: { id: 'minty', name: 'Minty', kind: 'teen', build: 0.92, skin: '#f3d0b8', hair: '#e8cf86', hairStyle: 'ponytail', eyes: '#4b7fa8', outfit: 'blazer', lower: 'skirt', legs: '#2a2a30', blush: 'rgba(255,120,130,0.3)' },
  piers: { id: 'piers', name: 'Piers', kind: 'teen', build: 0.85, skin: '#efc6a8', hair: '#2b2220', hairStyle: 'gelled', eyes: '#4a3a2a', outfit: 'blazer', lower: 'trousers', glasses: 'round', blush: 'rgba(255,110,110,0.2)' },
};

/** Mum and Dad, chosen to match the kid picked. */
export function parents(kid: Spec): [Spec, Spec] {
  if (kid.id === 'ollie') return [
    { id: 'mum', model: 'mum_o', name: 'Mum', kind: 'adult', build: 0.92, skin: '#f2c9ab', hair: '#a0703a', hairStyle: 'bun', eyes: '#5d8fb8', outfit: 'cardigan', lower: 'jeans', trouser: '#3f4f73', blush: 'rgba(255,110,110,0.3)' },
    { id: 'dad', model: 'dad_o', name: 'Dad', kind: 'adult', build: 1.1, skin: '#eab896', hair: '#8a6a40', hairStyle: 'short', eyes: '#4a6a8a', outfit: 'dadjumper', lower: 'jeans', blush: 'rgba(255,110,110,0.3)' },
  ];
  const skin = kid.id === 'tobi' ? '#7d4a2c' : '#704028';
  return [
    { id: 'mum', name: 'Mum', kind: 'adult', build: 0.92, skin, hair: '#1a110e', hairStyle: 'braids', eyes: '#3c2010', outfit: 'cardigan', lower: 'jeans', trouser: '#3f4f73', blush: 'rgba(200,70,70,0.2)' },
    { id: 'dad', name: 'Dad', kind: 'adult', build: 1.1, skin: kid.id === 'tobi' ? '#6a3e24' : '#7a4a2c', hair: '#141010', hairStyle: 'buzz', eyes: '#3c2010', outfit: 'dadjumper', lower: 'jeans', glasses: 'round', blush: 'rgba(200,70,70,0.2)' },
  ];
}
