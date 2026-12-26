// The vertical slice: title, choosing your pupil, and Chapter One, "First Day":
//   1  the drive up to Ravenscourt with Mum and Dad, out of the car and LOOK UP at the school, goodbyes
//   2  (you) walk up to the great doors, where Mr Briggs is waiting
//   3  the whirlwind "tour", then the Headmaster's study
//   4  (you) follow Mr Briggs down the Upper Corridor... where some very friendly pupils are waiting
//   5  the teacher leaves; they are not friendly. Stand up for yourself. Matron. To be continued.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Character, KIDS, CAST, parents, type Spec, type Expr, type Pose } from '../render/chars';
import { buildExterior, skyDome, type Exterior } from '../world/exterior';
import { TEX } from '../render/textures';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildHall, buildOffice, buildCorridor, buildDorm, buildClassroom, buildPrefects, type Room } from '../world/interiors';
import { freshDay, loadDay, clock, TIMES, ORDER, CLIQUES, type DayState, type Chapter, type Clique } from './day';
import { DayUI, type MapPin } from './dayui';
import { DayOne } from './dayone';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { Car } from '../world/car';
import { Director, type VP } from './director';
import { UI } from './ui';
import { Input, type Nav } from './input';
import { Player, type Area } from './player';
import { Post } from '../render/post';
import { audio, type Track } from '../audio/audio';
import '../vendor/fsb.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { SkinnedBody } from '../render/skinned';
import tobiGlb from '../../assets/models/tobi.glb?url';
import carGlb from '../../assets/models/car.glb?url';
import amaraGlb from '../../assets/models/amara.glb?url';
import ollieGlb from '../../assets/models/ollie.glb?url';

/** Real 3D characters (Tripo models from the turnaround sheets), driven by the procedural rig. Others stay code-built. */
const MODELS: Record<string, string> = { tobi: tobiGlb, amara: amaraGlb, ollie: ollieGlb };
// the rest of the cast: Tripo models given skeletons by Higgsfield's auto-rig (turned to face +Z first)
const RIG_FILES = import.meta.glob('../../assets/models/rig/*.glb', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
for (const [k, u] of Object.entries(RIG_FILES)) MODELS[k.split('/').pop()!.replace('.glb', '')] = u;
const castUrl = (id: string) => MODELS[id];
/** Tripo's own rigs face +X; the Higgsfield-rigged ones were turned to face +Z */
const modelYaw = (id: string) => (id === 'tobi' || id === 'amara' || id === 'ollie' || id === 'mum' || id === 'dad' || id === 'mum_o' || id === 'dad_o' ? -Math.PI / 2 : 0);
/** Everyone built in Tripo, for the Cast screen. h = standing height in metres. */
const TRIPO_CAST = [
  { id: 'tobi', name: 'Tobi Adeyemi', role: 'New pupil', h: 1.62 },
  { id: 'amara', name: 'Amara Okafor', role: 'New pupil', h: 1.58 },
  { id: 'ollie', name: 'Oliver Pryce', role: 'New pupil', h: 1.6 },
  { id: 'head', name: 'Dr Peregrine Fortescue-Vane', role: 'Headmaster', h: 1.9 },
  { id: 'briggs', name: 'Mr Briggs', role: 'Housemaster', h: 1.78 },
  { id: 'matron', name: 'Matron', role: 'Keeps the sanatorium. Calls everyone poppet.', h: 1.6 },
  { id: 'rupert', name: 'Rupert', role: 'Prefect. Ringleader. Charming to staff.', h: 1.7 },
  { id: 'minty', name: 'Minty', role: 'Loves your bag. Wants your bag.', h: 1.6 },
  { id: 'hugo', name: 'Hugo', role: 'The muscle.', h: 1.8 },
  { id: 'piers', name: 'Piers', role: 'Always one step behind Rupert.', h: 1.6 },
];
const gltfLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
/** One untouched parse per model, only ever copied (for the pupils in the background) */
const pristineCache = new Map<string, ReturnType<typeof loadModel>>();
function pristine(u: string): ReturnType<typeof loadModel> { let p = pristineCache.get(u); if (!p) { p = loadModel(u); pristineCache.set(u, p); } return p; }
// Textures inside the models are decoded straight from their bytes too: three.js would hand them over as blob:
// addresses, which the Claude link's page can also refuse.
gltfLoader.register(parser => {
  const orig = parser.loadImageSource.bind(parser);
  const cache: Record<number, Promise<THREE.Texture>> = {};
  parser.loadImageSource = (i: number, loader: THREE.Loader) => {
    const def = parser.json.images[i];
    if (def.bufferView === undefined || typeof createImageBitmap !== 'function') return orig(i, loader);
    cache[i] ??= parser.getDependency('bufferView', def.bufferView)
      .then((bv: ArrayBuffer) => createImageBitmap(new Blob([bv], { type: def.mimeType }), { imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' } as ImageBitmapOptions))
      .then(bmp => { const t = new THREE.Texture(bmp); t.needsUpdate = true; t.userData.mimeType = def.mimeType; return t; })
      .catch(() => orig(i, loader));
    return cache[i].then(t => t.clone());
  };
  return { name: 'inline_images' };
});
// The single-file page holds the models as data: addresses, and the Claude link's page may not fetch those,
// so decode the bytes by hand and parse them.
async function loadModel(u: string) {
  let buf: ArrayBuffer;
  if (u.startsWith('data:')) {
    const bin = atob(u.slice(u.indexOf(',') + 1));
    const b = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
    buf = b.buffer;
  } else buf = await (await fetch(u)).arrayBuffer();
  return gltfLoader.parseAsync(buf, '');
}

type Key = 'ext' | 'hall' | 'office' | 'corridor' | 'dorm' | 'class' | 'prefects';
export type { Key };
/** Your school bag: a battered satchel, the thing Minty takes and the day is about getting back. */
function makeSatchel(): THREE.Group {
  const g = new THREE.Group();
  const leather = new THREE.MeshStandardMaterial({ color: '#7a4a26', roughness: 0.62, map: leatherTex() });
  const dark = new THREE.MeshStandardMaterial({ color: '#4f2f18', roughness: 0.7, map: leatherTex() });
  const brass = new THREE.MeshStandardMaterial({ color: '#c9a24a', roughness: 0.3, metalness: 0.85 });
  const body = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.25, 0.085, 3, 0.03), leather); body.castShadow = true; g.add(body);
  // gusset seams and the front pocket
  const pocket = new THREE.Mesh(new RoundedBoxGeometry(0.26, 0.12, 0.03, 2, 0.012), leather); pocket.position.set(0, -0.045, 0.045); g.add(pocket);
  const flap = new THREE.Mesh(new RoundedBoxGeometry(0.35, 0.17, 0.014, 2, 0.006), dark); flap.position.set(0, 0.045, 0.05); flap.rotation.x = -0.06; g.add(flap);
  for (const x of [-0.09, 0.09]) {
    const sb = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.09, 0.006), dark); sb.position.set(x, -0.02, 0.064); g.add(sb);
    const b = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.004, 6, 12), brass); b.position.set(x, -0.055, 0.068); g.add(b);
  }
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.011, 6, 18, Math.PI), dark); strap.position.y = 0.12; g.add(strap);
  // a patch Mum sewed on: the family initial in gold
  const patch = new THREE.Mesh(new THREE.CircleGeometry(0.022, 14), brass); patch.position.set(0.13, 0.1, 0.059); g.add(patch);
  return g;
}
let LEATHER: THREE.CanvasTexture | null = null;
/** Worn leather grain with scuffs, drawn once. */
function leatherTex(): THREE.CanvasTexture {
  if (LEATHER) return LEATHER;
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d')!;
  x.fillStyle = '#d8d0c8'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) { const v = 180 + Math.random() * 70; x.fillStyle = `rgba(${v},${v - 8},${v - 16},0.35)`; x.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 2, 1 + Math.random() * 2); }
  for (let i = 0; i < 40; i++) { x.strokeStyle = `rgba(255,245,230,${0.15 + Math.random() * 0.25})`; x.lineWidth = 0.6 + Math.random(); x.beginPath(); const a = Math.random() * 256, b = Math.random() * 256; x.moveTo(a, b); x.quadraticCurveTo(a + Math.random() * 30 - 15, b + Math.random() * 30 - 15, a + Math.random() * 40 - 20, b + Math.random() * 40 - 20); x.stroke(); }
  x.strokeStyle = 'rgba(70,40,20,0.5)'; x.setLineDash([3, 3]); x.lineWidth = 1.2; x.strokeRect(8, 8, 240, 240);
  LEATHER = new THREE.CanvasTexture(cv); LEATHER.colorSpace = THREE.SRGBColorSpace;
  return LEATHER;
}

type Mode = 'title' | 'select' | 'cast' | 'cut' | 'free' | 'end';
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export const ARCADE = /^(phil526\.github\.io|(www\.)?trocaderoarcade\.com)$/.test(location.hostname) || /[?&]arcade\b/.test(location.search);
const goToArcade = () => setTimeout(() => { location.href = 'https://phil526.github.io/'; }, 200);

const BLURBS: Record<string, string> = {
  tobi: 'Built like a rugby forward. Won the scholarship. Never starts a fight, always finishes one.',
  amara: 'Captain of everything back home. Boxes on Saturdays. Not scared of anybody.',
  ollie: 'Wiry, cheeky and always in trouble. Has a black eye for reasons.',
};
const KID_LINES: Record<string, Record<string, string>> = {
  tobi: { good: 'Is that... a good thing?', whoa: 'Whoa.', ok: 'Okay. Love you.', bye: 'Bye...', name: 'Tobi. Tobi Adeyemi. I\'m new.', tour: 'That was the tour?', end: '...Great. Brilliant. Love it here.', stood: 'He didn\'t expect that, though.', gasp: 'Hey! That\'s mine!' },
  amara: { good: 'Were they any good, though?', whoa: 'Okay. Wow.', ok: 'Love you too. Go, you\'re embarrassing me.', bye: 'Bye...', name: 'Amara Okafor. I\'m new.', tour: 'That was the tour?', end: 'Right. Okay. Game on.', stood: 'Bet nobody\'s ever pushed back before.', gasp: 'Oi! Give it back!' },
  ollie: { good: 'Is that... allowed?', whoa: 'Oh... crumbs.', ok: 'I\'ll be fine. Probably.', bye: 'Bye, Mum. Bye, Dad...', name: 'Ollie. Oliver Pryce. Sorry. I\'m new.', tour: 'Was that... the tour?', end: 'I want to go home.', stood: 'I did it. I actually did it.', gasp: 'Please, that\'s... that\'s mine...' },
};

export class Game {
  readonly renderer: THREE.WebGLRenderer;
  readonly cam = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 2000); // near 0.1: twice the depth precision, no shimmering seams far off
  readonly ui = new UI();
  readonly input = new Input();
  readonly dir: Director;
  post: Post;
  quality: 'high' | 'low';
  ext: Exterior;
  rooms: Record<Exclude<Key, 'ext'>, Room>;
  key: Key = 'ext';
  mode: Mode = 'title';
  paused = false;
  actors: Character[] = [];
  kids: Character[] = [];
  kid!: Character; mum!: Character; dad!: Character;
  cast: Record<string, Character> = {};
  car = new Car();
  carD = 0; private carCurve: THREE.CatmullRomCurve3 | null = null; private carSpeed = 0; private carTarget = 0; private carLen = 0;
  player: Player | null = null;
  area: Area | null = null;
  freeCheck: (() => boolean) | null = null;
  freeTick: ((dt: number) => void) | null = null;
  freeDone: (() => void) | null = null;
  marker: THREE.Mesh;
  selIdx = 0;
  t = 0;
  last = performance.now();
  stoodUp = false;
  officeChoice = 0;
  mashing = false;
  settings = { sound: true };
  chapterRun = 0;
  // ---- Day One
  dui: DayUI;
  dayone: DayOne;
  day: DayState = freshDay(0);
  /** things to do in free roam: walk up to one and press A */
  hot: { at: THREE.Vector3; r: number; label: () => string | null; act: () => void; key?: Key }[] = [];
  extras: Character[] = [];
  satchel = makeSatchel();
  mapPins: (() => MapPin[]) | null = null;
  onSnap: (() => void) | null = null;

  constructor(renderer: THREE.WebGLRenderer, quality: 'high' | 'low') {
    this.renderer = renderer; this.quality = quality;
    this.post = new Post(renderer, quality === 'high');
    this.dir = new Director(this.cam, this.ui);
    this.dir.onCut = p => { if (this.mode === 'cut' && p.distanceTo(this.cam.position) > 14) this.xfade(0.55); };
    this.ext = buildExterior(quality);
    this.rooms = { hall: buildHall(), office: buildOffice(), corridor: buildCorridor(), dorm: buildDorm(), class: buildClassroom(), prefects: buildPrefects() };
    this.dui = new DayUI(this.ui.hud);
    this.dayone = new DayOne(this);
    this.makeEnvironments();
    try { Object.assign(this.settings, JSON.parse(localStorage.getItem('ravenscourt.settings') || '{}')); } catch { /* fresh */ }
    audio.setVolumes(this.settings.sound ? 0.7 : 0, this.settings.sound ? 0.9 : 0);
    // the gold marker that floats over where to go next
    const mg = new THREE.OctahedronGeometry(0.16, 0); mg.scale(1, 1.6, 1);
    this.marker = new THREE.Mesh(mg, new THREE.MeshStandardMaterial({ color: '#f0cf70', emissive: '#c99a2a', emissiveIntensity: 0.9, metalness: 0.6, roughness: 0.3 }));
    this.marker.visible = false;
    // the cast
    for (const id of ['head', 'briggs', 'matron', 'rupert', 'hugo', 'minty', 'piers']) this.cast[id] = this.addActor(CAST[id]);
    this.cast.piers.addPhone();
    this.kids = KIDS.map(s => this.addActor(s));
    this.ext.scene.add(this.car.root);
    if (!new URLSearchParams(location.search).has('nomodels')) loadModel(carGlb).then(g => this.car.useModel(g.scene)).catch(e => console.warn('car model', e));
    this.hookInput();
    this.hookTouch();
    this.hookPhone();
    addEventListener('resize', () => this.resize());
    this.resize();
    this.showTitle();
    requestAnimationFrame(n => this.loop(n));
    (window as unknown as { __game: Game }).__game = this;
    (window as unknown as { __audio: typeof audio }).__audio = audio;
    // full screen button, top right of the main menu, in the school's navy and gold
    const fsb = (window as unknown as { FSB?: { when(f: () => boolean): void; style(o: Record<string, string | number>): void } }).FSB;
    fsb?.style({ bg: 'rgba(22,32,66,.85)', fg: '#f3d98b', border: '2px solid #c9a24a', radius: '6px' });
    fsb?.when(() => this.mode === 'title');
  }

  // ---------------------------------------------------------------------------------------------- plumbing
  addActor(s: Spec): Character {
    const c = new Character(s);
    c.onStep = foot => {
      if (!this.inScene(c)) return;
      const d = c.root.getWorldPosition(new THREE.Vector3()).distanceTo(this.cam.position);
      if (d > 14) return;
      const surf = this.key === 'ext' ? (c.root.position.z < 6.8 && Math.abs(c.root.position.x) < 6 ? 'stone' : 'gravel') : this.key === 'office' || this.key === 'dorm' || this.key === 'class' || this.key === 'prefects' ? 'wood' : 'stone';
      audio.step(surf, foot, Math.min(1, 2.2 / Math.max(1, d)) * (c === this.kid ? 1 : 0.8));
    };
    this.actors.push(c);
    const url = new URLSearchParams(location.search).has('nomodels') ? undefined : MODELS[s.model ?? s.id];
    if (url && s.model) {
      // a background pupil: a copy of a pristine (never posed) parse of that model, with its own materials
      pristine(url).then(g => {
        const sc = SkeletonUtils.clone(g.scene);
        const tint = new THREE.Color(s.tint ?? '#ffffff');
        sc.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.material = (Array.isArray(m.material) ? m.material.map(x => x.clone()) : m.material.clone()) as THREE.Material; const mm = m.material as THREE.MeshStandardMaterial; if (mm.color) mm.color.multiply(tint); } });
        const body = new SkinnedBody(c, sc, { yaw: modelYaw(s.model!) }); body.attachClips(g.animations);
        this.bodies.set(c, body);
        if (c.bag) c.bag.visible = false;
      }).catch(e => console.warn('extra', s.id, e));
    } else if (url) loadModel(url).then(g => {
      // Tripo exports face +X; the rig faces +Z
      const body = new SkinnedBody(c, g.scene, { yaw: modelYaw(s.id) }); body.attachClips(g.animations);
      this.bodies.set(c, body);
      if (c.bag) c.bag.visible = false;   // the rig's rucksack was sized for the old figure
    }).catch(e => console.warn('model', s.id, e));
    return c;
  }
  bodies = new Map<Character, SkinnedBody>();
  sceneOf(k: Key): THREE.Scene { return k === 'ext' ? this.ext.scene : this.rooms[k].scene; }
  get scene(): THREE.Scene { return this.sceneOf(this.key); }
  inScene(c: Character): boolean { let o: THREE.Object3D | null = c.root; while (o) { if (o === this.scene) return true; o = o.parent; } return false; }
  setScene(k: Key): void {
    if (k !== this.key) this.xfade(0.8);
    this.key = k;
    this.scene.add(this.marker);
  }
  put(c: Character, k: Key, x: number, z: number, heading = 0, y?: number): Character {
    this.sceneOf(k).add(c.root);
    const gy = y ?? (k === 'ext' ? this.ext.groundY(x, z) : 0);
    c.place(x, z, heading, gy);
    c.ground = k === 'ext' ? this.ext.stepY : undefined;
    c.speed = 0; c.move = null; c.sitting = 0; c.setPose('idle'); c.setExpr('neutral'); c.lookTarget = null; c.talking = false; c.lean = 0; c.twist = 0;
    return c;
  }
  /** Dissolve: freeze the frame on screen as it is now and fade it out over whatever is drawn next. */
  snap: HTMLCanvasElement | null = null;
  lastX = -1;
  xfade(secs: number): void {
    const now = performance.now();
    if (now - this.lastX < 120 || this.mode === 'title' || this.mode === 'select' || this.mode === 'cast') return;
    if (parseFloat(getComputedStyle(this.ui.fadeEl).opacity) > 0.4) return; // already black: nothing to dissolve from
    this.lastX = now;
    const cv = this.renderer.domElement;
    if (!this.snap) {
      this.snap = document.createElement('canvas');
      Object.assign(this.snap.style, { position: 'fixed', left: '0', top: '0', width: '100%', height: '100%', pointerEvents: 'none', opacity: '0' });
      cv.after(this.snap);
    }
    const sn = this.snap, w = Math.max(2, Math.round(cv.width / 2)), h = Math.max(2, Math.round(cv.height / 2));
    if (sn.width !== w || sn.height !== h) { sn.width = w; sn.height = h; }
    this.draw();   // the drawing buffer is still valid within this task
    sn.getContext('2d')!.drawImage(cv, 0, 0, w, h);
    sn.style.transition = 'none'; sn.style.opacity = '1';
    void sn.offsetWidth;
    sn.style.transition = `opacity ${secs}s ease-in-out`; sn.style.opacity = '0';
  }
  hide(...cs: Character[]): void { for (const c of cs) c.root.removeFromParent(); }
  resize(): void {
    this.renderer.setSize(innerWidth, innerHeight);
    this.post.setSize(innerWidth * this.renderer.getPixelRatio(), innerHeight * this.renderer.getPixelRatio());
    this.cam.aspect = innerWidth / innerHeight; this.cam.updateProjectionMatrix();
  }
  music(t: Track): void { audio.music(t); }
  saveSettings(): void { try { localStorage.setItem('ravenscourt.settings', JSON.stringify(this.settings)); } catch { /* private mode */ } }
  soundLabel(): string { return `Sound: ${this.settings.sound ? 'On' : 'Off'}`; }
  toggleSound(menu: { label(i: number, h: string): void }, idx: number): void {
    this.settings.sound = !this.settings.sound; this.saveSettings();
    audio.setVolumes(this.settings.sound ? 0.7 : 0, this.settings.sound ? 0.9 : 0);
    menu.label(idx, this.soundLabel());
  }

  // ---------------------------------------------------------------------------------------------- input
  hookInput(): void {
    const inp = this.input;
    inp.attachLook(this.renderer.domElement);
    inp.onGesture = () => audio.unlock();
    inp.onDevice = () => { this.ui.padMode = inp.padActive; };
    inp.onPause = () => this.togglePause();
    inp.onNav = (d: Nav) => this.nav(d);
    this.ui.onDialogTap = () => { if (!this.paused) this.dir.advance(); };
    this.hookCastDrag();
    // a tap or click anywhere during a cutscene moves the dialogue on
    this.renderer.domElement.addEventListener('pointerdown', () => { if (this.mode === 'cut' && !this.paused && !this.dir.choosing) { if (this.mashing) inp.pressAct(); else this.dir.advance(); } });
  }
  nav(d: Nav): void {
    if (this.paused) { if (d === 'back') this.togglePause(); else this.ui.pauseMenu.nav(d); return; }
    switch (this.mode) {
      case 'title': this.ui.titleMenu.nav(d); break;
      case 'select':
        if (d === 'left' || d === 'up') this.moveSel(-1);
        else if (d === 'right' || d === 'down') this.moveSel(1);
        else if (d === 'accept') this.pickKid(this.selIdx);
        else if (d === 'back') { audio.play('tick'); this.showTitle(); }
        break;
      case 'cut':
        if (this.dir.choosing && this.ui.choiceMenu) { this.ui.choiceMenu.nav(d); break; }
        if (d === 'accept') { if (!this.mashing) this.dir.advance(); }
        else if (d === 'back') this.togglePause();
        break;
      case 'cast':
        if (d === 'left' || d === 'up') this.castMove(-1);
        else if (d === 'right' || d === 'down' || d === 'accept') this.castMove(1);
        else if (d === 'back') this.closeCast();
        break;
      case 'end': this.ui.endMenu.nav(d); break;
      default: break;
    }
  }
  hookTouch(): void {
    const ui = this.ui, inp = this.input;
    let id = -1;
    const moveStick = (e: PointerEvent) => {
      const r = ui.stick.getBoundingClientRect();
      let x = (e.clientX - (r.left + r.width / 2)) / (r.width / 2), y = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
      const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
      inp.touchX = x; inp.touchY = -y;
      // drag well past the ring to run (and keep it there to sprint), like pushing a stick hard with run held
      inp.touchRun = l > 1.35;
      ui.knob.style.transform = `translate(${x * 60}%, ${y * 60}%)`;
    };
    ui.stick.addEventListener('pointerdown', e => { id = e.pointerId; ui.stick.setPointerCapture(id); moveStick(e); e.stopPropagation(); });
    ui.stick.addEventListener('pointermove', e => { if (e.pointerId === id) moveStick(e); });
    const end = (e: PointerEvent) => { if (e.pointerId !== id) return; id = -1; inp.touchX = inp.touchY = 0; inp.touchRun = false; ui.knob.style.transform = ''; };
    ui.stick.addEventListener('pointerup', end); ui.stick.addEventListener('pointercancel', end);
    ui.abtn.addEventListener('pointerdown', e => { e.stopPropagation(); inp.pressAct(); });
    ui.pbtn.addEventListener('pointerdown', e => { e.stopPropagation(); this.togglePause(); });
  }

  hookPhone(): void {
    const inp = this.input, d = this.dui;
    const toggle = () => {
      if (this.mode !== 'free' || this.paused) return;
      if (!this.day.phone) { d.toast('Phone', 'Mr Briggs has it. You get it back at lights out.'); audio.play('miss'); return; }
      d.openPhone(!d.phoneOpen); audio.play(d.phoneOpen ? 'pop' : 'tick');
      if (d.phoneOpen) this.paintPhone();
    };
    inp.onPhone = toggle; d.onPhoneButton = toggle;
    inp.onPhoneTab = dd => { if (d.phoneOpen) { d.cycleTab(dd); audio.play('tick'); this.paintPhone(); } };
    d.onTab = () => { audio.play('tick'); this.paintPhone(); };
    inp.onFreeBack = () => { if (d.phoneOpen) { d.openPhone(false); audio.play('tick'); return true; } return false; };
  }
  paintPhone(): void { this.dui.paintPhone(this.day, this.input.padActive, this.key === 'corridor' && this.mapPins ? this.mapPins() : []); }
  closePhone(): void { this.dui.openPhone(false); }
  // ---- Day One bookkeeping: standing with each group, conduct marks, the house group chat, the clock
  rep(c: Clique, n: number, why = ''): void {
    if (!n) return;
    this.day.rep[c] = Math.max(-5, Math.min(5, this.day.rep[c] + n));
    const name = CLIQUES.find(k => k.id === c)!.name;
    this.dui.toast('House standing', `${name} ${n > 0 ? '▲'.repeat(Math.min(2, n)) : '▼'.repeat(Math.min(2, -n))}${why ? ' · ' + why : ''}`, 'rep', 3.6);
  }
  goodwill(n: number, why = ''): void { this.day.goodwill += n; this.dui.toast('Staff goodwill', `${n > 0 ? '▲' : '▼'}${why ? ' · ' + why : ''}`, 'rep', 3.4); }
  conduct(n: number, why = ''): void {
    this.day.conduct = Math.min(5, this.day.conduct + n); this.dui.setConduct(this.day.conduct);
    this.dui.toast('Conduct mark', why || 'Noted by Mr Briggs.', 'rep', 4);
    if (this.day.conduct >= 5) this.dui.toast('The Bursar', 'Five conduct marks. Your scholarship is under review.', 'rep', 6);
  }
  chat(who: string, text: string, me = false): void {
    this.day.chat.push({ who, text, me });
    if (this.day.chat.length > 40) this.day.chat.shift();
    if (this.dui.phoneOpen) this.paintPhone();
    else if (this.day.phone) { this.dui.toast('Raven House 🐦 · ' + who, text); audio.play('pop', 0.5); }
  }
  setTime(ch: Chapter | number, where?: string): void {
    if (typeof ch === 'number') this.day.minutes = ch; else { this.day.minutes = TIMES[ch][0]; where = TIMES[ch][1]; }
    this.timeWhere = where ?? this.timeWhere;
    this.dui.setClock(clock(this.day.minutes), this.timeWhere);
  }
  timeWhere = '';
  /** Background pupils, made the first time they're needed. Never a copy of the pupil you're playing. */
  extra(i: number): Character {
    while (this.extras.length <= i) {
      const n = this.extras.length;
      const models = ['tobi', 'amara', 'ollie'].filter(m => m !== this.kid.spec.id);
      const m = models[n % models.length];
      const base = KIDS.find(k => k.id === m)!;
      const tints = ['#ffffff', '#f2e6ff', '#e6f0ff', '#fff0e0', '#eaffea', '#ffe8ec'];
      const c = this.addActor({ ...base, id: 'x' + n, name: 'Pupil', model: m, tint: tints[n % tints.length], scale: (base.scale ?? 1) * (0.93 + ((n * 37) % 11) / 100) });
      this.extras.push(c);
    }
    return this.extras[i];
  }
  /** Run a little scene in the middle of walking about, then hand control straight back. */
  async interlude(fn: () => Promise<void>): Promise<void> {
    if (this.mode !== 'free') return;
    this.closePhone();
    this.input.free = false; this.ui.prompt(null);
    await this.cutscene(fn);
    if (!this.freeDone) return;   // the scene ended the roam
    this.mode = 'free'; this.input.free = true; this.ui.letterbox(false); this.dir.handheld = 0; this.dir.release();
  }
  /** Walk through a door to another room while still walking about. */
  async goRoom(k: Key, x: number, z: number, heading: number, camBox?: THREE.Box3): Promise<void> {
    this.closePhone();
    this.input.free = false; this.ui.prompt(null);
    audio.play('door');
    await this.ui.fade(1, 0.35);
    this.setScene(k);
    const room = this.rooms[k as Exclude<Key, 'ext'>];
    this.put(this.kid, k, x, z, heading);
    this.area = { walk: room.walk, groundY: room.groundY, camBox };
    this.player?.behind();
    if (this.player) { this.player.update(1, this.input, this.cam, this.area); }
    void this.ui.fade(0, 0.35);
    this.input.free = this.mode === 'free';
  }

  togglePause(): void {
    if (this.mode !== 'cut' && this.mode !== 'free') return;
    this.paused = !this.paused;
    if (this.paused) {
      audio.car(0, 0);   // the engine must not drone on under the pause menu
      const items = [{ label: 'Carry on', act: () => this.togglePause() }];
      if (this.mode === 'cut') items.push({ label: 'Skip scene', act: () => { this.togglePause(); this.skip(); } });
      items.push({ label: this.soundLabel(), act: () => this.toggleSound(this.ui.pauseMenu, items.findIndex(i => i.label.startsWith('Sound'))) });
      items.push({ label: 'Back to title', act: () => { this.togglePause(); this.restart(); } });
      if (ARCADE) items.push({ label: 'Back to arcade', act: goToArcade });
      this.ui.pauseMenu.set(items);
      audio.play('tick');
    }
    this.ui.show('pause', this.paused);
  }
  skip(): void { this.dir.fast = true; this.dir.flush(); }
  restart(): void {
    this.chapterRun++;
    this.dir.fast = true; this.dir.flush(); this.dir.fast = false;
    this.ui.hideDialog(); this.ui.hideChoices(); this.ui.objective(null); this.ui.prompt(null); this.ui.mash(false); this.ui.letterbox(false);
    this.endFree();
    this.hot = []; this.mapPins = null; this.onSnap = null; this.closePhone();
    this.dui.showHud(false); this.dui.witTimer(false); this.dui.fightRing(false); this.dui.hearts(false); this.dui.linesShow(false); this.dui.lane.classList.remove('on');
    if (this.carCurve) { this.carCurve = null; audio.car(0, 0); }
    this.showTitle();
  }

  // ---------------------------------------------------------------------------------------------- title & select
  showTitle(): void {
    this.mode = 'title';
    this.ui.show('end', false); this.ui.show('select', false); this.ui.show('title', true);
    this.ui.fade(0, 0.8);
    this.setScene('ext');
    for (const c of this.actors) this.hide(c);
    this.car.root.visible = false;
    const saved = loadDay();
    const items: { label: string; act: () => void }[] = [];
    if (saved) items.push({ label: `Continue · ${KIDS[saved.kid].name}, ${clock(TIMES[saved.saved as Chapter][0])}`, act: () => this.continueDay(saved) });
    items.push({ label: saved ? 'New day' : 'Begin', act: () => this.showSelect() }, { label: 'Meet the cast', act: () => this.showCast() });
    const si = items.length;
    items.push({ label: this.soundLabel(), act: () => this.toggleSound(this.ui.titleMenu, si) });
    if (ARCADE) items.push({ label: 'Back to arcade', act: goToArcade });
    this.ui.titleMenu.set(items);
    this.dir.handheld = 0;
    // a slow drift past the front of the school
    const run = this.chapterRun;
    const drift = async () => {
      while (this.mode === 'title' && run === this.chapterRun) {
        await this.dir.move(V(-30, 9, 70), V(0, 22, 0), 22, 'inOut', 46, { p: V(30, 6, 64), l: V(0, 20, 0), fov: 46 });
        if (this.mode !== 'title') break;
        await this.dir.move(V(26, 2, 30), V(0, 34, -2), 18, 'inOut', 56, { p: V(-18, 1.5, 36), l: V(0, 26, -2), fov: 52 });
      }
    };
    void drift();
    this.music('title');
  }

  // ---------------------------------------------------------------------------------------------- cast viewer
  castIdx = 0; private castYaw = 0.5; private castDrag: number | null = null; private castSpin = 0;
  castRoot = new THREE.Group();
  castModels = new Map<string, Promise<THREE.Object3D>>();
  castModel(id: string, h: number): Promise<THREE.Object3D> {
    let p = this.castModels.get(id);
    if (!p) {
      p = loadModel(castUrl(id)!).then(g => {
        const m = g.scene;
        m.traverse(o => { const mesh = o as THREE.Mesh; if (mesh.isMesh) { mesh.castShadow = true; mesh.frustumCulled = false; } });
        m.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(m);
        const s = h / (box.max.y - box.min.y);
        const holder = new THREE.Group(), inner = new THREE.Group();
        inner.add(m); inner.rotation.y = modelYaw(id);
        inner.scale.setScalar(s); inner.position.y = -box.min.y * s;
        holder.add(inner);
        return holder;
      });
      this.castModels.set(id, p);
    }
    return p;
  }
  showCast(): void {
    this.mode = 'cast';
    this.ui.show('title', false); this.ui.show('cast', true);
    this.setScene('ext');
    for (const c of this.actors) this.hide(c);
    this.dir.flush();
    const gy = this.ext.groundY(0, 11.2);
    this.castRoot.position.set(0, gy, 11.2);
    this.ext.scene.add(this.castRoot);
    this.dir.cut(V(0, gy + 0.95, 16.4), V(0, gy + 0.62, 11.2), 34);
    this.ui.onCastMove = d => this.castMove(d);
    this.ui.onCastBack = () => this.closeCast();
    this.castMove(0);
  }
  castMove(d: number): void {
    if (d) audio.play('tick');
    this.castIdx = (this.castIdx + d + TRIPO_CAST.length) % TRIPO_CAST.length;
    const c = TRIPO_CAST[this.castIdx], idx = this.castIdx;
    this.ui.setCast(c.name, c.role, idx, TRIPO_CAST.length, true);
    this.castRoot.clear(); this.castYaw = 0.5;
    void this.castModel(c.id, c.h).then(m => {
      if (this.mode !== 'cast' || this.castIdx !== idx) return;
      this.castRoot.clear(); this.castRoot.add(m);
      this.ui.setCast(c.name, c.role, idx, TRIPO_CAST.length, false);
      // fetch the next one in the background so flicking through is quick
      const n = TRIPO_CAST[(idx + 1) % TRIPO_CAST.length]; void this.castModel(n.id, n.h);
    }).catch(e => { console.warn('cast', c.id, e); this.ui.setCast(c.name, 'Could not load this model', idx, TRIPO_CAST.length, false); });
  }
  closeCast(): void {
    audio.play('tick');
    this.castRoot.removeFromParent(); this.ui.show('cast', false);
    this.showTitle();
  }
  hookCastDrag(): void {
    const cv = this.renderer.domElement;
    cv.addEventListener('pointerdown', e => { if (this.mode === 'cast') { this.castDrag = e.clientX; this.castSpin = 0; } });
    addEventListener('pointermove', e => { if (this.mode === 'cast' && this.castDrag !== null) { const dx = e.clientX - this.castDrag; this.castDrag = e.clientX; this.castYaw += dx * 0.012; this.castSpin = Math.max(-3, Math.min(3, dx * 0.012 * 12)); } });
    const up = () => { this.castDrag = null; };
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
  }

  showSelect(): void {
    this.mode = 'select';
    this.ui.show('title', false); this.ui.show('select', true);
    this.setScene('ext');
    this.kids.forEach((k, i) => { this.put(k, 'ext', (i - 1) * 1.25, 11.2, 0); k.setExpr(i === 0 ? 'grin' : i === 1 ? 'happy' : 'nervous'); });
    this.ui.setCards(KIDS.map(k => ({ name: k.name, blurb: BLURBS[k.id] })), i => { if (i === this.selIdx) this.pickKid(i); else { this.selIdx = i; this.paintSel(); audio.play('tick'); } }, d => this.moveSel(d));
    this.dir.flush();
    this.dir.cut(V(0, 1.15, 17.2), V(0, 0.62, 11), 34);
    this.paintSel();
  }
  moveSel(d: number): void { this.selIdx = (this.selIdx + d + 3) % 3; audio.play('tick'); this.paintSel(); }
  paintSel(): void {
    this.ui.selCard(this.selIdx);
    this.kids.forEach((k, i) => { const on = i === this.selIdx; k.setPose(on ? 'wave' : 'idle'); k.waving = on; k.lookTarget = on ? this.cam.position.clone() : null; k.heading = on ? 0 : (i - this.selIdx) * -0.35; });
    const x = (this.selIdx - 1) * 1.25;
    void this.dir.move(V(x * 0.6, 1.15, 16.6), V(x * 0.75, 0.6, 11), 0.5, 'out', 33);
  }
  continueDay(d: DayState): void {
    this.ui.show('title', false);
    this.pickKid(d.kid, d.saved as Chapter, d);
  }
  pickKid(i: number, from?: Chapter, resume?: DayState): void {
    audio.play('chime');
    this.selIdx = i;
    this.day = resume ? { ...resume } : freshDay(i);
    this.dui.setConduct(this.day.conduct); this.dui.setPhoneOk(this.day.phone);
    this.kid = this.kids[i];
    const [ms, ds] = parents(this.kid.spec);
    if (this.mum) { this.actors.splice(this.actors.indexOf(this.mum), 1); this.actors.splice(this.actors.indexOf(this.dad), 1); this.hide(this.mum, this.dad); }
    this.mum = this.addActor({ ...ms, id: 'mum' });
    this.dad = this.addActor({ ...ds, id: 'dad' });
    this.kid.waving = false; this.kid.setPose('idle');
    this.ui.show('select', false);
    void this.chapter(from);
  }

  // ---------------------------------------------------------------------------------------------- free roam
  free(objective: string, area: Area, check: () => boolean, markerAt?: THREE.Vector3, tick?: (dt: number) => void): Promise<void> {
    if (!this.alive()) return Promise.resolve();
    this.mode = 'free';
    this.input.free = true;
    this.ui.letterbox(false); this.ui.objective(objective);
    this.dir.handheld = 0; this.dir.release();
    this.area = area; this.freeCheck = check; this.freeTick = tick ?? null;
    if (!this.player || this.player.c !== this.kid) this.player = new Player(this.kid);
    this.player.behind();
    if (markerAt) { this.marker.position.copy(markerAt); this.marker.visible = true; this.scene.add(this.marker); } else this.marker.visible = false;
    return new Promise(res => { this.freeDone = res; });
  }
  /** The nearest thing to do in reach gets the A prompt; A does it. With the camera up, A takes a photo. */
  hotTick(): void {
    const act = this.input.takeAct();
    if (this.dui.phoneOpen) {
      this.ui.prompt(null);
      if (this.dui.tab === 'map') this.paintPhone();
      if (act && this.dui.tab === 'camera') this.onSnap?.();
      return;
    }
    const p = this.kid.root.position;
    let best: (typeof this.hot)[number] | null = null, bd = 1e9, label: string | null = null;
    for (const h of this.hot) {
      if (h.key && h.key !== this.key) continue;
      const d = Math.hypot(h.at.x - p.x, h.at.z - p.z);
      if (d > h.r || d >= bd) continue;
      const l = h.label(); if (!l) continue;
      best = h; bd = d; label = l;
    }
    this.ui.prompt(label);
    if (act && best) { audio.play('tick'); best.act(); }
  }
  liveRun = -1;
  alive(): boolean { return this.liveRun === this.chapterRun; }
  endFree(): void {
    this.input.free = false; this.marker.visible = false; this.ui.objective(null); this.ui.prompt(null);
    this.freeCheck = null; this.freeTick = null; this.kid && (this.kid.speed = 0);
    this.hot = []; this.mapPins = null; this.onSnap = null; this.closePhone();
    const d = this.freeDone; this.freeDone = null; d?.();
  }

  // ---------------------------------------------------------------------------------------------- the car
  drive(curve: THREE.CatmullRomCurve3, from: number, to: number, speed: number): void {
    this.carCurve = curve; this.carD = from; this.carTarget = to; this.carSpeed = speed; this.carLen = curve.getLength();
  }
  carDist(): number { return this.carD; }
  untilCar(d: number): Promise<void> { return this.dir.task(() => this.carD >= d || !this.carCurve); }
  seat(c: Character, which: 'driver' | 'mum' | 'rear'): void {
    this.car.body.add(c.root);
    const s = this.car.seats[which];
    c.place(s.x, s.z, 0, s.y); c.sitting = 1; c.sitH = this.car.sitH; c.speed = 0; c.setPose(which === 'driver' ? 'hold' : 'idle');
    c.update(1); // settle into the seat at once
  }

  // ---------------------------------------------------------------------------------------------- Chapter One
  async chapter(from?: Chapter): Promise<void> {
    const run = ++this.chapterRun;
    this.liveRun = run;
    const alive = () => run === this.chapterRun;
    this.stoodUp = this.day.stoodUp; this.officeChoice = this.day.office;
    const at = ORDER.indexOf(from ?? 'drive');
    await this.ui.fade(1, 0.6);
    if (!alive()) return;
    this.mode = 'cut';
    this.dui.showHud(true);
    if (at <= 4) await this.chapterOne(at, alive);
    if (!alive()) return;
    this.day.stoodUp = this.stoodUp; this.day.office = this.officeChoice;
    for (const c of this.actors) this.hide(c);
    const D1 = this.dayone;
    const parts: [Chapter, () => Promise<void>][] = [['dorm', () => D1.dorm()], ['latin', () => D1.latin()], ['lunch', () => D1.lunch()], ['roam', () => D1.roam()], ['night', () => D1.night()]];
    for (const [ch, fn] of parts) {
      if (at > ORDER.indexOf(ch)) continue;
      this.mode = 'cut';
      this.setTime(ch);
      await fn();
      if (!alive()) return;
      for (const c of this.actors) this.hide(c);
    }
    this.showEnd();
  }
  async chapterOne(at: number, alive: () => boolean): Promise<void> {
    this.setTime('drive');
    if (at <= 0) await this.scene1();
    else { for (const c of this.actors) this.hide(c); this.car.root.visible = false; this.put(this.kid, 'ext', -1.95, 14.2, Math.PI); this.put(this.cast.briggs, 'ext', 0.9, 3.4, 0, 1.2); this.ui.fade(0, 0.2); }
    if (!alive()) return;
    this.wearBag(this.kid);
    this.setTime('door');
    if (at <= 1) await this.roamToDoor();
    if (!alive()) return;
    this.mode = 'cut';
    this.setTime('office');
    if (at <= 2) await this.scene2(at === 2);
    if (!alive()) return;
    this.setTime('corridor');
    if (at <= 3) await this.roamCorridor();
    if (!alive()) return;
    this.mode = 'cut';
    if (at === 4) { await this.roamCorridorSetup(); this.put(this.kid, 'corridor', 0, 12.2, 0); }
    this.setTime('bully');
    await this.scene3();
  }

  /** The kid's satchel worn across the body: the bag rides on the right hip, the strap over the left shoulder. */
  wearBag(c: Character): void {
    const bag = this.satchel;
    const hx = Math.abs(c.hip[1].position.x) || 0.1;
    c.hips.add(bag); bag.visible = true;
    bag.position.set(-hx - 0.2, -0.04, -0.07); bag.rotation.set(0, -Math.PI / 2 + 0.22, 0.06);
    bag.scale.setScalar(0.92);
    // On a real 3D model the bag and strap ride on the model's own hips and chest bones (its motion-capture walk
    // moves differently from the hidden rig); the rig's groups are the fallback.
    const body = this.bodies.get(c);
    this.bagStrap?.removeFromParent();
    c.root.updateMatrixWorld(true);
    if (body) {
      const d = body.bones.hips.getWorldPosition(new THREE.Vector3()).sub(c.hips.getWorldPosition(new THREE.Vector3()));
      d.y = 0;
      bag.position.add(c.hips.worldToLocal(c.hips.getWorldPosition(new THREE.Vector3()).add(d)));
      body.bones.hips.attach(bag);
    }
    // strap: a tube from the top of the bag, up across the chest, over the far shoulder and down the back,
    // built in the chest's space so it bends with the body
    const chest: THREE.Object3D = body ? body.bones.spine2 : c.spine;
    const H = c.height / (c.spec.scale ?? 1), zf = 0.185 * H / 1.6;
    const toS = (v: THREE.Vector3) => chest.worldToLocal(v);
    const sh = (body ? body.bones.lArm : c.sh[0]).getWorldPosition(new THREE.Vector3()), shR = (body ? body.bones.rArm : c.sh[1]).getWorldPosition(new THREE.Vector3());
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(c.root.quaternion), fw = new THREE.Vector3(0, 0, 1).applyQuaternion(c.root.quaternion);
    // the model's chest depth: from its spine to the front of the jacket is about zf, the back a little less
    const mid = sh.clone().lerp(shR, 0.5);
    const pts = [
      bag.localToWorld(new THREE.Vector3(0.1, 0.12, 0)),
      mid.clone().addScaledVector(up, -0.36 * H / 1.6).addScaledVector(fw, zf * 1.32).lerp(shR, 0.35),
      mid.clone().addScaledVector(up, -0.2 * H / 1.6).addScaledVector(fw, zf * 1.46),
      mid.clone().addScaledVector(up, -0.05 * H / 1.6).addScaledVector(fw, zf * 1.34).lerp(sh, 0.55),
      sh.clone().addScaledVector(up, 0.05 * H / 1.6).addScaledVector(fw, 0.03),
      sh.clone().addScaledVector(up, 0.0).addScaledVector(fw, -zf * 0.62),
      mid.clone().addScaledVector(up, -0.25 * H / 1.6).addScaledVector(fw, -zf * 0.78).lerp(shR, 0.2),
      bag.localToWorld(new THREE.Vector3(-0.1, 0.12, 0)),
    ].map(toS);
    // built in the chest's space, which may be scaled (the model was sized to the rig): keep the strap 16 mm thick
    const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.016 / chest.getWorldScale(new THREE.Vector3()).x, 6, false);
    const st = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#4a2c16', roughness: 0.8 }));
    st.castShadow = true; this.bagStrap = st; chest.add(st);
    st.userData.prop = true; bag.userData.prop = true;
  }
  bagStrap: THREE.Mesh | null = null;
  /** The bag comes off the kid (Minty takes it). */
  dropStrap(): void { this.bagStrap?.removeFromParent(); }

  /** Run part of the script as a skippable cutscene. */
  async cutscene(fn: () => Promise<void>): Promise<void> {
    this.mode = 'cut'; this.input.free = false;
    this.ui.letterbox(true);
    this.ui.skipHint(this.input.padActive ? 'Menu: skip' : 'Esc: skip');
    this.dir.handheld = 0.7;
    try { await fn(); } finally { this.dir.fast = false; this.ui.hideDialog(); this.ui.skipHint(''); }
  }

  line(c: Character | null, text: string, expr?: Expr, o: { pose?: Pose; look?: Character | THREE.Vector3 | null; auto?: number; name?: string } = {}): Promise<void> {
    if (!this.alive()) return Promise.resolve();
    if (c) {
      if (expr) c.setExpr(expr);
      if (o.pose) c.setPose(o.pose);
      if (o.look !== undefined) c.lookTarget = o.look === null ? null : o.look instanceof THREE.Vector3 ? o.look : o.look.head.getWorldPosition(new THREE.Vector3());
    }
    const name = o.name ?? (c ? (c === this.kid ? c.spec.name : c === this.mum ? 'Mum' : c === this.dad ? 'Dad' : c.spec.id === 'head' ? 'The Headmaster' : c.spec.name) : null);
    return this.dir.say(c, name, text, { auto: o.auto });
  }
  kl(key: string): string { return KID_LINES[this.kid.spec.id][key]; }
  /** A camera position defined in a character's own space (x right, y up, z forward), recomputed every frame. */
  rel(c: Character, x: number, y: number, z: number): () => THREE.Vector3 {
    return () => { const r = c.root; const h = r.rotation.y; const p = r.getWorldPosition(new THREE.Vector3()); return p.add(V(-x * Math.cos(h) + z * Math.sin(h), y, x * Math.sin(h) + z * Math.cos(h))); };
  }
  headOf(c: Character, dy = 0): () => THREE.Vector3 { return () => c.head.getWorldPosition(new THREE.Vector3()).add(V(0, dy, 0)); }
  inCar(x: number, y: number, z: number): () => THREE.Vector3 { return () => this.car.root.localToWorld(V(x, y, z)); }

  // ------------------------------------------------------------ 1. arrival
  async scene1(): Promise<void> {
    const kid = this.kid, mum = this.mum, dad = this.dad, D = this.dir, ext = this.ext;
    this.setScene('ext');
    for (const c of this.actors) this.hide(c);
    this.car.root.visible = true;
    this.car.rearDoor.rotation.y = 0; this.car.frontDoor.rotation.y = 0;
    this.seat(dad, 'driver'); this.seat(mum, 'mum'); this.seat(kid, 'rear');
    kid.setExpr('nervous'); mum.setExpr('happy'); dad.setExpr('happy');
    this.put(this.cast.briggs, 'ext', 0.9, 3.4, 0, 1.2); this.cast.briggs.setPose('clipboard');
    this.drive(ext.carPath, 0, ext.carPath.getLength(), 12);
    this.car.follow(ext.carPath, 0, 0.016);
    this.music('title');

    await this.cutscene(async () => {
      D.handheld = 0.2; // a steady camera for the drive
      // high over the drive, the car tiny, the school vast at the end of the avenue
      D.cut(V(10, 34, 300), V(0, 26, 0), 42);
      void this.ui.fade(0, 1.4);
      this.ui.place('RAVENSCOURT COLLEGE', 'Berkshire. The first day of the Michaelmas term.', 4.5);
      await D.move(V(5, 11, 205), V(0, 24, 0), 7.0, 'inOut', 40);
      // through the windscreen: the family inside
      D.cut(this.inCar(0.15, 1.42, 2.7), this.inCar(-0.05, 1.12, -0.2), 38);
      await this.line(dad, 'Here we are, then. Ravenscourt!', 'grin', { look: null });
      kid.lookTarget = V(-60, 20, 0);
      await this.line(mum, 'Oh, look at it. It\'s like a castle.', 'happy');
      await this.line(dad, 'Eleven prime ministers went here, you know. Eleven!', 'grin');
      D.cut(this.inCar(-1.75, 1.28, -0.45), this.headOf(kid, -0.04), 34);
      kid.lookTarget = null;
      await this.line(kid, this.kl('good'), 'nervous');
      D.cut(this.inCar(0.45, 1.4, 2.4), this.inCar(-0.2, 1.15, -0.5), 34);
      await this.line(mum, 'You\'re going to be brilliant. You\'ll make loads of friends.', 'kind', { look: kid });
      D.cut(this.inCar(-0.5, 1.4, 2.4), this.inCar(-0.25, 1.15, -0.3), 34);
      await this.line(dad, 'And it\'s all paid for by the scholarship. So... don\'t break anything.', 'happy');
      // through the gates
      if (this.carDist() < 95) { D.cut(V(-3.3, 1.35, 182), this.inCar(0, 0.9, 1), 40); await this.untilCar(118); }
      D.cut(V(-14, 1.4, 50), this.inCar(0, 0.9, 0), 34);
      this.ui.place('', '', 0.1);
      await this.untilCar(this.carLen - 26);
      D.cut(V(-9, 1.0, 27), this.inCar(0, 0.8, 0), 40);
      await D.task(() => this.carD >= this.carLen - 0.01);
      this.music('none');
      await D.wait(0.5);
      // the door opens: out steps our pupil
      D.cut(V(-4.4, 1.0, 12.6), V(-1.9, 0.9, 15.4), 40);
      audio.play('carDoor');
      await D.task(dt => { this.car.rearDoor.rotation.y = Math.min(1.15, this.car.rearDoor.rotation.y + dt * 3); return this.car.rearDoor.rotation.y >= 1.15; });
      // out of the car properly: swivel on the seat to face the door, duck under the roof, feet down on the
      // gravel, stand up clear of the door, then a step away and the door shuts behind
      const car = this.car, ex = car.exit;
      const local = (v: THREE.Vector3) => car.body.localToWorld(v.clone());
      const hc = car.root.rotation.y;
      this.put(kid, 'ext', 0, 0, hc);
      const seatW = car.seatWorld('rear');
      kid.place(seatW.x, seatW.z, hc, seatW.y); kid.sitting = 1; kid.sitH = car.sitH; kid.update(1);
      kid.setExpr('nervous');
      const out = hc - Math.PI / 2; // facing the door (the car's right)
      const lerpV = (a: THREE.Vector3, b: THREE.Vector3, t: number) => a.clone().lerp(b, t);
      const ease = (t: number) => t * t * (3 - 2 * t);
      const anim = (dur: number, fn: (k: number) => void) => { let t = 0; return D.task(dt => { t = Math.min(dur, t + (D.fast ? dur : dt)); fn(ease(t / dur)); return t >= dur; }); };
      // 1. swivel round and shuffle to the edge of the seat
      const p0 = seatW.clone(), p1 = local(new THREE.Vector3(-0.6, car.seats.rear.y, -0.66));
      await anim(0.7, k => { kid.root.position.copy(lerpV(p0, p1, k)); kid.heading = hc + (out - hc) * k; kid.root.rotation.y = kid.heading; });
      // 2. duck the head, feet out over the sill
      const p2 = local(ex.sill);
      await anim(0.55, k => { kid.root.position.copy(lerpV(p1, p2, k)); kid.lean = 0.42 * k; });
      // 3. stand up out of the gap: rise as the body moves out past the door line
      const stand = local(ex.stand); stand.y = ext.groundY(stand.x, stand.z);
      await anim(0.9, k => {
        kid.root.position.copy(lerpV(p2, stand, Math.min(1, k * 1.15)));
        kid.root.position.y = p2.y + (stand.y - p2.y) * Math.min(1, k * 1.6);
        kid.sitting = 1 - k; kid.lean = 0.42 * (1 - k) + 0.12 * Math.sin(k * Math.PI);
      });
      kid.sitting = 0; kid.lean = 0;
      // 4. the open door is in the way (it swings out ahead of the gap): step back clear of it, round its end,
      // turn to it and push it shut, then set off past it towards the school
      D.handheld = 0.6;
      const gy = (x: number, z: number) => ext.groundY(x, z);
      const lp = (x: number, z: number): [number, number] => { const v = local(new THREE.Vector3(x, 0, z)); return [v.x, v.z]; };
      await D.walk(kid, [lp(-1.6, -0.98), lp(-2.08, -0.9)], 0.9, gy);
      const tip = local(new THREE.Vector3(-1.62, 0, -0.62)); // a hand's reach along the door from its end
      const h0 = kid.heading, h1 = Math.atan2(tip.x - kid.root.position.x, tip.z - kid.root.position.z);
      const dh = Math.atan2(Math.sin(h1 - h0), Math.cos(h1 - h0));
      await anim(0.45, k => { kid.heading = h0 + dh * k; kid.root.rotation.y = kid.heading; });
      kid.setPose('push');
      await D.wait(0.25);
      { const d0 = car.rearDoor.rotation.y; let t = 0;
        await D.task(dt => { t = Math.min(0.5, t + (D.fast ? 0.5 : dt)); const k = t / 0.5; car.rearDoor.rotation.y = d0 * (1 - k * k); return t >= 0.5; }); }
      car.rearDoor.rotation.y = 0;
      audio.play('carDoor', 0.8);
      await D.wait(0.3);
      kid.setPose('none');
      await D.walk(kid, [lp(-2.1, 0.4), [-1.95, 14.2]], 1.2, gy, Math.PI);
      // ...and looks up
      const tower = ext.spots.towerTop;
      kid.lookTarget = tower.clone(); kid.setExpr('surprised');
      D.cut(this.rel(kid, 0.25, 1.0, 1.25), this.headOf(kid, 0.02), 36);
      await D.wait(1.6);
      this.music('wonder');
      // the crane: behind the pupil, tilting up and up the front of the school to the tower top
      const behind = this.rel(kid, -0.3, 0.62, -0.85);
      const camP = behind();
      const dirToTower = V(tower.x - camP.x, 0, tower.z - camP.z).normalize();
      const up = (el: number) => camP.clone().add(dirToTower.clone().multiplyScalar(Math.cos(el) * 10)).add(V(0, Math.sin(el) * 10, 0));
      D.cut(this.rel(kid, -0.25, 0.95, -0.8), up(0.18), 48);
      await D.move(camP, up(0.98), 7.5, 'inOut', 64);
      audio.play('bell');
      setTimeout(() => audio.play('caw', 0.8), 900);
      await D.wait(1.2);
      // far behind and low on the gravel: one small new pupil under the whole front of the school
      D.cut(V(-3.4, 0.35, 25.5), V(-0.6, 24, 0), 60);
      await D.move(V(-3.0, 0.45, 23.2), V(-0.5, 25, 0), 4.2, 'inOut', 58);
      D.cut(this.rel(kid, 0.15, 1.35, 1.05), this.headOf(kid, 0.08), 38);
      await this.line(kid, this.kl('whoa'), 'surprised', { auto: 1.6 });
      await D.wait(0.6);
      audio.play('bell', 0.6);
      // goodbyes
      this.put(mum, 'ext', -3.3, 14.8, Math.PI / 2 + 0.3); this.put(dad, 'ext', -0.4, 15.1, -Math.PI / 2 - 0.2);
      kid.lookTarget = null; kid.faceTowards(-3.3, 14.8);
      D.cut(V(-1.9, 1.25, 10.4), V(-1.9, 0.95, 14.5), 40);
      this.music('calm');
      mum.setExpr('kind'); dad.setExpr('happy');
      await D.walk(mum, [[-2.5, 14.3]], 1.2, () => 0);
      mum.faceTowards(kid.root.position.x, kid.root.position.z); kid.faceTowards(-2.5, 14.3);
      // Dad brings the bag round from the boot: Mum's letter is in it
      const bag = this.satchel; dad.hands[1].add(bag); bag.visible = true; bag.position.set(0, -0.2, 0.06); bag.rotation.set(0.3, 0, 0.2); bag.scale.setScalar(1);
      dad.setPose('hold');
      await D.walk(dad, [[-1.15, 14.85]], 1.0, () => 0);
      dad.faceTowards(kid.root.position.x, kid.root.position.z); kid.faceTowards(dad.root.position.x, dad.root.position.z);
      D.cut(this.rel(kid, -0.45, 1.3, -0.9), this.headOf(dad, -0.12), 36);   // over the far shoulder: Mum stands at the near one
      await this.line(dad, 'Don\'t forget your bag. Mum\'s put a letter in the front pocket. Read it tonight, not now.', 'kind', { look: kid, pose: 'present' });
      this.wearBag(kid); audio.play('grab'); dad.setPose('idle');
      await this.line(kid, 'Got it. Thanks, Dad.', 'happy', { look: dad, auto: 1.4 });
      kid.faceTowards(mum.root.position.x, mum.root.position.z);
      D.cut(V(-1.9, 1.25, 10.4), V(-1.9, 0.95, 14.5), 40);
      await this.line(mum, 'And I made you flapjacks. They\'re in the tin, in your bag. Don\'t eat them all at once.', 'kind', { look: kid, pose: 'present' });
      mum.setPose('idle');
      // how do you say goodbye, with half the school watching from the windows?
      D.cut(this.rel(kid, 0.5, 1.35, -1.2), this.headOf(mum, -0.1), 38);
      const pick = this.alive() ? await this.dir.choose('Say goodbye to Mum', ['Give her a big hug', 'A quick wave', 'Play it cool']) : 1;
      this.day.goodbye = (['hug', 'wave', 'cool'] as const)[pick];
      D.cut(V(-1.9, 1.25, 10.4), V(-1.9, 0.95, 14.5), 40);
      if (pick === 0) {
        mum.setPose('hug'); kid.setPose('hug'); kid.setExpr('sad');
        await this.line(mum, 'Oh, come here. Phone us tonight. And eat a vegetable.', 'kind', { look: kid });
        mum.setPose('idle'); kid.setPose('idle');
      } else if (pick === 1) {
        kid.setPose('wave'); kid.waving = true; kid.setExpr('happy');
        await this.line(mum, 'A wave? Is that all I get? Fine. Phone us tonight.', 'kind', { look: kid });
        kid.setPose('idle'); kid.waving = false;
      } else {
        kid.setPose('pocket'); kid.setExpr('cold');
        await this.line(kid, 'Mum. People are looking. I\'m fine.', 'cold', { look: mum });
        mum.setExpr('sad');
        await this.line(mum, 'Right. Course. Too cool for your mum now.', 'sad', { look: kid });
        kid.setPose('idle');
      }
      await D.walk(mum, [[-2.9, 14.6]], 0.8, () => 0);
      kid.faceTowards(dad.root.position.x, dad.root.position.z); dad.faceTowards(kid.root.position.x, kid.root.position.z);
      await D.wait(0.3);
      D.cut(this.rel(kid, 0.45, 1.3, -0.9), this.headOf(dad, -0.12), 36);
      await this.line(dad, 'Chin up. Shoulders back. You belong here as much as anyone.', 'kind', { look: kid, pose: 'point' });
      dad.setPose('idle');
      await this.line(kid, this.kl('ok'), 'happy', { look: dad });
      // they drive away; a wave from the gravel
      this.hide(mum, dad);
      this.seat(dad, 'driver'); this.seat(mum, 'mum');
      dad.setExpr('happy'); mum.setExpr('sad');
      audio.play('carDoor'); setTimeout(() => audio.play('carDoor', 0.8), 250);
      kid.faceTowards(-6, 18); kid.setExpr('sad');
      D.cut(this.rel(kid, 0.45, 1.25, -1.6), V(-5, 0.8, 18), 44);
      await D.wait(0.6);
      this.drive(ext.carExit, 0, ext.carExit.getLength(), 7);
      kid.setPose('wave'); kid.waving = true;
      await D.move(this.rel(kid, 0.6, 1.4, -2.2), V(-9, 1, 40), 6.5, 'inOut', 40);
      await this.line(kid, this.kl('bye'), 'sad', { auto: 1.4 });
      kid.setPose('idle'); kid.waving = false;
      await D.wait(1);
      audio.play('caw');
      kid.faceTowards(0, 0); kid.setExpr('nervous');
    });
    // whatever was skipped, leave the world in the right state
    this.carCurve = null; audio.car(0, 0); this.car.root.visible = false; this.hide(this.mum, this.dad);
    if (!this.inScene(kid)) this.put(kid, 'ext', -1.95, 14.2, Math.PI);
    kid.setPose('idle'); kid.waving = false; kid.lookTarget = null; kid.sitting = 0; kid.root.position.y = 0;
    this.put(this.cast.briggs, 'ext', 0.9, 3.4, 0, 1.2); this.cast.briggs.setPose('clipboard');
    this.ui.fade(0, 0.3);
  }

  // ------------------------------------------------------------ 2. up to the door
  async roamToDoor(): Promise<void> {
    const kid = this.kid, ext = this.ext;
    kid.faceTowards(0, 0, true);
    this.music('wonder');
    const box = new THREE.Box3(V(-30, 0.4, 1.6), V(30, 40, 60));
    await this.free('Go up to the main door', { walk: ext.walk, groundY: ext.groundY, camBox: box }, () => kid.root.position.z < 8.4 && Math.abs(kid.root.position.x) < 5.8, V(0, 3.2, 4));
  }

  // ------------------------------------------------------------ 3. Briggs, the tour, the Headmaster
  async scene2(officeOnly = false): Promise<void> {
    const kid = this.kid, D = this.dir, br = this.cast.briggs, head = this.cast.head;
    const hall = this.rooms.hall, cor = this.rooms.corridor, off = this.rooms.office;
    this.endFree();
    await this.cutscene(async () => {
      const ext = this.ext;
      if (officeOnly) { await this.officeScene(); return; }
      br.faceTowards(kid.root.position.x, kid.root.position.z);
      await D.walk(kid, [[Math.max(-3, Math.min(3, kid.root.position.x)), 7.0]], 1.4, (x, z) => ext.groundY(x, z), Math.PI);
      D.cut(V(-4.6, 1.7, 6.0), V(0.3, 1.45, 5.1), 40);
      br.setPose('clipboard'); br.lookTarget = null;
      await this.line(br, 'Name?', 'bored');
      kid.lookTarget = br.head.getWorldPosition(new THREE.Vector3());
      await this.line(kid, this.kl('name'), 'nervous');
      br.lookTarget = kid.head.getWorldPosition(new THREE.Vector3());
      D.cut(this.rel(br, 0.35, 1.55, 1.3), this.headOf(br, -0.05), 36);
      await this.line(br, 'Mm. The scholarship one.', 'cold', { pose: 'write' });
      await this.line(br, 'Mr Briggs. Housemaster. You\'re in Raven House. The Headmaster wants to see you.', 'bored', { pose: 'clipboard' });
      await this.line(br, 'Keep up.', 'cold', { auto: 1 });
      // the great doors swing open
      const doors = (ext.scene.userData as { doors: THREE.Group[] }).doors;
      audio.play('door');
      D.cut(V(1.5, 0.9, 12.5), V(0, 4.2, 1.5), 44);
      void D.walk(br, [[0, 2.0], [0.3, -4.8]], 1.5, (x, z) => ext.groundY(x, z));
      await D.task(dt => { doors[0].rotation.y = Math.min(1.5, doors[0].rotation.y + dt * 1.1); doors[1].rotation.y = -doors[0].rotation.y; return doors[0].rotation.y >= 1.5; });
      // follow the kid up the last steps and in through the doors
      void D.walk(kid, [[0, 3], [-0.1, -2.6]], 1.35, (x, z) => ext.groundY(x, z));
      await D.wait(0.5);
      D.cut(V(0.8, 2.4, 9.2), V(0, 2.1, -2.5), 42);
      { let t = 0; await D.task(dt => (t += dt) > 6 || kid.root.position.z < -1.2); }
      audio.play('whoosh');
      this.xfade(0.9);
      doors[0].rotation.y = 0; doors[1].rotation.y = 0;
      // ---- the whirlwind tour
      this.music('tour');
      this.setScene('hall');
      this.put(br, 'hall', 0, 1.5, 0); this.put(kid, 'hall', 0, -0.6, 0);
      D.cut(V(-3.6, 1.35, 10.5), V(0.6, 2.3, 2.6), 50);
      void D.walk(br, [[0, 30]], 2.6); void D.walk(kid, [[0.2, 30]], 2.7);
      kid.setExpr('surprised'); kid.lookTarget = V(-7, 6, 14);
      this.ui.place('The Great Hall', 'Founded 1440. Ceiling restored 1440 and a bit.', 3);
      await this.line(br, 'Great Hall. Breakfast at seven. Late at seven-oh-one.', 'bored', { auto: 2.4 });
      D.cut(V(5.5, 11, 36), V(0, 0.5, 16), 40);
      kid.lookTarget = V(0, 12, 30);
      await D.wait(1.6);
      audio.play('whoosh');
      // corridor, the other way, towards the study
      this.setScene('corridor');
      this.put(br, 'corridor', 0.3, 30, Math.PI); this.put(kid, 'corridor', 0.1, 32.2, Math.PI);
      D.cut(V(-1.2, 0.9, 12), V(0, 1.3, 26), 52);
      void D.walk(br, [[0.3, 2.2]], 2.6); void D.walk(kid, [[0.1, 3.4]], 2.5);
      kid.lookTarget = null;
      await this.line(br, 'Classrooms. Library\'s out of bounds. Chapel\'s compulsory.', 'bored', { auto: 2.6 });
      kid.setExpr('nervous');
      D.cut(V(1.4, 1.2, 4.8), V(0, 1.2, 14), 44);
      await this.line(kid, 'Which... one\'s... which?', 'nervous', { auto: 1.6 });
      await this.line(br, 'You\'ll learn.', 'cold', { auto: 1.2 });
      await D.task(() => br.speed === 0 && kid.speed === 0);
      br.faceTowards(0, 0); kid.faceTowards(0, 0);
      D.cut(V(-1.2, 1.4, 6.4), V(0, 1.3, 1.5), 40);
      this.music('none', );
      br.setPose('reach'); audio.play('thud', 0.5); await D.wait(0.35); audio.play('thud', 0.5); await D.wait(0.35); audio.play('thud', 0.5);
      br.setPose('idle');
      br.faceTowards(kid.root.position.x, kid.root.position.z); kid.faceTowards(br.root.position.x, br.root.position.z);
      await this.line(br, 'In you go.', 'bored', { look: kid });
      D.cut(this.rel(kid, 0.3, 1.25, 1.2), this.headOf(kid), 38);
      await this.line(kid, this.kl('tour'), 'surprised', { look: br });
      D.cut(this.rel(br, -0.3, 1.6, 1.4), this.headOf(br), 36);
      await this.line(br, 'That was the tour.', 'cold', { auto: 1.6 });
      audio.play('door');
      await this.ui.fade(1, 0.5);
      await this.officeScene();
    });
    this.ui.fade(1, 0.1);
    this.hide(head);
  }

  async officeScene(): Promise<void> {
    const kid = this.kid, D = this.dir, br = this.cast.briggs, head = this.cast.head;
    {
      // ---- the Headmaster's study
      this.setScene('office');
      this.hide(br);
      this.put(kid, 'office', 0, 3.4, Math.PI); this.put(head, 'office', 0.9, -3.45, Math.PI);
      head.setPose('behind');
      this.music('office');
      D.cut(V(-2.6, 1.6, 3.6), V(0.4, 1.4, -2.4), 44);
      void this.ui.fade(0, 0.6);
      this.ui.place('The Headmaster\'s Study', '', 3);
      const ticks = setInterval(() => audio.play('clockTick', 0.7), 1000);
      await D.walk(kid, [[0, 1.2]], 1.0, () => 0, Math.PI);
      kid.setExpr('nervous'); kid.setPose('clutch');
      await D.wait(1.2);
      D.cut(V(2.1, 1.75, -1.9), this.headOf(head), 34);
      await D.wait(0.6);
      head.heading = 0; head.setExpr('disdain');
      await D.wait(0.9);
      await this.line(head, 'Ah. The new... arrival.', 'disdain', { look: kid });
      clearInterval(ticks);
      void D.walk(head, [[1.4, -2.2], [0, -2.6]], 1.0, () => 0, 0);
      await D.walk(kid, [[0, -0.55]], 0.9, () => 0, Math.PI);
      D.cut(V(-1.7, 1.15, 0.9), V(0.2, 1.7, -2.5), 42);
      head.setPose('lapel');
      await this.line(head, 'Doctor Peregrine Fortescue-Vane. Headmaster. Do sit. No... stand. Standing builds character.', 'smug', { look: kid });
      D.cut(V(1.1, 1.3, 1.0), this.headOf(head), 34);
      await this.line(head, 'Ravenscourt has produced eleven prime ministers, four archbishops, and a quite outstanding number of people who own a yacht.', 'smug', { pose: 'present' });
      head.setPose('steeple');
      await this.line(head, 'Our motto: <i>Semper Supra</i>. "Always above." Above what, you ask? Everything, dear child. Everything.', 'disdain');
      D.cut(this.rel(kid, 0.35, 1.2, 1.1), this.headOf(kid), 36);
      kid.setExpr('nervous');
      await D.wait(0.8);
      D.cut(V(-0.9, 1.5, -0.2), this.headOf(head, -0.05), 38);
      await this.line(head, 'You are here on our outreach programme. A noble experiment. Like the steam engine. Or comprehensive schools.', 'smug', { pose: 'steeple' });
      await this.line(head, 'Any questions?', 'bored', { pose: 'behind', auto: 8 });
      D.cut(this.rel(kid, -0.5, 1.4, -1.3), this.headOf(head, -0.1), 40);
      this.officeChoice = await D.choose('What do you say?', ['"No, sir. Thank you, sir."', '"Why does everyone call me the scholarship one?"', '"Is it true the school\'s haunted?"']);
      kid.setExpr(this.officeChoice === 0 ? 'happy' : this.officeChoice === 1 ? 'determined' : 'surprised');
      if (this.officeChoice === 0) await this.line(kid, 'No, sir. Thank you, sir.', 'happy');
      else if (this.officeChoice === 1) await this.line(kid, 'Why does everyone keep calling me "the scholarship one"?', 'determined');
      else await this.line(kid, 'Is it true the school\'s haunted?', 'surprised');
      D.cut(V(1.1, 1.3, 1.0), this.headOf(head), 34);
      if (this.officeChoice === 0) await this.line(head, 'Splendid! Manners. We shall make a Ravenscourtian of you yet.', 'happy', { pose: 'present' });
      else if (this.officeChoice === 1) { await this.line(head, 'Because, dear child, everybody else here is "the inheritance one". Ha! Ha.', 'grin', { pose: 'shrug' }); await this.line(head, 'Hm.', 'cold', { auto: 1 }); }
      else await this.line(head, 'Only by the one ghost, and he sits on the board of governors. Pay him no mind.', 'smug', { pose: 'wag' });
      D.cut(V(-1.7, 1.15, 0.9), V(0.2, 1.6, -2.5), 42);
      await this.line(head, 'Off you go. Mr Briggs will see you to your house. And do try not to... <i>stand out</i>.', 'disdain', { pose: 'point' });
      head.setPose('behind'); head.heading = Math.PI;
      kid.setPose('idle'); kid.setExpr('sad');
      void D.walk(kid, [[0, 3.6]], 1.1);
      await D.wait(1.6);
      audio.play('door');
      await this.ui.fade(1, 0.5);
    }
  }

  // ------------------------------------------------------------ 4. following Briggs down the Upper Corridor
  async roamCorridorSetup(): Promise<void> {
    const kid = this.kid, br = this.cast.briggs;
    const g = this.cast;
    this.setScene('corridor');
    this.put(kid, 'corridor', 0, 1.5, 0); this.put(br, 'corridor', 0.6, 3.2, Math.PI);
    // the welcoming committee, waiting by the window seats
    this.put(g.rupert, 'corridor', -0.5, 19, Math.PI * 0.9); this.put(g.hugo, 'corridor', 1.3, 20.2, -Math.PI / 2 - 0.4); this.put(g.minty, 'corridor', -1.45, 17.8, Math.PI / 2); this.put(g.piers, 'corridor', 0.6, 21.2, Math.PI);
    g.minty.sitting = 1; g.minty.sitH = 0.48; g.minty.setPose('phone'); if (g.piers.phone) g.piers.phone.visible = false;
    g.hugo.setPose('cross'); g.rupert.setPose('pocket'); g.piers.setPose('behind');
    g.minty.setExpr('bored'); g.hugo.setExpr('bored'); g.rupert.setExpr('smug'); g.piers.setExpr('neutral');
    void kid; void br;
  }

  async roamCorridor(): Promise<void> {
    const kid = this.kid, br = this.cast.briggs, D = this.dir, cor = this.rooms.corridor;
    await this.roamCorridorSetup();
    this.mode = 'cut'; this.ui.letterbox(true);
    this.dir.cut(V(-1.2, 1.5, 5.6), V(0.3, 1.2, 1.6), 44);
    await this.ui.fade(0, 0.6);
    this.ui.place('Upper Corridor', 'Raven House is across the quad.', 3);
    br.lookTarget = kid.head.getWorldPosition(new THREE.Vector3());
    await this.line(br, 'Raven House is over the quad. Follow me. Don\'t dawdle.', 'bored');
    br.lookTarget = null;
    this.music('calm');
    let gone = false;
    // Briggs strolls ahead, waiting if the pupil falls behind
    const tick = (dt: number) => {
      const lead = br.root.position.z - kid.root.position.z;
      const want = lead < 2 ? 2.2 : lead < 3.5 ? 1.5 : lead > 5.5 ? 0 : 1.0;
      if (br.root.position.z < 15.5 && want > 0) { br.heading = 0; br.root.position.z += want * dt; br.speed = want; }
      else { br.speed = 0; if (lead > 5.5) br.faceTowards(kid.root.position.x, kid.root.position.z); else br.heading = 0; }
      if (!gone && kid.root.position.z > 6) { gone = true; }
    };
    const box = new THREE.Box3(V(-1.7, 0.6, 0.4), V(1.7, 4.4, 40));
    await this.free('Follow Mr Briggs', { walk: cor.walk, groundY: () => 0, camBox: box }, () => kid.root.position.z > 11.8, undefined, dt => tick(dt));
    void D;
  }

  // ------------------------------------------------------------ 5. the "friendly" welcome
  async scene3(): Promise<void> {
    const kid = this.kid, D = this.dir, br = this.cast.briggs, g = this.cast, mat = g.matron;
    const { rupert, hugo, minty, piers } = g;
    this.endFree();
    let bag: THREE.Group | null = null;
    await this.cutscene(async () => {
      // everyone is ever so nice
      br.speed = 0; br.faceTowards(rupert.root.position.x, rupert.root.position.z);
      void D.walk(kid, [[0.15, 13.4]], 1.2, () => 0, 0);
      minty.sitting = 0; minty.setPose('idle');
      // butter-wouldn't-melt: upright, hands behind backs, big smiles, each on their own spot (a lane stays clear on
      // the right for Mr Briggs to leave by)
      for (const c of [rupert, hugo, minty, piers]) { c.faceTowards(kid.root.position.x, 13.4); c.setExpr('fake'); c.setPose('behind'); c.lean = -0.05; }
      minty.setPose('present');
      void D.walk(rupert, [[0.1, 16.2]], 1.3, () => 0, Math.PI);
      void D.walk(minty, [[-0.95, 16.9]], 1.1, () => 0, Math.PI + 0.25);
      void D.walk(hugo, [[0.75, 17.6]], 1.0, () => 0, Math.PI - 0.2);
      void D.walk(piers, [[-0.3, 17.9]], 1.0, () => 0, Math.PI + 0.1);
      D.cut(V(-1.3, 1.35, 11.0), V(0.2, 1.4, 17.2), 40);
      await D.wait(0.6);
      await this.line(rupert, 'Mr Briggs, sir! Is this the new one? Oh, how marvellous.', 'fake', { look: br, pose: 'present' });
      D.cut(this.rel(br, 0.35, 1.6, 1.2), this.headOf(br), 38);
      await this.line(br, 'Rupert. Behave yourself.', 'cold', { look: rupert });
      D.cut(V(1.3, 1.45, 13.4), this.headOf(rupert, -0.1), 38);
      await this.line(rupert, 'Always, sir. We\'ll show them round. Make them feel at home.', 'fake', { look: kid, pose: 'idle' });
      D.cut(this.rel(minty, -0.3, 1.45, 1.3), this.headOf(minty), 38);
      await this.line(minty, 'Oh my God. I <i>love</i> your bag.', 'fake', { look: kid });
      D.cut(V(-1.0, 1.3, 13.8), V(0.8, 1.5, 17.6), 40);
      await this.line(hugo, 'Welcome.', 'fake', { look: kid, pose: 'behind', auto: 1.2 });
      await this.line(piers, 'Delighted. Truly.', 'fake', { look: kid, pose: 'behind', auto: 1.4 });
      D.cut(this.rel(kid, 0.3, 1.22, 1.15), this.headOf(kid), 36);
      kid.setExpr('happy');
      await D.wait(1.0);
      D.cut(this.rel(br, -0.4, 1.6, 1.5), this.headOf(br), 38);
      await this.line(br, 'Fine. Five minutes. I have a boiler to shout at.', 'bored', { pose: 'clipboard' });
      // the teacher leaves round the corner... and the smiles hold until he is gone
      void D.walk(br, [[1.4, 16.0], [1.4, 33.6], [9, 33.6]], 2.0);
      D.cut(V(-1.1, 1.6, 12.0), V(0.6, 1.3, 26), 44);
      await D.task(() => br.root.position.z > 21.5);
      D.cut(V(-0.2, 1.5, 15.2), V(0.2, 1.45, 17.6), 40);
      await D.task(() => br.root.position.z > 29.5);
      this.hide(br);
      await D.wait(0.5);
      // the masks drop
      this.music('none');
      audio.play('sting');
      rupert.setExpr('cold'); minty.setExpr('sneer'); hugo.setExpr('angry'); piers.setExpr('smug');
      // ...and so does the posture: shoulders forward, hands out from behind backs, and the circle closes in
      for (const c of [rupert, hugo, minty, piers]) { c.lean = 0.1; c.lookTarget = kid.head.getWorldPosition(new THREE.Vector3()); }
      rupert.setPose('pocket'); minty.setPose('cross'); hugo.setPose('cross'); piers.setPose('pocket');
      void D.walk(rupert, [[0.1, 15.3]], 0.9, () => 0, Math.PI);
      void D.walk(hugo, [[0.85, 16.9]], 0.8, () => 0, Math.PI - 0.4);
      await D.wait(0.9);
      this.music('bully');
      D.cut(this.rel(rupert, -0.4, 1.5, 1.5), this.headOf(rupert, -0.06), 34);
      await this.line(rupert, 'So. The charity case.', 'cold', { look: kid, pose: 'pocket' });
      // Minty takes the bag
      D.cut(V(-1.6, 1.3, 12.0), V(0, 1.0, 14.6), 42);
      void D.walk(minty, [[-0.45, 14.15]], 1.6);
      await D.wait(0.7);
      minty.setPose('grab'); audio.play('grab');
      bag = this.satchel; this.dropStrap();
      minty.hands[1].add(bag); bag.scale.setScalar(1); bag.position.set(0, -0.2, 0.06); bag.rotation.set(0.3, 0, 0.2); bag.visible = true;
      kid.setExpr('scared');
      await this.line(kid, this.kl('gasp'), 'scared', { look: minty, pose: 'reach' });
      minty.setPose('hold');
      await this.line(minty, 'Ew. Did it come free with something?', 'sneer', { look: kid });
      void D.walk(minty, [[-1.0, 15.4]], 1.0, () => 0, Math.PI - 0.6);
      // shoved against the wall: Hugo goes round behind the kid, never through anyone
      kid.setPose('defend');
      D.cut(V(-0.5, 2.7, 17.9), V(0.45, 0.9, 13.5), 46);
      await D.walk(hugo, [[1.35, 16.2], [1.35, 13.4], [0.9, 12.7], [-0.25, 12.75]], 2.6);
      hugo.faceTowards(kid.root.position.x, kid.root.position.z, true);
      hugo.setPose('shove'); audio.play('boot');
      await D.walk(kid, [[1.68, 14.8]], 4.5, () => 0, -Math.PI / 2);
      audio.play('thud'); this.input.rumble(0.8, 0.5, 260);
      await D.walk(rupert, [[0.98, 15.1]], 2, () => 0, Math.PI / 2 + 0.3);
      rupert.setPose('pin'); hugo.setPose('cross');
      hugo.faceTowards(1.68, 14.8);
      void D.walk(piers, [[0.25, 14.0]], 1.2, () => 0, Math.PI / 3);
      kid.setExpr('wince');
      D.cut(V(0.9, 1.3, 12.5), V(1.35, 1.2, 14.85), 44);
      const gb = this.day.goodbye;
      if (gb) await this.line(rupert, gb === 'hug' ? 'Saw you cuddling Mummy on the gravel. Sweet.' : gb === 'wave' ? 'Saw the little wave goodbye. Adorable.' : 'Saw you blank your own mother on the gravel. Cold. I almost like you.', gb === 'cool' ? 'smug' : 'sneer', { look: kid });
      await this.line(rupert, 'Let me explain how Ravenscourt works.', 'cold', { look: kid });
      piers.setPose('phone'); if (piers.phone) piers.phone.visible = true;
      audio.play('shutter');
      D.cut(this.rel(piers, 0.4, 1.5, 1.0), this.headOf(piers, -0.05), 40);
      await this.line(piers, 'Smile for the house group chat.', 'smug', { look: kid });
      D.cut(V(1.05, 1.08, 13.6), V(1.55, 1.1, 14.85), 42);
      await this.line(rupert, 'My father owns a bank. Hugo\'s father owns a county.', 'smug');
      await this.line(rupert, 'And your father...', 'cold');
      await this.line(minty, '...drives a little green car with a box on the roof.', 'sneer', { auto: 2.4 });
      hugo.setExpr('grin'); piers.setExpr('grin');
      D.cut(V(1.0, 1.32, 13.9), this.headOf(rupert, -0.05), 32);
      await this.line(rupert, 'Welcome to Ravenscourt. You\'re going to have an <i>awful</i> time.', 'sneer', { look: kid });
      // stand up for yourself
      D.cut(V(0.9, 1.3, 12.5), V(1.35, 1.2, 14.85), 44);
      kid.setExpr('determined');
      this.stoodUp = await this.mash('Stand up for yourself!', 4.2, frac => { kid.lean = -frac * 0.15; rupert.lean = frac * 0.08 * Math.sin(this.t * 30); });
      kid.lean = 0; rupert.lean = 0;
      if (this.stoodUp) {
        kid.setPose('push'); audio.play('boot'); this.input.rumble(0.6, 0.6, 200);
        rupert.setPose('idle'); rupert.setExpr('surprised');
        await D.walk(rupert, [[0.35, 14.85]], 3.5, () => 0, Math.PI / 2);
        await D.walk(kid, [[1.4, 14.8]], 1.5, () => 0, -Math.PI / 2);
        kid.setPose('idle');
        await this.line(rupert, 'Oh. It bites.', 'angry', { look: kid });
        rupert.setPose('pin');
        await D.walk(rupert, [[0.98, 15.1]], 2.5, () => 0, Math.PI / 2 + 0.3);
      } else {
        kid.setExpr('sad');
        await this.line(rupert, 'Pathetic.', 'sneer', { look: kid, auto: 1.4 });
      }
      // ...Matron
      this.put(mat, 'corridor', 8, 33.6, -Math.PI / 2);
      void D.walk(mat, [[1.2, 33.4], [1.15, 19.2]], 1.3);
      await this.line(mat, 'Everything all right down there, you lot?', 'neutral', { name: 'Matron' });
      // instantly sweet again
      audio.play('pop', 0.6);
      rupert.setPose('hug'); rupert.setExpr('fake'); minty.setExpr('fake'); hugo.setExpr('fake'); piers.setExpr('fake');
      if (piers.phone) piers.phone.visible = false; piers.setPose('behind'); hugo.setPose('behind'); minty.setPose('idle');
      for (const c of [rupert, hugo, minty, piers]) { c.lean = -0.05; c.lookTarget = null; }
      kid.setExpr('nervous');
      D.cut(V(-1.2, 1.45, 12.2), V(0.8, 1.2, 17), 42);
      await this.line(rupert, 'Yes, Matron! Just welcoming the new one.', 'fake', { look: mat, auto: 2.2 });
      // the bag goes behind Minty's back
      if (bag) { minty.setPose('behind'); }
      await this.line(minty, 'We <i>love</i> them.', 'fake', { look: mat, auto: 1.6 });
      await D.task(() => mat.speed === 0);
      mat.faceTowards(kid.root.position.x, kid.root.position.z);
      D.cut(this.rel(mat, 0.4, 1.5, 1.4), this.headOf(mat), 38);
      await this.line(mat, 'Lovely. Supper\'s at six, poppet. Off you trot, the lot of you.', 'kind', { look: kid, name: 'Matron', pose: 'shrug' });
      mat.setPose('idle');
      // they drift off towards the quad; Rupert has one more thing to say
      rupert.setPose('idle');
      for (const c of [rupert, hugo, minty, piers]) c.lean = 0;
      // Minty dangles the bag on her way past
      D.cut(V(-0.3, 1.45, 13.9), this.headOf(minty), 36);
      minty.setPose('hold'); minty.setExpr('sneer');
      await this.line(minty, 'Oh, this? Finders keepers. There\'s a <i>letter</i> in it. "To my brave little..." I\'ll read the rest later.', 'sneer', { look: kid });
      kid.setExpr('angry');
      // they leave along the left of the corridor, behind the camera, and turn the far corner on its outside line
      for (const [c, x, z] of [[hugo, -0.6, 34.4], [minty, -1.2, 35.2]] as [Character, number, number][]) void D.walk(c, [[x, 18.5], [x, z], [10, z]], 1.4);
      // Piers steps round behind the camera and follows Hugo
      void D.walk(piers, [[-0.6, 14.3], [-0.6, 14.3]], 1.2).then(() => D.wait(0.9)).then(() => D.walk(piers, [[-0.6, 18.5], [-0.6, 34.4], [10, 34.4]], 1.5));
      D.cut(V(0.25, 1.35, 15.9), V(1.4, 1.2, 14.5), 40);
      rupert.setExpr('cold');
      await D.walk(rupert, [[1.0, 14.3]], 0.8, () => 0, Math.PI / 2 + 0.3);
      rupert.lean = 0.15;
      await this.line(rupert, 'See you tonight.', 'cold', { look: kid, auto: 1.6 });
      rupert.lean = 0;
      void D.walk(rupert, [[0.2, 18], [0.2, 33.4], [10, 33.4]], 1.4);
      void D.walk(mat, [[0.3, 33.4], [10, 33.4]], 1.2);
      kid.setExpr('sad');
      await D.wait(1.1);
      kid.setPose('clutch');
      D.cut(V(1.0, 0.9, 10.5), V(1.3, 1.2, 15), 42);
      await D.move(V(0.9, 1.6, 9.0), V(1.4, 1.3, 15), 3, 'inOut', 38);
      if (this.stoodUp) { kid.setExpr('determined'); await this.line(kid, this.kl('stood'), 'determined', { auto: 2 }); }
      await this.line(kid, this.kl('end'), this.stoodUp ? 'determined' : 'sad', { auto: 2.4 });
      await D.wait(0.8);
      await this.ui.fade(1, 1.2);
    });
    // Minty has the bag now: it turns up again in the afternoon
    this.satchel.removeFromParent();
    void bag;
  }

  /** Press A as fast as you can to fill the bar before time runs out. Returns true if it filled. */
  mash(text: string, secs: number, onFrac: (f: number) => void): Promise<boolean> {
    if (this.dir.fast) return Promise.resolve(false);
    this.mashing = true;
    let fill = 0, left = secs, last = this.input.mashes();
    this.ui.mash(true, text, 0);
    return this.dir.task(dt => {
      const now = this.input.mashes();
      if (now !== last) { fill += (now - last) * 0.1; last = now; audio.play('tick', 0.6); this.input.rumble(0.2, 0.4, 60); }
      fill = Math.max(0, fill - dt * 0.15); left -= dt;
      this.ui.mash(true, text, Math.min(1, fill)); onFrac(Math.min(1, fill));
      return fill >= 1 || left <= 0 || this.dir.fast;
    }).then(() => { this.mashing = false; this.ui.mash(false); return fill >= 1; });
  }

  // ---------------------------------------------------------------------------------------------- end card
  showEnd(): void {
    this.mode = 'end';
    this.ui.letterbox(false);
    this.dui.showHud(false);
    this.music('calm');
    this.paintReport();
    const items = [
      { label: 'Play again', act: () => { this.hideReport(); this.ui.show('end', false); this.showSelect(); } },
      { label: 'Title screen', act: () => { this.hideReport(); this.showTitle(); } },
    ];
    if (ARCADE) items.push({ label: 'Back to arcade', act: goToArcade });
    this.ui.endMenu.set(items);
    this.ui.show('end', true);
    void this.ui.fade(0, 1);
    // the school at dusk behind the end card
    this.setScene('ext');
    for (const c of this.actors) this.hide(c);
    this.dir.handheld = 0;
    void this.dir.move(V(-24, 5, 50), V(0, 24, 0), 30, 'linear', 48, { p: V(24, 5, 52), l: V(0, 24, 0), fov: 48 });
    audio.play('bell', 0.7);
  }

  /** The end-of-day report, in the house's own hand. */
  paintReport(): void {
    const d = this.day, kidName = this.kid.spec.name;
    const big = this.ui.end.querySelector('.big') as HTMLElement | null;
    if (big) big.style.display = 'none';
    const bagHow = { minty: 'Still with Minty', sneak: 'Sneaked it out of the Prefects\' room', trade: `Traded Mum's flapjacks to ${this.dayone.fixer.spec.name}`, photo: 'Got it back with a photo of Minty' }[d.bag];
    const goodbye = { hug: 'Hugged Mum', wave: 'Waved', cool: 'Played it cool', '': '—' }[d.goodbye];
    const latin = d.latin >= 0.8 ? 'Optime' : d.latin >= 0.5 ? 'Bene' : d.latin > 0 ? 'Pessime' : '—';
    const table = d.table ? CLIQUES.find(c => c.id === d.table)!.table : '—';
    const traps = [d.traps.bucket && 'bucket', d.traps.wire && 'tripwire', d.traps.stink && 'stink bomb'].filter(Boolean).join(', ') || 'none';
    const rows: [string, string][] = [
      ['Said goodbye', goodbye], ['Latin', latin], ['Sat with', table], ['Your bag', bagHow], ['Traps for the raid', traps],
      ['Comebacks landed', String(d.wins)], ['Hugo', this.dayone.beatHugo ? 'Put on the floor' : 'Sat on you'], ['When Mr Briggs asked', this.dayone.verdict || '—'],
      ['Detentions', String(d.detentions)], ['Conduct marks', `${d.conduct} / 5`], ['Staff goodwill', (d.goodwill > 0 ? '+' : '') + d.goodwill],
      ...CLIQUES.map(c => [c.name, (d.rep[c.id] > 0 ? '+' : '') + d.rep[c.id]] as [string, string]),
    ];
    const tot = Object.values(d.rep).reduce((a, b) => a + b, 0);
    const verdict = d.conduct >= 5 ? 'Scholarship under review. A rocky start, but a start.' : tot >= 6 ? 'Somehow, on day one, half the house already knows your name. Rupert is furious.' : tot >= 2 ? 'A few friends. A few enemies. That\'s boarding school.' : 'A hard first day. Tomorrow can only be better. Probably.';
    this.dui.report.innerHTML = `<h2>END OF DAY ONE</h2><div class="sub">${kidName}'s first day at Ravenscourt · Raven House</div><table>${rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table><div class="verdict">${verdict}</div>`;
    this.dui.report.append(this.ui.endMenu.root);
    this.dui.report.classList.add('on');
    this.ui.end.append(this.dui.report);
  }
  hideReport(): void { this.dui.report.classList.remove('on'); }

  // ---------------------------------------------------------------------------------------------- loop
  /** test hook: stop the clock and step it by hand (so slow test browsers can see exact moments) */
  hold = false;
  async advance(secs: number, fps = 30): Promise<void> { const n = Math.round(secs * fps); for (let i = 0; i < n; i++) { this.update(1 / fps, performance.now()); await new Promise(r => setTimeout(r, 0)); } this.draw(); }
  /** test hook: start the chapter at a later part */
  /** Image-based light: the sky for outdoors (puddles, glass, car paint and skin pick it up), a warm room for indoors. */
  makeEnvironments(): void {
    // the painted sky loads asynchronously: wait for it, or the captured light is black
    const skyTex = TEX.sky();
    const img = skyTex.image as HTMLImageElement | undefined;
    if (!img || !img.complete || !img.naturalWidth) { setTimeout(() => this.makeEnvironments(), 60); return; }
    const pm = new THREE.PMREMGenerator(this.renderer);
    const skyScene = new THREE.Scene(); skyScene.add(skyDome(true));
    const sky = pm.fromScene(skyScene, 0, 1, 2000).texture;
    this.ext.scene.environment = sky; this.ext.scene.environmentIntensity = 0.55;
    const room = new RoomEnvironment(); room.traverse(o => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m && m.emissive) m.emissive.multiply(new THREE.Color('#ffc890')); });
    const warm = pm.fromScene(room, 0.04).texture;
    for (const r of Object.values(this.rooms)) { r.scene.environment = warm; r.scene.environmentIntensity = 0.32; }
    pm.dispose();
  }

  async jump(part: Chapter, kid = 0): Promise<void> {
    this.ui.show('title', false);
    this.selIdx = kid; this.pickKid(kid, part);
  }
  /** test hook: run the game clock by hand (set hold first) */
  step(dt: number, n = 1): void { for (let i = 0; i < n; i++) { this.simT += dt * 1000; this.update(dt, this.simT); } this.draw(); }
  simT = 0;
  loop(now: number): void {
    requestAnimationFrame(n => this.loop(n));
    const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
    if (this.hold) return;
    this.update(dt, now);
    this.draw();
  }
  draw(): void {
    this.ui.touch.classList.toggle('on', this.input.touchSeen && this.mode === 'free' && !this.paused);
    this.post.draw(this.scene, this.cam);
  }
  update(dt: number, now: number): void {
    this.input.poll(now);
    if (!this.paused) {
      this.t += dt;
      // the car moves first, so any camera riding with it (and everyone sat in it) uses this frame's position,
      // not last frame's: that one-frame lag was what made the drive judder
      // the car
      if (this.carCurve && this.carD < this.carTarget) {
        const left = this.carTarget - this.carD;
        const v = Math.min(this.carSpeed, Math.max(1.2, Math.sqrt(left * 2 * 1.8)));
        this.carD = Math.min(this.carTarget, this.carD + v * dt * (this.dir.fast ? 1e4 : 1));
        this.car.follow(this.carCurve, this.carD, dt);
        // quieter the further the camera is from the car, silent past 70 m
        const near = Math.max(0, 1 - this.car.root.position.distanceTo(this.cam.position) / 70);
        audio.car(this.carD < this.carTarget ? v : 0, this.carD < this.carTarget ? 0.15 + 0.85 * near : 0);
        if (this.carD >= this.carTarget) { this.carCurve = null; this.car.spin(0, dt); }
        this.car.root.updateMatrixWorld(true);
      }
      this.dir.update(dt);
      // the engine only ever runs while the car is actually driving in the scene on screen
      if (audio.carRunning && (!this.carCurve || this.key !== 'ext' || !this.car.root.visible)) audio.car(0, 0);
      // background sound: the grounds by day, the halls indoors, nothing at night or on the menus
      const night = (this.day.minutes) >= 20 * 60;
      audio.ambience(this.mode === 'title' || this.mode === 'select' || this.mode === 'cast' ? 'none' : night ? 'night' : this.key === 'ext' ? 'day' : 'hall');
      // free roam
      if (this.mode === 'free' && this.player && this.area) {
        const blockers: { x: number; z: number; r: number }[] = [];
        for (const c of this.actors) if (c !== this.kid && this.inScene(c) && c.root.visible !== false) blockers.push({ x: c.root.position.x, z: c.root.position.z, r: 0.5 });
        this.player.update(dt, this.input, this.cam, this.area, blockers);
        this.freeTick?.(dt);
        this.hotTick();
        if (this.freeCheck?.()) this.endFree();
      }
      for (const c of this.actors) if (this.inScene(c)) { c.update(dt); this.bodies.get(c)?.update(dt); }
      if (this.key === 'ext') this.ext.update(dt, this.t, this.mode === 'free' ? this.kid.root.position : V(this.cam.position.x, 0, Math.min(this.cam.position.z, 60)));
      else this.rooms[this.key].update(dt, this.t);
      if (this.mode === 'cast') {
        if (this.castDrag === null) { this.castSpin *= Math.pow(0.04, dt); this.castYaw += (0.35 + this.castSpin) * dt; }
        this.castRoot.rotation.y = this.castYaw;
        const lx = this.input.padLook.x; if (Math.abs(lx) > 0.2) this.castYaw -= lx * 2.5 * dt;
      }
      if (this.marker.visible) { this.marker.rotation.y += dt * 2; this.marker.position.y += Math.sin(this.t * 3) * 0.004; }
    }
  }
}

export type { VP };
