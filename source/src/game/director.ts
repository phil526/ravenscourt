// The film crew: camera moves and cuts, timed waits, characters walking routes, lines of dialogue that type out with
// each character's talking blips, reply choices, and "fast" mode for skipping a scene (every wait and line ends at
// once, walks jump to the end, the camera cuts), so a skipped scene still leaves everything where it should be.

import * as THREE from 'three';
import type { Character } from '../render/chars';
import type { UI } from './ui';
import { audio } from '../audio/audio';

export type VP = THREE.Vector3 | (() => THREE.Vector3);
const val = (v: VP) => (typeof v === 'function' ? v() : v);

export type Ease = 'linear' | 'in' | 'out' | 'inOut';
const ease = (e: Ease, t: number) => e === 'linear' ? t : e === 'in' ? t * t * t : e === 'out' ? 1 - Math.pow(1 - t, 3) : t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

const VOICES: Record<string, { pitch: number; wave: OscillatorType; spread: number }> = {
  tobi: { pitch: 420, wave: 'triangle', spread: 0.5 }, amara: { pitch: 520, wave: 'triangle', spread: 0.55 }, ollie: { pitch: 470, wave: 'sine', spread: 0.6 },
  mum: { pitch: 380, wave: 'sine', spread: 0.4 }, dad: { pitch: 190, wave: 'triangle', spread: 0.35 },
  head: { pitch: 150, wave: 'sawtooth', spread: 0.25 }, briggs: { pitch: 120, wave: 'square', spread: 0.3 }, matron: { pitch: 330, wave: 'sine', spread: 0.5 },
  rupert: { pitch: 230, wave: 'sawtooth', spread: 0.3 }, hugo: { pitch: 140, wave: 'square', spread: 0.25 }, minty: { pitch: 560, wave: 'triangle', spread: 0.45 }, piers: { pitch: 300, wave: 'sine', spread: 0.3 },
};

interface Shot { p0: THREE.Vector3; p1: VP; l0: THREE.Vector3; l1: VP; f0: number; f1: number; dur: number; t: number; e: Ease; done: () => void }

export class Director {
  fast = false;
  /** camera drift for a hand-held feel (0 = locked off) */
  handheld = 0.6;
  private shot: Shot | null = null;
  private hold: { p: VP; l: VP } | null = null;
  private tasks: { fn: (dt: number) => boolean; done: () => void }[] = [];
  private line: { text: string; shown: number; c: Character | null; voice: string; after: number; auto: number; done: () => void; name: string | null } | null = null;
  private choice: ((i: number) => void) | null = null;
  private walking = new Map<Character, () => void>();
  private t = 0;
  readonly look = new THREE.Vector3();

  constructor(public camera: THREE.PerspectiveCamera, private ui: UI) {}

  // ---------------------------------------------------------------------------------------------- camera
  /** called with the new camera position just before a cut (the game dissolves big jumps) */
  onCut?: (p: THREE.Vector3) => void;
  cut(p: VP, l: VP, fov?: number): void {
    if (this.onCut && !this.fast) this.onCut(val(p));
    this.shot = null; this.hold = { p, l };
    if (fov) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    this.apply(val(p), val(l));
  }
  /** Move from where the camera is now (or from a given start) to an end, over dur seconds. */
  move(p1: VP, l1: VP, dur: number, e: Ease = 'inOut', fov?: number, from?: { p: VP; l: VP; fov?: number }): Promise<void> {
    if (from) this.cut(from.p, from.l, from.fov);
    const p0 = this.camera.position.clone(), l0 = this.look.clone();
    const f0 = this.camera.fov, f1 = fov ?? f0;
    return new Promise(res => {
      if (this.fast) { this.cut(p1, l1, f1); res(); return; }
      this.hold = null;
      this.shot = { p0, p1, l0, l1, f0, f1, dur, t: 0, e, done: res };
    });
  }
  private apply(p: THREE.Vector3, l: THREE.Vector3): void {
    this.camera.position.copy(p);
    this.look.copy(l);
    if (this.handheld > 0) {
      const k = this.handheld * 0.012, t = this.t;
      this.camera.position.x += Math.sin(t * 0.9) * k + Math.sin(t * 2.3) * k * 0.3;
      this.camera.position.y += Math.sin(t * 1.1 + 1) * k * 0.8;
      l = l.clone(); l.x += Math.sin(t * 0.7 + 2) * k * 1.5; l.y += Math.sin(t * 0.83) * k;
    }
    this.camera.lookAt(l);
  }

  // ---------------------------------------------------------------------------------------------- time
  wait(s: number): Promise<void> {
    if (this.fast || s <= 0) return Promise.resolve();
    let left = s;
    return this.task(dt => (left -= dt) <= 0);
  }
  /** Run a function every frame until it returns true. */
  task(fn: (dt: number) => boolean): Promise<void> {
    return new Promise(res => { this.tasks.push({ fn, done: res }); });
  }
  /** Walk a character through points at a speed, turning to face where it goes. */
  walk(c: Character, pts: [number, number][], speed = 1.3, groundY: (x: number, z: number) => number = () => 0, faceEnd?: number): Promise<void> {
    const path = pts.map(([x, z]) => new THREE.Vector2(x, z));
    let i = 0;
    // a new walk replaces any walk this character is already on
    this.walking.get(c)?.();
    let cancelled = false;
    this.walking.set(c, () => { cancelled = true; });
    const step = (dt: number) => {
      if (cancelled) return true;
      const pos = c.root.position;
      let budget = this.fast ? 1e6 : speed * dt;
      while (i < path.length && budget > 0) {
        const dx = path[i].x - pos.x, dz = path[i].y - pos.z, d = Math.hypot(dx, dz);
        if (d < 1e-4) { i++; continue; }
        const m = Math.min(d, budget);
        pos.x += dx / d * m; pos.z += dz / d * m; budget -= m;
        c.heading = Math.atan2(dx, dz);
        if (this.fast) c.root.rotation.y = c.heading;
        if (m >= d - 1e-6) i++;
      }
      pos.y = groundY(pos.x, pos.z);
      c.speed = i < path.length ? speed : 0;
      if (i >= path.length) { c.speed = 0; this.walking.delete(c); if (faceEnd !== undefined) { c.heading = faceEnd; if (this.fast) c.root.rotation.y = faceEnd; } return true; }
      return false;
    };
    if (this.fast) { step(0); return Promise.resolve(); }
    return this.task(step);
  }

  // ---------------------------------------------------------------------------------------------- talking
  /** A line of dialogue. Types out with blips; then waits for A (or carries on by itself after a while). */
  say(c: Character | null, name: string | null, text: string, o: { voice?: string; auto?: number; wait?: boolean } = {}): Promise<void> {
    if (this.fast) { this.ui.hideDialog(); return Promise.resolve(); }
    return new Promise(res => {
      const voice = o.voice ?? c?.spec.id ?? 'dad';
      const plain = text.replace(/<[^>]+>/g, '');
      const auto = o.auto ?? 1.6 + plain.length * 0.045;
      this.line = { text, shown: 0, c, voice, after: 0, auto: o.wait ? 1e9 : auto, done: res, name };
      if (c) c.talking = true;
      this.ui.dialog(name, '', false);
    });
  }
  /** Player pressed A (or tapped the box): finish typing, or move on. */
  advance(): boolean {
    const L = this.line; if (!L) return false;
    const plain = L.text.replace(/<[^>]+>/g, '');
    if (L.shown < plain.length) { L.shown = plain.length; this.paintLine(); return true; }
    this.endLine(); return true;
  }
  private endLine(): void {
    const L = this.line; if (!L) return;
    if (L.c) L.c.talking = false;
    this.line = null; this.ui.hideDialog(); L.done();
  }
  private paintLine(): void {
    const L = this.line!; const plain = L.text.replace(/<[^>]+>/g, '');
    const full = L.shown >= plain.length;
    // keep simple markup (<i>) by showing the raw string once complete
    this.ui.dialog(L.name, full ? L.text : plain.slice(0, Math.floor(L.shown)), full);
  }

  choose(label: string, options: string[]): Promise<number> {
    if (this.fast) return Promise.resolve(0);
    return new Promise(res => {
      this.choice = res;
      this.ui.choices(label, options.map((o, i) => ({ label: o, act: () => { this.ui.hideChoices(); this.choice = null; res(i); } })));
    });
  }
  get choosing(): boolean { return !!this.choice; }
  /** Close the reply choices without a pick (the comeback timer ran out). */
  cancelChoice(v: number): void { if (this.choice) { const c = this.choice; this.choice = null; this.ui.hideChoices(); c(v); } }

  /** Stop driving the camera (the player's camera takes over). */
  release(): void { this.shot = null; this.hold = null; }
  /** Stop a character's walk where they are. */
  stopWalk(c: Character): void { this.walking.get(c)?.(); this.walking.delete(c); c.speed = 0; }

  /** Drop everything (used when a scene is skipped or the game restarts). */
  flush(): void {
    this.walking.clear();
    const ts = this.tasks; this.tasks = [];
    for (const t of ts) t.done();
    if (this.line) this.endLine();
    if (this.shot) { const s = this.shot; this.shot = null; this.cut(s.p1, s.l1, s.f1); s.done(); }
    if (this.choice) { const c = this.choice; this.choice = null; this.ui.hideChoices(); c(0); }
  }

  update(dt: number): void {
    this.t += dt;
    // tasks (copy: a finishing task may add another)
    for (const tk of [...this.tasks]) { if (tk.fn(dt)) { this.tasks.splice(this.tasks.indexOf(tk), 1); tk.done(); } }
    // camera
    if (this.shot) {
      const s = this.shot; s.t += dt;
      const k = ease(s.e, Math.min(1, s.t / s.dur));
      const p = s.p0.clone().lerp(val(s.p1), k), l = s.l0.clone().lerp(val(s.l1), k);
      this.camera.fov = s.f0 + (s.f1 - s.f0) * k; this.camera.updateProjectionMatrix();
      this.apply(p, l);
      if (s.t >= s.dur) { this.shot = null; this.hold = { p: s.p1, l: s.l1 }; s.done(); }
    } else if (this.hold) this.apply(val(this.hold.p), val(this.hold.l));
    // dialogue typing
    const L = this.line;
    if (L) {
      const plain = L.text.replace(/<[^>]+>/g, '');
      if (L.shown < plain.length) {
        const before = Math.floor(L.shown);
        L.shown = Math.min(plain.length, L.shown + dt * 44);
        const now = Math.floor(L.shown);
        if (now !== before) { for (let i = before; i < now; i++) if (i % 2 === 0 && /[a-z0-9]/i.test(plain[i])) { audio.blip(VOICES[L.voice] ?? VOICES.dad, 0.9); break; } this.paintLine(); }
        if (L.shown >= plain.length && L.c) L.c.talking = false;
      } else {
        if (L.c) L.c.talking = false;
        L.after += dt;
        if (L.after > L.auto) this.endLine();
      }
    }
  }
}
