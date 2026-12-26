// Day One, after the "friendly" welcome: the dorm and the fixer, Latin with the Headmaster, lunch in the Great Hall,
// a free afternoon to get your bag back (three ways) and set traps, and the lights-out raid where all of it pays off.
// Also the little games the day is built from: chanting in time, comebacks against the clock, a shove-and-dodge
// fight, and writing lines in detention. Nothing here ends the game: mistakes cost marks, standing and time.

import * as THREE from 'three';
import type { Game } from './game';
import type { Character, Expr } from '../render/chars';
import { audio } from '../audio/audio';
import { saveDay, CLIQUES, type Clique } from './day';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
type Opt = { t: string; q: number };   // a comeback and how good it is (2 sharp, 1 fine if quick, 0 a dud)

export class DayOne {
  beatHugo = false;
  verdict = '';
  private fixerTraded = false;
  private photoKept = false;
  constructor(private g: Game) {}

  // ------------------------------------------------------------------------------------------------ who's who
  /** The fixer: a pupil you can never quite read. Always one of the two you didn't pick. */
  get fixer(): Character { const id = this.g.kid?.spec.id; return this.g.kids[id === 'ollie' ? 0 : 2]; }
  /** The third new pupil, on the Scholarship table. */
  get spare(): Character { const id = this.g.kid?.spec.id; return this.g.kids[id === 'amara' ? 0 : 1]; }
  private get D() { return this.g.dir; }
  private get kid() { return this.g.kid; }
  private say(c: Character | null, text: string, expr?: Expr, o: Parameters<Game['line']>[3] = {}) { return this.g.line(c, text, expr, o); }
  private choose(label: string, opts: string[]): Promise<number> { return this.g.alive() ? this.D.choose(label, opts) : Promise.resolve(0); }
  private sit(c: Character, key: Parameters<Game['put']>[1], x: number, z: number, heading: number, h = 0.48): void {
    this.g.put(c, key, x, z, heading); c.sitting = 1; c.sitH = h / c.root.scale.y; c.update(1);
  }
  private n(c: Character): string { return c.spec.name; }

  // ------------------------------------------------------------------------------------------------ 6. the dorm
  async dorm(): Promise<void> {
    const g = this.g, D = this.D, kid = this.kid, fx = this.fixer, room = g.rooms.dorm;
    g.setScene('dorm'); room.setNight?.(false); room.scene.userData.door = 0;
    this.sit(fx, 'dorm', -1.75, 8.5, Math.PI / 2, 0.55);
    fx.setPose('phone'); fx.setExpr('bored');
    if (!fx.phone) fx.addPhone();
    fx.phone!.visible = true;
    g.put(kid, 'dorm', 0, 0.9, 0);
    g.music('calm');
    await g.cutscene(async () => {
      D.cut(V(0.9, 1.75, 1.2), V(-0.8, 1.0, 7.5), 46);
      void g.ui.fade(0, 0.6);
      g.ui.place('Raven House', 'Dormitory Three', 3);
      room.scene.userData.door = 1.2; audio.play('door');
      await D.walk(kid, [[0, 5.6]], 1.1);
      room.scene.userData.door = 0;
      kid.setExpr('sad'); kid.setPose('clutch');
      D.cut(V(-0.6, 1.4, 6.6), g.headOf(fx), 36);
      await this.say(fx, 'So you\'re the one they did the welcome on. Everyone\'s seen it.', 'smug', { look: kid });
      // the photo Piers took is already in the house chat
      g.chat('Piers', '📸 the charity case meets the welcoming committee 😂');
      await D.wait(0.8);
      if (g.day.stoodUp) {
        g.chat('Anonymous', 'wait did it SHOVE Rupert?? 🔥');
        g.rep('rugby', 1, 'you shoved Rupert'); g.rep('toffs', -1);
      } else {
        g.chat('Rupert', 'Pathetic. Welcome to Raven, new kid 💀');
        g.rep('toffs', 1);
      }
      fx.phone!.visible = false; fx.setPose('idle');
      D.cut(g.rel(kid, -0.35, 1.3, 1.2), g.headOf(kid), 36);
      await this.say(kid, 'Minty\'s got my bag. My mum\'s letter is in it.', 'sad', { look: fx });
      D.cut(V(0.9, 1.3, 7.4), g.headOf(fx), 34);
      await this.say(fx, `${this.n(fx)}. I sort things out. Things go missing, I find them. For a price.`, 'smug', { pose: 'shrug' });
      const q = await this.choose('What do you say?', ['"Can you get my bag back?"', '"Why would I trust you?"', '"What kind of price?"']);
      if (q === 0) await this.say(kid, 'Can you get my bag back?', 'determined');
      else if (q === 1) await this.say(kid, 'Why would I trust you?', 'cold');
      else await this.say(kid, 'What kind of price?', 'neutral');
      await this.say(fx, q === 1 ? 'You wouldn\'t. That\'s what makes it fun.' : 'Maybe. Is that a tuck tin? Flapjacks? Hold that thought.', 'smug', { look: kid });
      fx.setExpr('neutral');
      await this.say(fx, 'And Rupert said "see you tonight"? That\'s a dorm raid. They do it to every new kid. Buckets of water. Worse.', 'neutral');
      await this.say(fx, 'If I were you, I\'d have something waiting for them by the door.', 'smug', { pose: 'point' });
      kid.setExpr('determined');
      audio.play('bell', 0.6);
      await this.say(fx, 'That\'s Latin. Fortescue-Vane takes it himself. Don\'t be late. Seriously, don\'t.', 'nervous');
      g.dui.toast('Phone', g.input.padActive ? 'Press Y to look at your phone: chat, standing, map, camera.' : 'Press P (or tap Phone) to look at your phone: chat, standing, map, camera.', '', 6);
    });
    if (!g.alive()) return;
    // a moment to write home (that's how the day saves) or go straight to Latin
    g.hot = [
      { at: room.spots.desk, r: 1.2, label: () => 'Write a letter home (saves your day)', act: () => void g.interlude(() => this.letter('latin')) },
      { at: room.spots.door, r: 1.1, label: () => 'Go to Latin', act: () => g.endFree() },
    ];
    await g.free('Write home at the desk, or go to Latin', { walk: room.walk, groundY: room.groundY, camBox: new THREE.Box3(V(-3.2, 0.5, 0.3), V(3.2, 3.3, 10.7)) }, () => false, room.spots.desk.clone().setY(1.4));
    g.hide(fx);
  }

  /** Sit at the desk and write to Mum: this is where the day saves. */
  async letter(resumeAt: 'latin' | 'night'): Promise<void> {
    const g = this.g, D = this.D, kid = this.kid;
    const back = kid.root.position.clone(), bh = kid.heading;
    this.sit(kid, 'dorm', -1.9, 9.62, 0, 0.47);
    kid.setPose('write'); kid.setExpr('nervous');
    D.cut(V(-0.6, 1.5, 9.0), V(-1.9, 0.85, 10.2), 40);
    audio.play('scribble');
    const tone = await this.choose('Dear Mum and Dad,', ['"Everything is brilliant! Made loads of friends."', '"It\'s harder than I thought. But I\'m okay."', '"Please come and get me."']);
    g.chat(this.n(kid), ['Writing home. Everything\'s brilliant 👍', 'Writing home. Long day.', 'Writing home 😔'][tone], true);
    audio.play('scribble');
    await D.wait(0.6);
    saveDay(g.day, resumeAt); g.day.saved = resumeAt;
    g.dui.toast('Letter home', 'Sealed and posted. Your day is saved.', '', 4);
    audio.play('chime');
    kid.sitting = 0; kid.setPose('idle');
    g.put(kid, 'dorm', back.x, back.z, bh);
  }

  // ------------------------------------------------------------------------------------------------ 7. Latin
  async latin(): Promise<void> {
    const g = this.g, D = this.D, kid = this.kid, head = g.cast.head, piers = g.cast.piers, fx = this.fixer, room = g.rooms.class;
    g.setScene('class');
    g.put(head, 'class', 0.3, 8.55, Math.PI, 0.2); head.setPose('behind'); head.setExpr('disdain');
    const seats: [number, number][] = [[-2.6, 1.78], [2.6, 1.78], [-2.6, 5.78], [0, 5.78], [2.6, 5.78], [2.6, 3.78]];
    seats.forEach(([x, z], i) => { const e = g.extra(i); this.sit(e, 'class', x, z, 0, 0.47); e.setExpr(i % 2 ? 'bored' : 'neutral'); });
    this.sit(fx, 'class', -2.6, 3.78, 0, 0.47);
    this.sit(piers, 'class', 0, 1.78, 0, 0.47); piers.setExpr('smug'); if (piers.phone) piers.phone.visible = false;
    this.sit(kid, 'class', 0, 3.78, 0, 0.47);
    g.music('office');
    let score = 0;
    await g.cutscene(async () => {
      D.cut(V(3.4, 2.4, 1.0), V(0, 1.2, 7.5), 46);
      void g.ui.fade(0, 0.6);
      g.ui.place('Room 4', 'Latin, with the Headmaster', 3);
      await D.wait(1.0);
      D.cut(V(-0.7, 1.55, 6.8), g.headOf(head), 36);
      await this.say(head, '<i>Salvete, omnes.</i> Latin. The language of Rome, of the Church, and of anybody who wishes to sound right while being wrong.', 'smug', { pose: 'lapel' });
      await this.say(head, 'Our new arrival shall lead the chant. In time, please. Rome was not built by slackers.', 'disdain', { pose: 'point', look: kid });
      D.cut(g.rel(kid, 0.4, 1.25, 1.1), g.headOf(kid), 36);
      kid.setExpr('nervous');
      await D.wait(0.6);
      D.cut(V(1.6, 1.6, 0.6), V(0.1, 1.2, 7.2), 44);
      g.ui.objective('Chant in time: press A as each word reaches the ring');
      score = await this.chant(head);
      g.ui.objective(null);
      g.day.latin = Math.max(0.01, score);
      D.cut(V(-0.7, 1.55, 6.8), g.headOf(head), 36);
      if (score >= 0.8) {
        await this.say(head, '<i>Optime!</i> Good heavens. A scholarship pupil who can count to six in Latin.', 'surprised', { pose: 'present' });
        g.goodwill(2, 'the Headmaster is impressed'); g.rep('swots', 1);
      } else if (score >= 0.5) {
        await this.say(head, '<i>Bene.</i> Adequate. Like a council house. Or a Ford Fiesta.', 'bored', { pose: 'steeple' });
        g.goodwill(1);
      } else {
        await this.say(head, '<i>Pessime.</i> That was less a chant than a hostage situation.', 'disdain', { pose: 'wag' });
        g.goodwill(-1, 'the Headmaster sighs');
        g.chat('Piers', 'new kid can\'t count to amo 😂😂');
      }
      // Piers leans forward for a whisper
      D.cut(V(-1.35, 1.3, 4.9), V(0.05, 0.95, 2.7), 42);
      piers.lean = 0.25; piers.lookTarget = kid.head.getWorldPosition(new THREE.Vector3());
      await this.wit(piers, 'Lovely chanting. Do they speak Latin on your estate, or just "innit"?', [
        { t: '"Only on Sundays. Weekdays we do Greek."', q: 2 },
        { t: '"At least I didn\'t need Daddy to pay for my brain."', q: 1 },
        { t: '"Shut up, Piers."', q: 0 },
      ], 6, 'Piers sits back and pretends to read.', 'Piers smirks and mouths "innit" at you.');
      piers.lean = 0;
      audio.play('bell', 0.7);
      D.cut(V(-0.7, 1.55, 6.8), g.headOf(head), 36);
      await this.say(head, '<i>Valete.</i> Lunch. Try not to eat with your hands.', 'bored', { pose: 'behind' });
      await g.ui.fade(1, 0.5);
    });
    for (const c of [head, piers, fx, kid, ...g.extras]) { c.sitting = 0; g.hide(c); }
  }

  /** The rhythm game: words slide along the lane to the ring; press as each one arrives. Returns 0..1. */
  async chant(head: Character): Promise<number> {
    const g = this.g, D = this.D, ui = g.dui;
    if (!g.alive() || D.fast) return 0.6;
    const phrases = [
      { words: ['AMO', 'AMAS', 'AMAT', 'AMAMUS', 'AMATIS', 'AMANT'], beat: 0.62, notes: [392, 392, 440, 392, 349, 330] },
      { words: ['SUM', 'ES', 'EST', 'SUMUS', 'ESTIS', 'SUNT'], beat: 0.55, notes: [440, 440, 494, 440, 392, 349] },
      { words: ['HABEO', 'HABES', 'HABET', 'HABEMUS', 'HABETIS', 'HABENT'], beat: 0.46, notes: [494, 494, 523, 494, 440, 392] },
    ];
    type N = { t: number; w: string; f: number; el: HTMLDivElement; done: boolean };
    const notes: N[] = [];
    let at = 2.0;
    for (const p of phrases) { p.words.forEach((w, i) => notes.push({ t: at + i * p.beat, w, f: p.notes[i], el: document.createElement('div'), done: false })); at += p.words.length * p.beat + 1.6; }
    const lane = ui.lane, ring = lane.querySelector('.ring') as HTMLElement, judge = lane.querySelector('.judge') as HTMLElement, scoreEl = lane.querySelector('.score') as HTMLElement;
    for (const n of notes) { n.el.className = 'note'; n.el.textContent = n.w; n.el.style.left = '110%'; lane.append(n.el); }
    lane.classList.add('on');
    g.mashing = true;
    let t = 0, got = 0, last = g.input.mashes(), ticked = -1, streak = 0;
    const end = notes[notes.length - 1].t + 1.0;
    const SPEED = 26; // % of the lane per second
    const show = (txt: string) => { judge.textContent = txt; judge.style.opacity = '1'; setTimeout(() => { judge.style.opacity = '0'; }, 380); };
    await D.task(dt => {
      t += dt;
      // the Headmaster beats time; a tick on every word
      const beatNow = notes.findIndex(n => n.t > t) - 1;
      if (beatNow !== ticked && beatNow >= 0) { ticked = beatNow; audio.play('clockTick', 1.2); head.talking = true; setTimeout(() => { head.talking = false; }, 160); }
      head.setPose(Math.floor(t * 1.6) % 2 ? 'steeple' : 'wag');
      const press = g.input.mashes() !== last; last = g.input.mashes();
      if (press) {
        let best: N | null = null, bd = 1;
        for (const n of notes) if (!n.done && Math.abs(n.t - t) < bd) { bd = Math.abs(n.t - t); best = n; }
        if (best && bd < 0.2) {
          best.done = true; best.el.classList.add('good');
          const perfect = bd < 0.09; got += perfect ? 1 : 0.6; streak++;
          audio.tone(best.f, 0.32, 0.3); ring.classList.remove('hit'); void ring.offsetWidth; ring.classList.add('hit');
          show(perfect ? (streak > 4 ? 'OPTIME!' : 'Perfect') : 'Good');
          g.input.rumble(0.1, 0.25, 50);
        } else { audio.play('miss', 0.6); streak = 0; }
      }
      for (const n of notes) {
        if (!n.done && t > n.t + 0.2) { n.done = true; n.el.classList.add('miss'); streak = 0; show('Miss'); audio.play('miss', 0.5); }
        const x = 9 + (n.t - t) * SPEED;
        n.el.style.left = x + '%'; n.el.style.display = x > 104 || x < -10 ? 'none' : '';
      }
      scoreEl.textContent = `${Math.round(got / notes.length * 100)}%`;
      return t > end || D.fast;
    });
    g.mashing = false;
    lane.classList.remove('on');
    for (const n of notes) n.el.remove();
    head.setPose('behind');
    return got / notes.length;
  }

  /** A comeback against the clock. The sharp answer always lands; a so-so one only if you're quick. */
  async wit(foe: Character, taunt: string, opts: Opt[], secs = 6, winLine = '', loseLine = '', expr: Expr = 'sneer'): Promise<boolean> {
    const g = this.g, D = this.D, kid = this.kid;
    if (!g.alive()) return false;
    await this.say(foe, taunt, expr, { look: kid });
    if (D.fast) return false;
    const shuffled = [...opts].sort(() => Math.random() - 0.5);
    let t = 0, done = false;
    g.dui.witTimer(true, 1);
    void D.task(dt => { if (done) return true; t += dt; g.dui.witTimer(true, 1 - t / secs); if (t >= secs) { D.cancelChoice(-1); return true; } return false; });
    const i = await D.choose('Comeback!', shuffled.map(o => o.t));
    done = true; g.dui.witTimer(false);
    const quick = t < secs * 0.5;
    const pick = i >= 0 ? shuffled[i] : null;
    const win = !!pick && (pick.q >= 2 || (pick.q === 1 && quick));
    kid.setExpr(win ? 'smug' : 'nervous');
    await this.say(kid, pick ? pick.t.replace(/^"|"$/g, '') : 'Er... um... your face?', win ? 'smug' : 'nervous', { look: foe });
    if (win) {
      g.day.wins++; audio.play('chime'); g.dui.toast('Comeback landed!', winLine || 'That one stung.', 'rep', 3);
      foe.setExpr('angry');
    } else {
      audio.play('miss'); g.dui.toast('Comeback fell flat', loseLine || (pick && pick.q === 1 ? 'Good line. Too slow.' : 'Ouch.'), 'rep', 3);
      foe.setExpr('grin');
    }
    return win;
  }

  // ------------------------------------------------------------------------------------------------ 8. lunch
  async lunch(): Promise<void> {
    const g = this.g, D = this.D, kid = this.kid, hall = g.rooms.hall, { rupert, minty, hugo, piers } = g.cast;
    g.setScene('hall');
    // the Toffs at the end by the high table; everyone else where they always sit
    this.sit(rupert, 'hall', 5.25, 27.2, -Math.PI / 2, 0.5); this.sit(minty, 'hall', 5.25, 28.4, -Math.PI / 2, 0.5);
    this.sit(hugo, 'hall', 3.55, 27.6, Math.PI / 2, 0.5); this.sit(piers, 'hall', 3.55, 26.4, Math.PI / 2, 0.5);
    for (const c of [rupert, minty, hugo, piers]) c.setExpr('smug');
    g.satchel.visible = true; minty.hands[1].add(g.satchel); g.satchel.position.set(0, -0.2, 0.06); g.satchel.rotation.set(0.3, 0, 0.2);
    const seats: [number, number, number][] = [
      [2.35, 25.3, -1], [0.65, 26.0, 1], [2.35, 26.8, -1],          // rugby, table 1.5
      [-2.35, 19.3, 1], [-0.65, 20.0, -1], [-2.35, 20.8, 1],        // swots, table -1.5
      [-3.55, 22.6, -1], [-5.25, 23.3, 1],                          // day-kids, table -4.4
      [-5.25, 10.6, 1],                                             // scholarship, table -4.4 by the door
    ];
    seats.forEach(([x, z, f], i) => { const e = g.extra(i); this.sit(e, 'hall', x, z, f * Math.PI / 2, 0.5); e.setExpr(['happy', 'grin', 'neutral'][i % 3] as Expr); e.setPose('idle'); });
    this.sit(this.spare, 'hall', -3.55, 10.0, -Math.PI / 2, 0.5); this.spare.setExpr('kind');
    g.put(kid, 'hall', 0, 2.2, 0); kid.setPose('hold'); kid.setExpr('nervous');
    D.cut(V(-2.6, 2.6, 7.5), V(0.5, 1.2, 26), 48);    // before the fade-in, so the first frame is already inside the hall
    g.music('tour');
    await g.cutscene(async () => {
      D.cut(V(-2.6, 2.6, 7.5), V(0.5, 1.2, 26), 48);
      void g.ui.fade(0, 0.6);
      g.ui.place('The Great Hall', 'Lunch', 3);
      await D.wait(1.2);
      D.cut(g.rel(kid, 0.4, 1.3, 1.3), g.headOf(kid), 38);
      await this.say(kid, 'Where am I supposed to sit?', 'nervous');
      g.dui.toast('Raven House 🐦 · ' + this.n(this.fixer), 'tip: where u sit on day 1 is where u sit for 5 years. no pressure 😬', '', 5);
    });
    if (!g.alive()) return;
    // the tables, and who sits at each
    const spots: { c: Clique; at: THREE.Vector3; seat: [number, number, number] }[] = [
      { c: 'toffs', at: V(2.95, 0, 28.4), seat: [3.55, 28.7, Math.PI / 2] },
      { c: 'rugby', at: V(0, 0, 25.4), seat: [0.65, 24.9, Math.PI / 2] },
      { c: 'swots', at: V(0, 0, 20.6), seat: [-0.65, 21.1, -Math.PI / 2] },
      { c: 'day', at: V(-2.95, 0, 23.2), seat: [-3.55, 23.6, -Math.PI / 2] },
      { c: 'scholars', at: V(-2.95, 0, 10.4), seat: [-3.55, 11.0, -Math.PI / 2] },
    ];
    let chosen: (typeof spots)[number] | null = null;
    g.hot = spots.map(s => ({ at: s.at, r: 1.6, label: () => `Sit with ${CLIQUES.find(k => k.id === s.c)!.table.replace(/^The /, 'the ')}`, act: () => { chosen = s; g.endFree(); } }));
    // aisles between the long tables (no walking over benches)
    const walk = [
      { x0: -6.4, z0: 0.8, x1: 6.4, z1: 5.8 }, { x0: -6.4, z0: 32.2, x1: 6.4, z1: 37.5 },
      { x0: -6.4, z0: 5, x1: -5.75, z1: 33 }, { x0: -3.25, z0: 5, x1: -2.65, z1: 33 }, { x0: -0.45, z0: 5, x1: 0.45, z1: 33 },
      { x0: 2.65, z0: 5, x1: 3.25, z1: 33 }, { x0: 5.75, z0: 5, x1: 6.4, z1: 33 },
    ];
    await g.free('Find somewhere to sit', { walk, groundY: () => 0, camBox: new THREE.Box3(V(-6.4, 0.6, 0.9), V(6.4, 9, 37)) }, () => false);
    if (!g.alive() || !chosen) { chosen = spots[4]; }
    const s = chosen as (typeof spots)[number];
    g.day.table = s.c;
    await g.cutscene(async () => {
      this.sit(kid, 'hall', s.seat[0], s.seat[1], s.seat[2], 0.5);
      kid.setPose('idle');
      const side = s.seat[2] > 0 ? 1 : -1;
      D.cut(V(s.seat[0] - side * 1.7, 1.45, s.seat[1] - 1.6), V(s.seat[0] + side * 0.9, 1.0, s.seat[1] + 0.4), 42);
      await this.tableTalk(s.c);
      // Minty strolls past with your bag
      g.put(minty, 'hall', 4.0, 30.5, Math.PI); minty.setPose('hold'); minty.setExpr('sneer');
      minty.hands[1].add(g.satchel);
      const kp = kid.root.position;
      const mx = Math.abs(kp.x) < 1.5 ? (kp.x > 0 ? 0.25 : -0.25) : kp.x > 0 ? 2.95 : -2.95;
      void D.walk(minty, [[2.95, 30.5], [mx, 30.5], [mx, kp.z + 1.0]], 1.4);
      D.cut(V(kp.x + (s.seat[2] > 0 ? 1.55 : -1.55), 1.35, kp.z - 1.4), V(mx, 1.2, kp.z + 2), 42);
      await D.task(() => minty.speed === 0);
      minty.faceTowards(kp.x, kp.z);
      D.cut(g.rel(minty, -0.4, 1.4, 1.3), g.headOf(minty), 38);
      await this.say(minty, 'Oh, hi! Read your mum\'s letter. "Dear sweetheart, remember who you are." So moving. I cried. Laughing.', 'sneer', { look: kid });
      kid.setExpr('angry');
      await this.say(minty, 'Want it back? Come and get it. Oh wait, you can\'t. Ta-ta!', 'fake', { look: kid });
      // off back down the aisle and out of the hall (not over the high table)
      void D.walk(minty, [[mx, Math.max(3, kp.z - 2.5)], [mx, 2.2], [0, 0.9]], 1.5).then(() => g.hide(minty));
      D.cut(V(kp.x + (s.seat[2] > 0 ? 1.55 : -1.55), 1.25, kp.z - 0.6), g.headOf(kid), 34);
      await this.say(kid, 'Right. That\'s it. I\'m getting that bag back.', 'determined');
      audio.play('bell', 0.7);
      await g.ui.fade(1, 0.6);
    });
    g.satchel.removeFromParent(); g.dropStrap(); g.satchel.scale.setScalar(1);
    for (const c of [kid, this.spare, rupert, minty, hugo, piers, ...g.extras]) c.sitting = 0;
    kid.setPose('idle');
  }

  /** What happens at the table you picked. */
  async tableTalk(c: Clique): Promise<void> {
    const g = this.g, D = this.D, kid = this.kid, { rupert, piers } = g.cast;
    const other = (cl: Clique, n: number) => { for (const k of CLIQUES) if (k.id !== cl && k.id !== 'toffs') g.rep(k.id, 0); g.rep(cl, n); };
    if (c === 'toffs') {
      D.cut(g.rel(rupert, -0.3, 1.25, 1.2), g.headOf(rupert), 36);
      await this.say(rupert, 'Oh, look. It\'s lost. Is the Scholarship table full of your cousins?', 'sneer', { look: kid });
      const win = await this.wit(rupert, 'This table\'s for people whose surnames are on the buildings.', [
        { t: '"Mine\'s on the scholarship cheque. Paid for by your dad\'s tax dodge."', q: 2 },
        { t: '"Your surname\'s on the buildings? Bit needy."', q: 1 },
        { t: '"I can sit where I want."', q: 0 },
      ], 6, 'Piers actually laughs. Rupert glares at him.', 'Rupert slides your tray onto the floor.');
      if (win) { await this.say(rupert, 'Ha. Fine. Sit. Don\'t touch the silver.', 'cold'); g.rep('toffs', 2, 'you held your own'); g.rep('scholars', -1); }
      else { await this.say(piers, 'Off you pop, then.', 'grin'); g.rep('toffs', -1); g.rep('scholars', 1, 'they saw that'); }
      return;
    }
    if (c === 'rugby') {
      const e = g.extra(0);
      await this.say(e, 'Can you tackle?', 'grin', { look: kid, name: 'Dev, rugby captain' });
      const q = await this.choose('Can you tackle?', ['"Try me."', '"I can run away really fast."', '"What\'s rugby?"']);
      await this.say(kid, ['Try me.', 'I can run away really fast.', 'What\'s rugby?'][q], q === 2 ? 'nervous' : 'grin');
      await this.say(e, ['Ha! Sit down. Trials are Thursday.', 'Winger, then. Sit.', 'Oh, mate. Sit down. We\'ll teach you.'][q], 'happy', { name: 'Dev, rugby captain' });
      if (g.day.stoodUp) await this.say(e, 'Heard you shoved Rupert. Anyone who shoves Rupert eats with us.', 'grin', { name: 'Dev, rugby captain' });
      other('rugby', q === 0 ? 2 : 1); g.rep('toffs', -1);
      return;
    }
    if (c === 'swots') {
      const e = g.extra(4);
      await this.say(e, 'Sit. We\'re building a timetable of Rupert\'s dorm raids. Statistically, you\'re tonight.', 'neutral', { look: kid, name: 'Priya, top of the year' });
      if (g.day.latin >= 0.8) { await this.say(e, 'Also, that chanting. <i>Optime.</i> We respect that.', 'happy', { name: 'Priya, top of the year' }); g.rep('swots', 1); }
      await this.say(e, 'If they come, we\'ll set the house fire bell off. Mr Briggs sleeps right below you.', 'smug', { name: 'Priya, top of the year' });
      other('swots', 2);
      return;
    }
    if (c === 'day') {
      const e = g.extra(6);
      await this.say(e, 'We go home at four. Need anything from the outside world? Stink bombs are a pound.', 'grin', { look: kid, name: 'Sam, day-kid' });
      await this.say(kid, 'A stink bomb? ...Actually. Yes.', 'smug');
      g.day.items.stink = true; g.dui.toast('Got', 'A stink bomb. For tonight.', '', 3.5);
      await this.say(e, 'Pleasure doing business. Won\'t be here tonight, mind. We sleep at home, like normal people.', 'happy', { name: 'Sam, day-kid' });
      other('day', 2);
      return;
    }
    // the Scholarship table
    const sp = this.spare;
    await this.say(sp, `Sit down. ${this.n(sp)}. We\'re the only ones here who don\'t own a horse.`, 'kind', { look: kid });
    await this.say(g.extra(8), 'Kez. Third year. Scholarship. Rule one: never let them see it get to you.', 'neutral', { look: kid, name: 'Kez' });
    await this.say(sp, 'If they raid you tonight, shout. Our dorm\'s next door.', 'determined');
    other('scholars', 2); g.rep('toffs', -1);
  }

  // ------------------------------------------------------------------------------------------------ 9. free afternoon
  async roam(): Promise<void> {
    const g = this.g, D = this.D, kid = this.kid, cor = g.rooms.corridor, dorm = g.rooms.dorm, pre = g.rooms.prefects;
    const { briggs, minty, rupert } = g.cast, fx = this.fixer, day = g.day;
    g.setScene('corridor');
    // who's where
    this.sit(fx, 'corridor', -1.75, 8.5, Math.PI / 2, 0.48); fx.setExpr('bored');
    this.sit(minty, 'corridor', -1.75, 25.5, Math.PI / 2, 0.48); minty.setPose('write'); minty.setExpr('neutral');
    g.put(briggs, 'corridor', 0.9, 14, 0); briggs.setPose('behind');
    this.sit(rupert, 'prefects', 1.8, 6.55, 0, 0.47); rupert.setPose('write');
    // the props: a bucket by the end wall, a skipping rope on the pegs, your bag behind an armchair
    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.13, 0.3, 14, 1, true), new THREE.MeshStandardMaterial({ color: '#8a9098', roughness: 0.4, metalness: 0.7, side: THREE.DoubleSide }));
    bucket.position.set(-1.35, 0.15, 33.6); cor.scene.add(bucket);
    const rope = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.015, 5, 18), new THREE.MeshStandardMaterial({ color: '#c23a3a', roughness: 0.8 }));
    rope.position.set(1.98, 1.55, 9.9); rope.rotation.y = Math.PI / 2; cor.scene.add(rope);
    const bagHome = () => { if (day.bag === 'minty') { pre.scene.add(g.satchel); g.satchel.position.set(-2.0, 0.13, 6.6); g.satchel.rotation.set(0, 0.6, 0); } };
    bagHome();
    g.put(kid, 'corridor', 0.3, 12.6, 0);
    const corBox = new THREE.Box3(V(-1.7, 0.6, 0.4), V(11.6, 4.4, 35.6));
    const preBox = new THREE.Box3(V(-3.2, 0.6, 0.4), V(3.2, 3.4, 7.6));
    const dormBox = new THREE.Box3(V(-3.2, 0.5, 0.3), V(3.2, 3.3, 10.7));
    g.music('calm');
    await g.cutscene(async () => {
      D.cut(V(-1.0, 1.6, 9.5), V(0.4, 1.2, 15), 44);
      void g.ui.fade(0, 0.6);
      g.ui.place('Free time', 'Until prep at six', 3);
      await this.say(kid, 'Minty\'s got my bag. There has to be a way to get it back.', 'determined');
      g.chat(this.n(fx), 'i\'m on the window seat by Classics. come see me if u want that bag back. bring the tin 👀');
      g.chat('Piers', 'Minty has the new kid\'s bag in the prefects\' room lol. guarded by Rupert 🔐');
    });
    if (!g.alive()) return;

    // ---- the state of the afternoon
    let briggsDir = 1, briggsWait = 0, mintyT = 0, mintyCool = 0, rupertT = 6, rupertLook = 0, warned = false;
    let fixerAway = 0, fixerHasBag = false;
    const doorZ = 22.1;
    const mintyBusy = () => mintyCool <= 0 && (mintyT % 8) < 6;
    const seesKid = (c: Character, range: number, half: number) => {
      const dx = kid.root.position.x - c.root.position.x, dz = kid.root.position.z - c.root.position.z;
      const d = Math.hypot(dx, dz); if (d > range) return false;
      let a = Math.atan2(dx, dz) - c.root.rotation.y; a = Math.atan2(Math.sin(a), Math.cos(a));
      return Math.abs(a) < half;
    };
    const caught = async (by: Character, where: string) => {
      await g.interlude(async () => {
        audio.play('sting');
        if (g.key !== 'corridor') await g.goRoom('corridor', 1.4, doorZ, -Math.PI / 2, corBox);
        g.put(briggs, 'corridor', 1.0, doorZ - 1.4, 0); g.put(kid, 'corridor', 1.3, doorZ, Math.PI);
        D.cut(V(-1.3, 1.55, doorZ - 2.2), V(1.1, 1.3, doorZ - 0.6), 42);
        if (by === rupert) await this.say(rupert, 'Sir! SIR! Intruder in the prefects\' room!', 'angry', { name: 'Rupert (somewhere behind you)' });
        await this.say(briggs, `Out of bounds. ${where} Detention. Now.`, 'angry', { look: kid, pose: 'point' });
        if (day.phone) {
          await this.say(briggs, 'And I\'ll have that phone. You\'ll get it back at lights out.', 'cold', { pose: 'reach' });
          day.phone = false; g.dui.setPhoneOk(false); g.closePhone();
        }
        await this.detention();
        g.conduct(1, 'Out of bounds in the prefects\' room.');
        day.detentions++;
        g.setTime(day.minutes + 45, 'Free time');
        g.put(briggs, 'corridor', 0.9, 14, 0); briggsDir = 1;
        rupertT = 8; g.put(kid, 'corridor', 0.3, 12.6, 0);
        g.player?.behind();
      });
    };
    const haveBag = () => day.bag !== 'minty';
    const takeBag = (how: 'sneak' | 'trade' | 'photo') => {
      day.bag = how; g.satchel.removeFromParent(); g.dropStrap(); g.satchel.scale.setScalar(1);
      g.wearBag(kid);
      g.dui.toast('Got it', 'Your bag. Mum\'s letter is still inside.', '', 4); audio.play('chime');
      g.chat('Anonymous', how === 'sneak' ? 'someone just walked out of the prefects\' room with the new kid\'s bag. under RUPERT\'S NOSE 😭' : how === 'photo' ? 'Minty gave the bag back??? what happened' : 'bag mysteriously returned. ' + this.n(fx) + ' strikes again 🕵️');
      if (how === 'sneak') { g.rep('rugby', 1, 'that took nerve'); g.rep('toffs', -1); }
      g.ui.objective(haveBag() ? 'Optional: set traps in the dorm for tonight. Then lie low in the dorm until lights out.' : '');
    };

    // ---- the phone: map pins and the camera
    g.mapPins = () => {
      const pins = [{ x: kid.root.position.x, z: kid.root.position.z, label: 'You', colour: '#f0d78c', me: true }];
      if (g.key === 'corridor') {
        if (!fixerAway) pins.push({ x: fx.root.position.x, z: fx.root.position.z, label: this.n(fx), colour: '#8ad0ff', me: false });
        if (minty.root.parent) pins.push({ x: minty.root.position.x, z: minty.root.position.z, label: 'Minty', colour: '#ff9ad0', me: false });
        pins.push({ x: briggs.root.position.x, z: briggs.root.position.z, label: 'Mr Briggs', colour: '#e05a5a', me: false });
        if (!day.items.bucket) pins.push({ x: bucket.position.x, z: bucket.position.z, label: 'bucket', colour: '#c0c8d0', me: false });
        if (!day.items.rope) pins.push({ x: rope.position.x, z: rope.position.z, label: 'rope', colour: '#c23a3a', me: false });
      }
      return pins;
    };
    const tmp = new THREE.Vector3();
    const mintyInShot = () => {
      if (g.key !== 'corridor' || !minty.root.parent) return false;
      minty.head.getWorldPosition(tmp);
      const d = tmp.distanceTo(g.cam.position);
      tmp.project(g.cam);
      return d < 11 && tmp.z < 1 && Math.abs(tmp.x) < 0.4 && Math.abs(tmp.y) < 0.55;
    };
    g.onSnap = () => {
      g.dui.flash(); audio.play('shutter');
      if (!mintyInShot()) { g.dui.toast('Camera', 'A lovely photo of a wall.', '', 2.5); return; }
      if (!mintyBusy()) {
        g.dui.toast('Camera', 'Minty saw you. She snaps the book shut.', '', 3.5);
        minty.setPose('cross'); minty.setExpr('angry'); minty.lookTarget = kid.head.getWorldPosition(new THREE.Vector3());
        mintyCool = 12; return;
      }
      if (day.photo) { g.dui.toast('Camera', 'You\'ve already got her. Go and have a word.', '', 3); return; }
      day.photo = true; g.dui.toast('Photo saved', 'Minty, copying answers out of Mr Briggs\'s marking book. Gotcha.', '', 5); audio.play('chime');
      g.ui.objective(haveBag() ? null : 'You\'ve got Minty on camera. Go and have a word with her.');
    };

    // ---- things to walk up to
    const inCor = 'corridor' as const;
    g.hot = [
      // the fixer
      { key: inCor, at: V(-1.1, 0, 8.5), r: 1.4, label: () => fixerAway ? null : fixerHasBag ? `Take your bag from ${this.n(fx)}` : `Talk to ${this.n(fx)}`, act: () => void g.interlude(async () => {
        g.put(kid, 'corridor', -0.55, 7.5, -0.6); kid.lookTarget = fx.head.getWorldPosition(new THREE.Vector3());
        D.cut(V(0.95, 1.45, 9.9), V(-1.1, 1.0, 7.9), 40);
        if (fixerHasBag) { await this.say(fx, 'One bag. Slightly read. Don\'t ask how.', 'smug', { look: kid, pose: 'present' }); fixerHasBag = false; takeBag('trade'); return; }
        const opts = [haveBag() ? null : (day.tuck ? '"Can you get my bag back?"' : null), '"Anything I could use tonight?"', '"Never mind."'].filter(Boolean) as string[];
        const i = await this.choose(`${this.n(fx)}, on the window seat`, opts);
        const pick = opts[i];
        if (pick.startsWith('"Can')) {
          await this.say(fx, 'The bag? Easy. Mum\'s flapjacks. The whole tin. That\'s the price.', 'smug', { look: kid });
          const deal = await this.choose('Give up the flapjacks?', ['"Deal."', '"No chance."']);
          if (deal === 0) {
            day.tuck = false; this.fixerTraded = true;
            await this.say(kid, 'Deal. Don\'t eat them all at once.', 'neutral');
            await this.say(fx, 'No promises. Give me five minutes.', 'grin');
            fixerAway = 14; g.hide(fx);
          } else await this.say(fx, 'Your loss. Offer stands.', 'bored');
        } else if (pick.startsWith('"Any')) {
          await this.say(fx, 'Bucket by the end wall, past History. Skipping rope on the coat pegs. Bucket over the door, rope across the aisle at ankle height.', 'smug', { pose: 'point' });
          if (day.items.stink) await this.say(fx, 'And is that a stink bomb? Oh, that\'s beautiful. Right by the door.', 'grin');
          await this.say(fx, 'And keep away from Briggs near the prefects\' room. He\'s got eyes like a hawk.', 'neutral');
        }
      }) },
      // Minty on the window seat
      { key: inCor, at: V(-1.0, 0, 25.5), r: 1.4, label: () => !minty.root.parent || haveBag() ? null : day.photo ? 'Show Minty the photo' : 'Talk to Minty', act: () => void g.interlude(async () => {
        g.put(kid, 'corridor', -0.55, 24.4, -0.6);
        minty.setPose('idle'); minty.lookTarget = kid.head.getWorldPosition(new THREE.Vector3()); kid.lookTarget = minty.head.getWorldPosition(new THREE.Vector3());
        D.cut(V(0.95, 1.45, 26.9), V(-1.1, 1.0, 24.9), 40);
        if (!day.photo) { await this.say(minty, 'Ew. Go away. You\'re standing in my light.', 'disdain', { look: kid }); minty.setPose('write'); minty.lookTarget = null; return; }
        await this.say(kid, 'Nice book. Mr Briggs\'s marking book, isn\'t it? Smile.', 'smug');
        minty.setExpr('scared');
        const win = await this.wit(minty, 'That photo\'s fake. And even if it isn\'t, who\'d believe a scholarship kid?', [
          { t: '"Mr Briggs. He\'s right there."', q: 2 },
          { t: '"Let\'s ask the house chat. Two hundred people."', q: 2 },
          { t: '"Give me my bag or else."', q: 1 },
        ], 7, 'Minty goes very pale.', 'She sneers, but she\'s rattled.', 'sneer');
        void win;
        await this.say(minty, 'Fine! FINE. It\'s in the prefects\' room, behind the armchair. Rupert\'s in there. I\'ll get it. Delete the photo.', 'angry', { look: kid });
        const keep = await this.choose('Delete the photo?', ['"Deal. It\'s gone."', '"I\'ll keep it. Just in case."']);
        if (keep === 0) { day.photo = false; await this.say(kid, 'Deal. It\'s gone.', 'neutral'); g.rep('toffs', 1, 'Minty owes you one'); }
        else { this.photoKept = true; await this.say(kid, 'I\'ll keep it. Just in case.', 'smug'); minty.setExpr('angry'); g.rep('toffs', -1); }
        // she fetches it from the prefects' room
        minty.sitting = 0; minty.setPose('idle');
        await D.walk(minty, [[0.8, 25.5], [1.6, doorZ]], 1.8);
        g.hide(minty);
        audio.play('door');
        D.cut(V(-1.0, 1.5, 19.5), V(1.6, 1.1, doorZ), 42);
        await D.wait(1.6);
        audio.play('door');
        g.put(minty, 'corridor', 1.6, doorZ, Math.PI); minty.hands[1].add(g.satchel); g.satchel.position.set(0, -0.2, 0.06); minty.setPose('hold');
        await D.walk(minty, [[0.6, 24.2]], 1.6);
        minty.faceTowards(kid.root.position.x, kid.root.position.z);
        await this.say(minty, 'Take it. And you\'re dead to me.', 'cold', { look: kid, pose: 'present' });
        takeBag('photo');
        void D.walk(minty, [[0.6, 33.4], [10, 33.4]], 1.4).then(() => g.hide(minty));
      }) },
      // the Prefects' Common Room: out of bounds
      { key: inCor, at: V(1.55, 0, doorZ), r: 1.0, label: () => haveBag() ? null : 'Sneak into the Prefects\' room', act: () => {
        if (seesKid(briggs, 10, 0.75)) { void caught(briggs, 'The prefects\' room is out of bounds, and you know it.'); return; }
        void g.goRoom('prefects', 0, 1.7, 0, preBox);
        if (!warned) { warned = true; g.dui.toast('Sneaking', 'Rupert is at the desk with his back to you. When his chair creaks, FREEZE.', '', 6); }
      } },
      { key: 'prefects', at: pre.spots.bag, r: 1.1, label: () => haveBag() ? null : 'Take your bag', act: () => takeBag('sneak') },
      { key: 'prefects', at: pre.spots.door, r: 1.0, label: () => 'Slip back out', act: () => void g.goRoom('corridor', 1.3, doorZ, -Math.PI / 2, corBox) },
      // things to pick up
      { key: inCor, at: V(-1.2, 0, 33.4), r: 1.1, label: () => day.items.bucket ? null : 'Pick up the bucket', act: () => { day.items.bucket = true; bucket.removeFromParent(); g.dui.toast('Got', 'A bucket. Fill it in the dorm basin.', '', 3); audio.play('grab'); } },
      { key: inCor, at: V(1.5, 0, 9.9), r: 1.0, label: () => day.items.rope ? null : 'Take the skipping rope', act: () => { day.items.rope = true; rope.removeFromParent(); g.dui.toast('Got', 'A skipping rope. Ankle height would be cruel.', '', 3); audio.play('grab'); } },
      // through to Raven House
      { key: inCor, at: V(11.0, 0, 34.0), r: 1.2, label: () => 'Go to the dorm (Raven House)', act: () => void g.goRoom('dorm', 0, 1.9, 0, dormBox) },
      // the dorm: traps, a letter home, and lying low till lights out
      { key: 'dorm', at: dorm.spots.trapDoor, r: 1.0, label: () => day.traps.bucket ? null : day.items.bucket ? 'Balance the bucket of water on the door' : null, act: () => { day.traps.bucket = true; g.dui.toast('Trap set', 'A bucket of cold water, balanced on the door.', '', 3); audio.play('splash', 0.3); addTrapProps(); } },
      { key: 'dorm', at: dorm.spots.trapWire, r: 1.1, label: () => day.traps.wire ? null : day.items.rope ? 'Tie a tripwire across the aisle' : null, act: () => { day.traps.wire = true; g.dui.toast('Trap set', 'A skipping rope across the aisle, ankle height.', '', 3); audio.play('grab'); addTrapProps(); } },
      { key: 'dorm', at: V(0.9, 0, 1.6), r: 0.9, label: () => day.traps.stink ? null : day.items.stink ? 'Hide the stink bomb by the door' : null, act: () => { day.traps.stink = true; g.dui.toast('Trap set', 'One stink bomb, under the doormat.', '', 3); audio.play('grab'); } },
      { key: 'dorm', at: dorm.spots.desk, r: 1.1, label: () => 'Write a letter home (saves your day)', act: () => void g.interlude(() => this.letter('night')) },
      { key: 'dorm', at: V(1.1, 0, 8.5), r: 1.1, label: () => haveBag() ? 'Lie low until lights out' : 'Rest (not without your bag)', act: () => {
        if (haveBag()) { g.endFree(); return; }
        void g.interlude(async () => { D.cut(g.rel(kid, 0.4, 1.3, 1.2), g.headOf(kid), 38); await this.say(kid, 'Not without my bag. Mum\'s letter is in it.', 'determined'); });
      } },
      { key: 'dorm', at: dorm.spots.door, r: 1.0, label: () => 'Back to the Upper Corridor', act: () => void g.goRoom('corridor', 10.6, 34, -Math.PI / 2, corBox) },
    ];
    const trapGroup = new THREE.Group(); dorm.scene.add(trapGroup);
    const addTrapProps = () => {
      trapGroup.clear();
      if (day.traps.bucket) { const b = bucket.clone(); b.position.set(0.45, 2.38, 0.18); trapGroup.add(b); }
      if (day.traps.wire) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 2.7, 4), rope.material as THREE.Material); w.rotation.z = Math.PI / 2; w.position.set(0, 0.12, 4.0); trapGroup.add(w); }
    };
    addTrapProps();

    // ---- every frame of the afternoon
    const tick = (dt: number) => {
      g.setTime(day.minutes + dt * 0.5, day.minutes > 17 * 60 + 30 ? 'Prep soon' : 'Free time');
      // Briggs walks his beat, pausing at each end to look about
      if (briggsWait > 0) { briggsWait -= dt; briggs.speed = 0; if (briggsWait <= 0) briggsDir *= -1; }
      else {
        briggs.heading = briggsDir > 0 ? 0 : Math.PI;
        briggs.root.position.z += briggsDir * 0.9 * dt; briggs.speed = 0.9;
        if ((briggsDir > 0 && briggs.root.position.z > 30.5) || (briggsDir < 0 && briggs.root.position.z < 13.5)) briggsWait = 2.2;
      }
      // watching the prefects' door: a stare if you hang about there in his sight
      const nearDoor = g.key === 'corridor' && Math.hypot(kid.root.position.x - 1.5, kid.root.position.z - doorZ) < 3;
      const looking = nearDoor && seesKid(briggs, 10, 0.75);
      briggs.lookTarget = looking ? kid.head.getWorldPosition(new THREE.Vector3()) : null;
      briggs.setExpr(looking ? 'cold' : 'bored');
      // Minty copies answers, looking up now and then
      mintyT += dt; if (mintyCool > 0) { mintyCool -= dt; if (mintyCool <= 0) { minty.setPose('write'); minty.setExpr('neutral'); minty.lookTarget = null; } }
      else if (minty.sitting) { const up = !mintyBusy(); minty.setPose(up ? 'idle' : 'write'); minty.lookTarget = up ? V(0.5, 1.4, 22) : null; }
      // the fixer comes back with the goods
      if (fixerAway > 0) { fixerAway -= dt; if (fixerAway <= 0) { fixerAway = 0; fixerHasBag = true; this.sit(fx, 'corridor', -1.75, 8.5, Math.PI / 2, 0.48); g.chat(this.n(fx), 'got it 😎 window seat'); } }
      // Rupert's chair creaks... then he looks round. Move while he's looking and you're caught.
      if (g.key === 'prefects' && !haveBag()) {
        rupertT -= dt;
        if (rupertT < 0.9 && rupertT + dt >= 0.9) { audio.play('creak'); g.dui.toast('', 'Creeeak... FREEZE!', 'rep', 1.2); }
        if (rupertT <= 0) { rupertLook = 1.8; rupertT = 5 + Math.random() * 3.5; }
        if (rupertLook > 0) {
          rupertLook -= dt;
          rupert.lookTarget = kid.head.getWorldPosition(new THREE.Vector3()); rupert.twist = 1.2; rupert.setExpr('cold');
          if (kid.speed > 0.35 && rupertLook < 1.55) { rupertLook = 0; void caught(rupert, 'Rupert caught you red-handed.'); }
        } else { rupert.lookTarget = null; rupert.twist = 0; rupert.setExpr('bored'); }
      }
      // the camera finder
      if (g.dui.phoneOpen && g.dui.tab === 'camera') {
        const lock = mintyInShot();
        g.dui.finderState(lock, lock ? (mintyBusy() ? 'Minty, copying the marking book. Press A!' : 'She\'s looking up... wait') : g.key === 'corridor' ? 'Find Minty on the window seats' : 'Nothing worth filming here');
      }
    };
    g.ui.objective('Get your bag back from Minty');
    await g.free('Get your bag back from Minty', { walk: cor.walk, groundY: () => 0, camBox: corBox }, () => false, undefined, tick);
    for (const o of [bucket, rope, trapGroup]) o.removeFromParent();
    rupert.twist = 0; rupert.sitting = 0; minty.sitting = 0; fx.sitting = 0;
    g.satchel.removeFromParent(); g.dropStrap(); g.satchel.scale.setScalar(1);
    void bagHome;
  }

  /** Writing lines in detention: press A when the nib swings into the gold. */
  async detention(): Promise<void> {
    const g = this.g, D = this.D, briggs = g.cast.briggs;
    if (!g.alive() || D.fast) return;
    D.cut(g.rel(briggs, 0.4, 1.55, 1.3), g.headOf(briggs), 38);
    await this.say(briggs, 'Lines. "I must not go where I am not wanted." Neatly.', 'cold');
    const words = 'I must not go where I am not wanted. I must not go where I am not wanted.'.split(' ');
    let i = 0, t = 0, blots = 0, last = g.input.mashes();
    g.mashing = true;
    const page = () => words.map((w, k) => k < i ? w : '').join(' ') + (blots ? ` <s>${'✱'.repeat(Math.min(6, blots))}</s>` : '');
    await D.task(dt => {
      t += dt;
      const nib = (Math.sin(t * 2.7) + 1) / 2;
      if (g.input.mashes() !== last) {
        last = g.input.mashes();
        if (nib > 0.38 && nib < 0.62) { i++; audio.play('scribble'); } else { blots++; audio.play('miss', 0.5); }
      }
      g.dui.linesShow(true, 'Detention · Mr Briggs', page(), nib, [0.38, 0.62], `Press <b>A</b> when the nib is in the gold. ${i} / ${words.length} words`);
      return i >= words.length || t > 45 || D.fast;
    });
    g.mashing = false;
    g.dui.linesShow(false);
    await this.say(briggs, blots > 6 ? 'Is that ink or a crime scene? Out.' : 'Hm. Legible. Go on, get out.', 'bored');
  }

  // ------------------------------------------------------------------------------------------------ 10. lights out
  async night(): Promise<void> {
    const g = this.g, D = this.D, kid = this.kid, room = g.rooms.dorm, day = g.day, fx = this.fixer;
    const { briggs, rupert, hugo, minty, piers } = g.cast;
    g.setScene('dorm'); room.setNight?.(false); room.scene.userData.door = 0; room.scene.userData.torch = 0;
    this.sit(kid, 'dorm', 1.75, 8.5, -Math.PI / 2, 0.55); kid.setExpr('nervous');
    this.sit(fx, 'dorm', -1.75, 8.5, Math.PI / 2, 0.55); fx.setExpr('neutral');
    g.put(briggs, 'dorm', 0, 1.3, 0);
    // the bag sits safe on the end of your bed
    if (day.bag !== 'minty') { room.scene.add(g.satchel); g.satchel.position.set(2.0, 0.66, 9.1); g.satchel.rotation.set(0, -1.2, 0); g.satchel.visible = true; }
    let youHP = 3, hugoHP = 4;
    await g.cutscene(async () => {
      D.cut(V(-0.6, 1.8, 6.0), V(0.4, 1.2, 1.6), 44);
      void g.ui.fade(0, 0.6);
      g.ui.place('Raven House', 'Lights out', 3);
      g.music('none');
      await this.say(briggs, 'Lights out. Phones off. If I hear one peep, you\'ll be writing lines till Christmas.', 'bored', { look: kid });
      if (!day.phone) { await this.say(briggs, 'Here. Your phone. Off, mind.', 'cold', { pose: 'present' }); day.phone = true; g.dui.setPhoneOk(true); }
      room.setNight?.(true); audio.play('door');
      g.hide(briggs);
      await D.wait(1.0);
      // the group chat gives it away
      D.cut(g.rel(kid, -0.3, 1.25, 0.9), g.headOf(kid), 36);
      g.chat('Piers', 'raid at 11. bring the water 🤫');
      await D.wait(1.2);
      g.chat('Piers', 'WRONG CHAT. ignore');
      g.chat(this.n(fx), 'lol');
      await D.wait(0.8);
      D.cut(V(0.2, 1.4, 7.2), g.headOf(fx), 36);
      if (this.fixerTraded) {
        await this.say(fx, 'Thanks for the flapjacks. Free tip: they come at eleven, Piers first, Hugo last. Hugo\'s slow off the mark.', 'smug', { look: kid });
        hugoHP--;
      } else {
        await this.say(fx, 'Night. Don\'t let the toffs bite.', 'bored');
      }
      g.setTime(23 * 60 + 2, 'Lights out');
      await D.wait(1.0);
      // the door creaks open; a torch beam
      audio.play('creak');
      D.cut(V(1.0, 1.6, 6.2), V(0, 1.1, 0.5), 44);
      room.scene.userData.door = 0.2;
      await D.wait(0.8);
      room.scene.userData.door = 1.3;
      room.scene.userData.torch = 30;
      g.music('bully');
      let raiders = [piers, minty, rupert, hugo];
      g.put(piers, 'dorm', 0, 0.6, 0); piers.setExpr('grin');
      room.scene.userData.torchAt = V(0, 1.5, 0.5); room.scene.userData.torchLook = V(0.8, 0.6, 8);
      // the bucket
      if (day.traps.bucket) {
        await D.walk(piers, [[0, 1.2]], 1.2);
        audio.play('splash'); g.input.rumble(0.5, 0.5, 200);
        piers.setExpr('scared'); piers.setPose('defend');
        await this.say(piers, 'AAAH! COLD! MY HAIR! My hair cost forty pounds!', 'scared', { name: 'Piers' });
        await D.walk(piers, [[0, -0.6]], 2.6);
        g.hide(piers); raiders = raiders.filter(r => r !== piers);
        g.chat('Anonymous', 'why is Piers crying in the corridor and why is he wet 💀');
      } else {
        await D.walk(piers, [[-0.5, 2.6]], 1.2); piers.setPose('phone'); if (piers.phone) piers.phone.visible = true;
      }
      // the tripwire
      g.put(minty, 'dorm', 0, 0.6, 0); minty.setExpr('sneer');
      if (day.traps.wire) {
        await D.walk(minty, [[0, 3.9]], 1.4);
        audio.play('thud'); minty.setPose('defend'); minty.lean = 0.5; g.input.rumble(0.6, 0.4, 200);
        await this.say(minty, 'OW! Who puts a ROPE across a dorm? Psychopath!', 'angry');
        minty.lean = 0;
        await D.walk(minty, [[0, -0.6]], 2.2); g.hide(minty); raiders = raiders.filter(r => r !== minty);
      } else await D.walk(minty, [[0.5, 3.0]], 1.3);
      // Rupert and Hugo
      g.put(rupert, 'dorm', 0, 0.6, 0); g.put(hugo, 'dorm', 0, 0.2, 0);
      void D.walk(rupert, [[0.3, 4.6]], 1.2, () => 0, 0);
      await D.walk(hugo, [[-0.2, 3.6]], 1.0, () => 0, 0);
      room.scene.userData.torchAt = V(0.3, 1.5, 4.6);
      if (day.traps.stink) {
        audio.play('pop', 0.8);
        hugo.setExpr('wince'); rupert.setExpr('wince');
        await this.say(hugo, 'Urgh! What IS that? It smells like... like a Labour conference.', 'wince');
        hugoHP--;
      }
      kid.sitting = 0; kid.setPose('idle');
      g.put(kid, 'dorm', 0.5, 7.2, Math.PI);
      D.cut(V(-1.2, 1.5, 7.6), g.headOf(rupert), 38);
      rupert.setPose('pocket'); rupert.setExpr('cold'); rupert.lookTarget = kid.head.getWorldPosition(new THREE.Vector3());
      await this.say(rupert, 'Told you. See you tonight. Hugo, the new one needs a bath.', 'cold');
      // allies from the lunch table
      await this.allies(raiders, (n: number) => { hugoHP -= n; });
      // one last exchange with Rupert
      D.cut(V(-1.2, 1.45, 6.4), V(0.3, 1.3, 4.8), 40);
      const zing = await this.wit(rupert, 'You do know nobody will ever like you here? You\'re a box we tick for the brochure.', [
        { t: '"Then why are you in my dorm at eleven at night, Rupert?"', q: 2 },
        { t: '"Says the boy whose dad pays people to like him."', q: 1 },
        { t: '"Leave me alone!"', q: 0 },
      ], 6, 'Even Hugo snorts. Rupert\'s ears go red.', 'Rupert smiles. That\'s worse.', 'cold');
      if (zing) hugoHP--;
      hugoHP = Math.max(2, hugoHP);
      // the showdown
      await this.say(rupert, 'Hugo. Now.', 'angry', { pose: 'point' });
      g.put(hugo, 'dorm', 0.45, 5.6, 0); g.put(kid, 'dorm', 0.45, 6.75, Math.PI);
      hugo.setPose('cross'); hugo.setExpr('angry'); kid.setExpr('determined');
      g.hide(rupert);
      g.put(rupert, 'dorm', -0.7, 2.6, 0); rupert.setPose('cross');
      D.cut(V(-1.25, 1.35, 6.2), V(0.5, 1.15, 6.15), 52);
      room.scene.userData.torchAt = V(-0.7, 1.5, 2.6); room.scene.userData.torchLook = V(0.45, 1.0, 6.2);
      this.beatHugo = await this.fight(hugo, youHP, hugoHP);
      // whoever won, the noise brings Briggs
      if (this.beatHugo) {
        hugo.setPose('defend'); hugo.setExpr('wince');
        await D.walk(hugo, [[0.4, 4.6]], 2.4);
        hugo.sitting = 1; hugo.sitH = 0.12;
        await this.say(rupert, 'This isn\'t over, scholarship.', 'angry', { look: kid });
        void D.walk(rupert, [[0, -0.6]], 2.8).then(() => g.hide(rupert));
      } else {
        kid.setPose('defend'); kid.setExpr('wince');
        await this.say(rupert, 'Ha! Welcome to Ravenscourt.', 'grin');
        await D.wait(0.4);
        await this.say(rupert, '...Footsteps. Leg it!', 'scared');
        void D.walk(rupert, [[0, -0.6]], 2.8).then(() => g.hide(rupert));
        void D.walk(hugo, [[0, -0.6]], 2.0).then(() => g.hide(hugo));
      }
      if (g.day.table === 'swots') { audio.play('alarm'); g.chat('Priya', 'fire bell. you\'re welcome 🔔'); }
      await D.wait(1.0);
      // Briggs, in his dressing gown
      room.setNight?.(false); room.scene.userData.torch = 0;
      g.put(briggs, 'dorm', 0, 0.6, 0); briggs.setExpr('angry');
      await D.walk(briggs, [[0, 2.4]], 1.6);
      D.cut(V(1.1, 1.5, 4.4), g.headOf(briggs), 38);
      await this.say(briggs, 'WHAT is going on in here? It\'s eleven o\'clock!', 'angry', { pose: 'point' });
      kid.setPose('idle');
      D.cut(g.rel(kid, 0.4, 1.3, 1.2), g.headOf(kid), 36);
      const evidence = this.photoKept || day.goodwill >= 2 || (['rugby', 'scholars'].includes(day.table) && !this.allyless);
      const v = await this.choose('Mr Briggs wants an answer', ['"It was me, sir. I started it."', '"It was Rupert\'s lot. They raided us."', 'Say nothing']);
      D.cut(V(1.1, 1.5, 4.4), g.headOf(briggs), 38);
      if (v === 0) {
        this.verdict = 'Owned up';
        await this.say(kid, 'It was me, sir. I started it.', 'determined');
        await this.say(briggs, 'Hmph. Honest, at least. That\'s more than I get from this lot. Detention, tomorrow.', 'cold');
        g.conduct(1, 'Owned up to a fight after lights out.'); g.goodwill(1, 'Briggs respects honesty');
        for (const c of CLIQUES) if (c.id !== 'toffs') g.rep(c.id, 1);
        g.chat('Anonymous', 'new kid took the blame for Rupert\'s raid. didn\'t grass. respect 🫡');
      } else if (v === 1) {
        this.verdict = evidence ? 'Blamed Rupert (believed)' : 'Blamed Rupert (not believed)';
        await this.say(kid, 'It was Rupert\'s lot, sir. They came in to raid us.', 'angry');
        if (evidence) {
          await this.say(briggs, this.photoKept ? 'And Minty has been in my marking book, I hear? Right. Rupert, Hugo, Minty. My study, tomorrow.' : 'I believe you, as it happens. Rupert. My study. Tomorrow.', 'angry');
          g.rep('toffs', -2, 'you grassed'); g.goodwill(1);
          g.chat('Rupert', 'you\'re going to regret that. 🐍');
        } else {
          await this.say(briggs, 'Your word against a prefect\'s? Don\'t be absurd. Detention.', 'cold');
          g.conduct(1, 'Accused a prefect without proof.'); g.rep('toffs', -1);
        }
      } else {
        this.verdict = 'Said nothing';
        await D.wait(1.2);
        await this.say(briggs, 'Nothing? Fine. Then EVERYONE in this house has detention.', 'angry');
        g.conduct(1, 'Fighting after lights out.');
        for (const c of CLIQUES) if (c.id !== 'toffs') g.rep(c.id, 1);
      }
      await this.say(briggs, 'Lights. Out.', 'cold');
      g.hide(briggs); if (!this.beatHugo) g.hide(hugo); else { hugo.sitting = 0; g.hide(hugo); }
      room.setNight?.(true); audio.play('door');
      // the letter from Mum
      this.sit(kid, 'dorm', 1.75, 8.5, -Math.PI / 2, 0.55);
      kid.setPose('clutch'); kid.setExpr('sad');
      D.cut(g.rel(kid, -0.4, 1.2, 1.0), g.headOf(kid), 34);
      g.music('calm');
      await D.wait(0.8);
      const gb = day.goodbye;
      await this.say(null, `<i>"Dear love. If you're reading this, you've survived day one. ${gb === 'hug' ? 'Thank you for that hug on the gravel. I needed it more than you did.' : gb === 'wave' ? 'I saw your little wave. Dad pretended he didn\'t cry.' : 'I know you didn\'t want a fuss in front of everyone. I understood. Mostly.'}</i>`, undefined, { name: 'Mum\'s letter', auto: 9 });
      await this.say(null, '<i>Remember who you are. You earned your place there. Nobody gave it to you. Love you to the moon. Mum. P.S. Share the flapjacks."</i>', undefined, { name: 'Mum\'s letter', auto: 8 });
      kid.setExpr(this.beatHugo ? 'determined' : 'kind');
      await this.say(kid, this.beatHugo ? 'Day one. Done.' : 'Okay. Day two, then.', this.beatHugo ? 'determined' : 'kind', { auto: 2.4 });
      await D.wait(0.6);
      await g.ui.fade(1, 1.4);
    });
    room.setNight?.(false); room.scene.userData.torch = 0; room.scene.userData.door = 0;
    g.satchel.removeFromParent(); g.dropStrap(); g.satchel.scale.setScalar(1);
    for (const c of [kid, fx, hugo]) c.sitting = 0;
  }
  private allyless = false;

  /** The friends you made at lunch come through the door (or don't). */
  async allies(raiders: Character[], weaken: (n: number) => void): Promise<void> {
    const g = this.g, D = this.D, day = this.g.day;
    const t = day.table;
    if (t === 'rugby') {
      const a = g.extra(0), b = g.extra(2);
      g.put(a, 'dorm', 0, 0.6, 0); g.put(b, 'dorm', 0.4, 0.3, 0); a.setExpr('angry'); b.setExpr('angry');
      void D.walk(b, [[0.6, 2.4]], 2.2);
      await D.walk(a, [[-0.3, 2.8]], 2.4);
      D.cut(V(1.1, 1.5, 5.0), g.headOf(a), 38);
      await this.say(a, 'Oi! Leave it out! Nobody raids the new winger!', 'angry', { name: 'Dev, rugby captain' });
      for (const r of raiders) if (r === g.cast.piers || r === g.cast.minty) { g.hide(r); }
      g.dui.toast('Allies', 'The Rugby lot pile in. Piers and Minty are carried out, kicking.', '', 4);
      weaken(1); return;
    }
    if (t === 'scholars') {
      const a = this.spare, b = g.extra(8);
      g.put(a, 'dorm', 0, 0.6, 0); g.put(b, 'dorm', 0.4, 0.3, 0); a.setExpr('determined');
      void D.walk(b, [[0.6, 2.2]], 2.0);
      await D.walk(a, [[-0.4, 2.6]], 2.2);
      D.cut(V(1.1, 1.5, 5.0), g.headOf(a), 38);
      await this.say(a, 'We heard. Scholarship lot stick together.', 'determined');
      g.dui.toast('Allies', 'The Scholarship table block the door. Rupert can\'t bring anyone else in.', '', 4);
      weaken(1); return;
    }
    if (t === 'swots') { g.dui.toast('Allies', 'Somewhere upstairs, Priya\'s finger is hovering over the fire bell.', '', 4); weaken(1); return; }
    if (t === 'day') { g.dui.toast('Allies', 'The Day-kids are at home, asleep, like normal people. Should\'ve thought of that.', '', 5); this.allyless = true; return; }
    if (t === 'toffs') {
      const won = day.rep.toffs >= 2;
      g.dui.toast('Allies', won ? 'Rupert hesitates. You sat at his table and held your own.' : 'The Toffs laugh. You\'re on your own.', '', 4);
      if (won) weaken(1); else this.allyless = true;
      return;
    }
    this.allyless = true;
  }

  /** Hugo winds up; press as the ring closes on the gold to dodge and shove him back. Early or late, you take it. */
  async fight(foe: Character, youHP: number, foeHP: number): Promise<boolean> {
    const g = this.g, D = this.D, kid = this.kid;
    if (!g.alive()) return false;
    if (D.fast) return true;
    const maxYou = youHP, maxFoe = foeHP;
    g.dui.hearts(true, youHP, maxYou, foeHP, maxFoe, 'Hugo');
    g.ui.objective('Press A as the ring closes on the gold to dodge and shove back');
    g.mashing = true;
    let round = 0;
    const screen = (c: Character) => { const p = c.head.getWorldPosition(new THREE.Vector3()).project(g.cam); return [(p.x + 1) / 2 * innerWidth, (1 - p.y) / 2 * innerHeight]; };
    while (youHP > 0 && foeHP > 0 && g.alive() && !D.fast) {
      foe.setPose('cross'); foe.lean = 0.05; kid.setPose('defend'); kid.lean = 0; kid.move = 'guard';
      await D.wait(0.5 + Math.random() * 0.7);
      // the wind-up
      foe.setPose('grab'); foe.lean = -0.12; foe.setExpr('angry');
      const dur = Math.max(0.7, 1.15 - round * 0.08);
      let t = 0, last = g.input.mashes(), result = '' as 'hit' | 'early' | 'late' | '';
      await D.task(dt => {
        t += dt;
        const ring = 1 - (t / dur) * 1.2;
        g.dui.fightRing(true, ring, ring > 0.22 ? 'wait...' : ring > -0.12 ? 'NOW!' : '');
        if (g.input.mashes() !== last) { last = g.input.mashes(); result = ring <= 0.22 && ring >= -0.12 ? 'hit' : 'early'; return true; }
        if (ring < -0.2) { result = 'late'; return true; }
        return D.fast;
      });
      g.dui.fightRing(false);
      if (result === 'hit') {
        // sidestep and shove
        kid.setPose('push'); kid.playOnce((['jab', 'cross', 'hook', 'uppercut'] as const)[round % 4]); audio.play('punch'); g.input.rumble(0.7, 0.6, 180);
        const [sx, sy] = screen(foe); g.dui.star(sx, sy);
        foe.setPose('defend'); foe.setExpr('wince'); foe.lean = -0.3;
        await D.walk(foe, [[foe.root.position.x, foe.root.position.z - 0.35]], 3, () => 0, 0);
        foeHP--;
      } else {
        foe.setPose('shove'); foe.lean = 0.25; audio.play('thud'); g.input.rumble(0.9, 0.7, 260);
        kid.setPose('defend'); kid.playOnce('hit'); kid.setExpr('wince'); kid.lean = -0.3;
        const old = D.handheld; D.handheld = 3; setTimeout(() => { D.handheld = old; }, 220);
        g.dui.toast('', result === 'early' ? 'Too early!' : 'Too slow!', 'rep', 1.2);
        await D.walk(kid, [[kid.root.position.x, Math.min(7.6, kid.root.position.z + 0.3)]], 3, () => 0, Math.PI);
        youHP--;
        // step back in
        await D.walk(foe, [[foe.root.position.x, kid.root.position.z - 1.15]], 1.6, () => 0, 0);
      }
      kid.lean = 0; kid.setExpr('determined');
      g.dui.hearts(true, youHP, maxYou, foeHP, maxFoe, 'Hugo');
      round++;
    }
    g.mashing = false; kid.move = null; kid.setPose('idle');
    g.ui.objective(null);
    await D.wait(0.5);
    g.dui.hearts(false);
    return foeHP <= 0;
  }
}

export type { Opt };
