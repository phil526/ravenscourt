// Keyboard, mouse, touch and controller turned into what this game needs: walk (left stick / WASD / touch stick),
// look round (right stick / mouse drag / finger drag), A to talk / carry on / pick, B to back out, and pause.
// Built on Squeakshot's input, including the Edge-on-Xbox handling: the pad can arrive as "Gamepad..." keys, and
// B is the browser's Back button (guarded with history entries so it never leaves the page).

export type Nav = 'up' | 'down' | 'left' | 'right' | 'accept' | 'back';

export const PAD = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, view: 8, menu: 9, ls: 10, rs: 11, up: 12, down: 13, left: 14, right: 15 };
export const IS_XBOX = /\bXbox\b/i.test(navigator.userAgent) || /[?&]xbox\b/.test(location.search);
try { (navigator as unknown as { gamepadInputEmulation?: string }).gamepadInputEmulation = 'gamepad'; } catch { /* not there */ }

export class Input {
  /** true while the player is walking about (false in menus and cutscenes) */
  free = false;
  onNav: (d: Nav) => void = () => {};
  onPause: () => void = () => {};
  onGesture: () => void = () => {};
  onDevice: () => void = () => {};
  /** Day One: the phone (Y / P / Tab), switching its tabs (LB RB / Tab) and putting it away (B) while walking about */
  onPhone: () => void = () => {};
  onPhoneTab: (d: number) => void = () => {};
  onFreeBack: () => boolean = () => false;
  padActive = false; touchSeen = false;
  touchX = 0; touchY = 0; touchRun = false;
  run = false;
  private look = { x: 0, y: 0 };
  private held = new Set<string>();
  private padWas: boolean[] = [];
  private padMove = { x: 0, y: 0 }; readonly padLook = { x: 0, y: 0 };
  private padDir = { left: false, right: false, up: false, down: false };
  private rep = { dir: '' as Nav | '', at: 0, polls: 0 };
  private keyAt = -1e9; private padAt = -1e9;
  private actEdge = false;
  private mashCount = 0;

  constructor() {
    window.addEventListener('keydown', e => this.keyDown(e));
    window.addEventListener('keyup', e => { this.held.delete(e.code); if (e.key?.startsWith('Gamepad')) this.held.delete(e.key); });
    window.addEventListener('blur', () => { this.held.clear(); this.touchX = this.touchY = 0; });
    window.addEventListener('pointerdown', e => { this.onGesture(); if (e.pointerType === 'touch') this.touchSeen = true; if (this.padActive) { this.padActive = false; this.onDevice(); } }, { capture: true });
    if (IS_XBOX) {
      const guard = () => { try { history.pushState({ rc: 1 }, ''); } catch { /* ignore */ } };
      window.addEventListener('pointerdown', guard, { once: true });
      window.addEventListener('keydown', guard, { once: true });
      window.addEventListener('popstate', () => { guard(); this.onNav('back'); });
    }
  }

  /** Dragging on the game view turns the camera (mouse with a button held, or a finger on the right of the screen). */
  attachLook(el: HTMLElement): void {
    let id = -1, lx = 0, ly = 0;
    el.addEventListener('pointerdown', e => {
      if (!this.free) return;
      if (e.pointerType !== 'mouse' && e.clientX < innerWidth * 0.42) return;
      id = e.pointerId; lx = e.clientX; ly = e.clientY; try { el.setPointerCapture(id); } catch { /* ignore */ }
    });
    el.addEventListener('pointermove', e => {
      if (e.pointerId !== id) return;
      const k = e.pointerType === 'touch' ? 0.008 : 0.005;
      this.look.x -= (e.clientX - lx) * k; this.look.y += (e.clientY - ly) * k; lx = e.clientX; ly = e.clientY;
    });
    const end = (e: PointerEvent) => { if (e.pointerId === id) id = -1; };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    el.addEventListener('contextmenu', e => e.preventDefault());
  }

  private keyDown(e: KeyboardEvent): void {
    this.onGesture();
    if (e.key && e.key.startsWith('Gamepad')) { e.preventDefault(); this.gamepadKey(e.key, e.repeat); return; }
    if (performance.now() - this.padAt < 120) { e.preventDefault(); return; }
    this.keyAt = performance.now();
    if (this.padActive) { this.padActive = false; this.onDevice(); }
    const game = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Enter', 'KeyE', 'ShiftLeft', 'Tab'];
    if (game.includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    this.held.add(e.code);
    if (this.free) {
      if (e.code === 'Escape') { if (!this.onFreeBack()) this.onPause(); return; }
      if (e.code === 'KeyP') { this.onPhone(); return; }
      if (e.code === 'Tab') { this.onPhoneTab(e.shiftKey ? -1 : 1); return; }
      if (e.code === 'KeyE' || e.code === 'Enter' || e.code === 'Space') { this.actEdge = true; this.mashCount++; }
      return;
    }
    const nav: Record<string, Nav> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right', Enter: 'accept', Space: 'accept', KeyE: 'accept', Escape: 'back', Backspace: 'back', KeyP: 'back' };
    const n = nav[e.code];
    if (n) { if (n === 'accept') this.mashCount++; this.onNav(n); }
  }

  private gamepadKey(key: string, repeat: boolean): void {
    this.padAt = performance.now();
    if (!this.padActive) { this.padActive = true; this.onDevice(); }
    const map: Record<string, string> = { GamepadDPadLeft: 'left', GamepadDPadRight: 'right', GamepadDPadUp: 'up', GamepadDPadDown: 'down', GamepadLeftThumbstickLeft: 'left', GamepadLeftThumbstickRight: 'right', GamepadLeftThumbstickUp: 'up', GamepadLeftThumbstickDown: 'down' };
    const dir = map[key];
    if (this.free) {
      if (dir) { this.held.add('pad-' + dir); setTimeout(() => this.held.delete('pad-' + dir), 260); }
      if (key === 'GamepadRightThumbstickLeft') { this.look.x += 0.06; }
      if (key === 'GamepadRightThumbstickRight') { this.look.x -= 0.06; }
      if (repeat) return;
      if (key === 'GamepadA') { this.actEdge = true; this.mashCount++; }
      else if (key === 'GamepadMenu' || key === 'GamepadView') this.onPause();
      else if (key === 'GamepadY') this.onPhone();
      else if (key === 'GamepadB') this.onFreeBack();
      else if (key === 'GamepadLeftShoulder') this.onPhoneTab(-1);
      else if (key === 'GamepadRightShoulder') this.onPhoneTab(1);
      return;
    }
    if (dir) { this.onNav(dir as Nav); return; }
    if (repeat) return;
    if (key === 'GamepadA') { this.mashCount++; this.onNav('accept'); }
    else if (key === 'GamepadB') this.onNav('back');
    else if (key === 'GamepadMenu' || key === 'GamepadView') this.onNav('back');
  }

  private firstPad(): Gamepad | null {
    let pads: (Gamepad | null)[] = [];
    try { pads = navigator.getGamepads ? [...((globalThis as typeof globalThis & { TrocaderoPad?: { read(): ReturnType<Navigator['getGamepads']> } }).TrocaderoPad?.read() ?? navigator.getGamepads())] : []; } catch { return null; }
    let any: Gamepad | null = null;
    for (const g of pads) { if (!g || !g.connected || g.buttons.length < 4) continue; if (g.mapping === 'standard') return g; any ??= g; }
    return any;
  }

  rumble(strong: number, weak: number, ms: number): void {
    const pad = this.firstPad() as (Gamepad & { vibrationActuator?: { playEffect?: (t: string, p: object) => Promise<unknown> } }) | null;
    try { void pad?.vibrationActuator?.playEffect?.('dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => {}); } catch { /* no */ }
  }

  poll(now: number): void {
    const pad = this.firstPad();
    if (!pad) { this.padMove.x = this.padMove.y = 0; this.padLook.x = this.padLook.y = 0; this.padWas.length = 0; this.run = this.held.has('ShiftLeft') || this.held.has('ShiftRight') || this.touchRun; return; }
    const down = (i: number) => { const b = pad.buttons[i]; return !!b && (b.pressed || b.value > 0.5); };
    const was = this.padWas;
    const hit = (i: number) => down(i) && !was[i];
    const ax = pad.axes[0] ?? 0, ay = pad.axes[1] ?? 0, rx = pad.axes[2] ?? 0, ry = pad.axes[3] ?? 0;
    const dz = (v: number, d = 0.2) => Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d);
    this.padMove.x = Math.max(-1, Math.min(1, dz(ax) + (down(PAD.right) ? 1 : 0) - (down(PAD.left) ? 1 : 0)));
    this.padMove.y = Math.max(-1, Math.min(1, -dz(ay) + (down(PAD.up) ? 1 : 0) - (down(PAD.down) ? 1 : 0)));
    this.padLook.x = -dz(rx, 0.18); this.padLook.y = dz(ry, 0.18);
    const lean = (v: number, h: boolean) => v > (h ? 0.35 : 0.6);
    const d = this.padDir;
    const next = { left: down(PAD.left) || lean(-ax, d.left), right: down(PAD.right) || lean(ax, d.right), up: down(PAD.up) || lean(-ay, d.up), down: down(PAD.down) || lean(ay, d.down) };
    let used = next.left || next.right || next.up || next.down || Math.abs(rx) > 0.4, fresh = false;
    for (let i = 0; i < pad.buttons.length; i++) if (down(i)) { used = true; if (!was[i]) fresh = true; }
    if (used && !this.padActive) { this.padActive = true; this.onDevice(); }
    if (fresh) this.onGesture();
    const echo = used && performance.now() - this.keyAt < 120;
    const act = () => { this.padAt = performance.now(); };
    this.run = down(PAD.lt) || down(PAD.rt) || down(PAD.x) || this.held.has('ShiftLeft') || this.held.has('ShiftRight') || this.touchRun;
    if (!echo) {
      if (this.free) {
        if (hit(PAD.a)) { this.actEdge = true; this.mashCount++; act(); }
        if (hit(PAD.menu) || hit(PAD.view)) { act(); this.onPause(); }
        if (hit(PAD.y)) { act(); this.onPhone(); }
        if (hit(PAD.b)) { act(); this.onFreeBack(); }
        if (hit(PAD.lb)) { act(); this.onPhoneTab(-1); }
        if (hit(PAD.rb)) { act(); this.onPhoneTab(1); }
      } else {
        let go: Nav | '' = '';
        const turned = (k: 'left' | 'right' | 'up' | 'down') => next[k] && !d[k];
        for (const k of ['up', 'down', 'left', 'right'] as const) if (turned(k)) go = k;
        const heldDir = (['up', 'down', 'left', 'right'] as const).find(k => next[k]) ?? '';
        const rep = this.rep;
        if (go) { rep.dir = go; rep.at = now + 420; rep.polls = 8; }
        else if (heldDir && heldDir === rep.dir) { if (--rep.polls <= 0 && now >= rep.at) { go = heldDir; rep.at = now + 150; rep.polls = 3; } }
        else rep.dir = '';
        if (hit(PAD.a)) { go = 'accept'; this.mashCount++; } else if (hit(PAD.b) || hit(PAD.menu) || hit(PAD.view)) go = 'back';
        if (go) { act(); this.onNav(go); }
      }
    }
    d.left = next.left; d.right = next.right; d.up = next.up; d.down = next.down;
    for (let i = 0; i < pad.buttons.length; i++) was[i] = down(i);
  }

  private key(...codes: string[]): boolean { for (const c of codes) if (this.held.has(c)) return true; return false; }

  /** Where the player wants to walk relative to the camera: x right, y forward, length up to 1. */
  move(): { x: number; y: number } {
    let x = (this.key('KeyD', 'ArrowRight', 'pad-right') ? 1 : 0) - (this.key('KeyA', 'ArrowLeft', 'pad-left') ? 1 : 0);
    let y = (this.key('KeyW', 'ArrowUp', 'pad-up') ? 1 : 0) - (this.key('KeyS', 'ArrowDown', 'pad-down') ? 1 : 0);
    if ((this.padMove.x || this.padMove.y) && Math.hypot(this.padMove.x, this.padMove.y) >= Math.hypot(x, y) * 0.99) { x = this.padMove.x; y = this.padMove.y; }
    if (this.touchX || this.touchY) { x = this.touchX; y = this.touchY; }
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    return { x, y };
  }

  /** Camera turn this frame (radians): yaw from stick and drags, pitch likewise. */
  lookDelta(dt: number): { x: number; y: number } {
    const kx = (this.key('KeyQ') ? 1 : 0) - (this.key('KeyR') ? 1 : 0);
    const out = { x: this.look.x + (this.padLook.x * 2.4 + kx * 1.8) * dt, y: this.look.y + this.padLook.y * 1.4 * dt };
    this.look.x = this.look.y = 0;
    return out;
  }

  /** A press of the action button (A / E / Enter / Space / the touch button) since last asked. */
  takeAct(): boolean { const a = this.actEdge; this.actEdge = false; return a; }
  pressAct(): void { this.onGesture(); if (this.free) { this.actEdge = true; this.mashCount++; } else { this.mashCount++; this.onNav('accept'); } }
  /** Count of action presses (for the mash-to-pull moment). */
  mashes(): number { return this.mashCount; }
}
