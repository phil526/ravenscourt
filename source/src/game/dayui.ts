// Day One's extra screens, drawn over the 3D in the same navy, burgundy, gold and parchment as the rest: the clock
// and conduct marks, group-chat pop-ups, the phone (chat, house standing, map, camera), the Latin chanting lane, the
// comeback timer, the fight ring, writing lines in detention, and the end-of-day report.

import { CLIQUES, type DayState } from './day';

const CSS = `
.dhud{position:absolute;left:1.6vw;top:1.6vh;display:none;align-items:center;gap:.8vw;padding:.6vh 1vw;font-size:min(3.2vw,2vh);color:var(--ink)}
.dhud.on{display:flex}
.lb.top.on ~ #ui .dhud{top:calc(9vh + 1vh)}
.dhud .clk{font-weight:700;letter-spacing:.08em;color:var(--burg);font-variant-numeric:tabular-nums}
.dhud .where{font-style:italic}
.dhud .pips{display:flex;gap:3px;margin-left:.4vw}
.dhud .pip{width:1.1vh;height:1.1vh;border-radius:50%;border:1.5px solid var(--burg);background:transparent}
.dhud .pip.on{background:var(--burg)}
.dhud .ph{margin-left:.6vw;padding:.2vh .6em;border:1.5px solid var(--navy);border-radius:3px;color:var(--navy);font-size:.85em;cursor:pointer;pointer-events:auto}
.dhud .ph.off{opacity:.35;text-decoration:line-through}
.toasts{position:absolute;right:1.6vw;top:9vh;display:flex;flex-direction:column;gap:.8vh;align-items:flex-end;width:min(70vw,360px)}
.toast{padding:.8vh 1vw;background:rgba(20,28,54,.92);color:#f4e8cc;border:1.5px solid rgba(212,175,90,.7);border-radius:10px 10px 2px 10px;font-size:min(3.2vw,1.9vh);line-height:1.3;box-shadow:0 6px 18px rgba(0,0,0,.45);animation:tin .3s ease-out;max-width:100%}
.toast b{color:#f0d78c;display:block;font-size:.85em;letter-spacing:.06em}
.toast.rep{border-radius:4px;background:rgba(122,31,43,.92)}
.toast.out{opacity:0;transform:translateX(20px);transition:all .4s}
@keyframes tin{from{opacity:0;transform:translateX(30px)}}
.phone{position:absolute;right:2vw;top:50%;transform:translateY(-50%) translateX(130%);width:min(44vw,300px);height:min(78vh,560px);background:#0e1428;border:3px solid #c9a24a;border-radius:26px;box-shadow:0 0 0 6px #1a2240,0 16px 40px rgba(0,0,0,.6);transition:transform .3s cubic-bezier(.3,.8,.3,1);display:flex;flex-direction:column;overflow:hidden;pointer-events:auto;color:#f4e8cc}
.phone.on{transform:translateY(-50%)}
.phone .top{padding:1.2vh 1vw .6vh;text-align:center;font-size:min(3vw,1.6vh);letter-spacing:.1em;color:#c9a24a}
.phone .tabs{display:flex;border-bottom:1px solid rgba(201,162,74,.4)}
.phone .tab{flex:1;text-align:center;padding:.8vh 0;font-size:min(3vw,1.7vh);cursor:pointer;opacity:.6}
.phone .tab.on{opacity:1;color:#f0d78c;box-shadow:inset 0 -3px 0 #c9a24a}
.phone .body{flex:1;overflow:hidden;padding:1vh .8vw;font-size:min(3.2vw,1.85vh);display:flex;flex-direction:column;gap:.7vh}
.phone .msg{max-width:88%;padding:.6vh .7vw;border-radius:10px;background:#24305a;align-self:flex-start;line-height:1.3}
.phone .msg b{display:block;font-size:.8em;color:#f0d78c}
.phone .msg.me{align-self:flex-end;background:#7a1f2b}
.phone .bar{height:1vh;background:#24305a;border-radius:5px;overflow:hidden;position:relative}
.phone .bar i{position:absolute;top:0;bottom:0;left:50%;background:#c9a24a}
.phone .row{display:flex;justify-content:space-between;font-size:.9em;margin-top:.4vh}
.phone canvas{width:100%;flex:1;border-radius:8px;background:#1a2240}
.phone .foot{padding:.6vh;text-align:center;font-size:min(2.6vw,1.45vh);opacity:.7}
.finder{position:absolute;inset:6vh 6vw;display:none;border:0}
.finder.on{display:block}
.finder i{position:absolute;width:6vh;height:6vh;border:3px solid rgba(255,255,255,.9)}
.finder i:nth-child(1){left:0;top:0;border-right:0;border-bottom:0}.finder i:nth-child(2){right:0;top:0;border-left:0;border-bottom:0}
.finder i:nth-child(3){left:0;bottom:0;border-right:0;border-top:0}.finder i:nth-child(4){right:0;bottom:0;border-left:0;border-top:0}
.finder .rec{position:absolute;left:3vh;top:2.4vh;color:#fff;font:700 2vh Georgia;letter-spacing:.1em}
.finder .rec::before{content:"";display:inline-block;width:1.4vh;height:1.4vh;background:#e33;border-radius:50%;margin-right:.6em;animation:blink 1s infinite}
.finder .aim{position:absolute;left:50%;top:50%;width:22vh;height:22vh;transform:translate(-50%,-50%);border:2px dashed rgba(255,255,255,.55);border-radius:6px}
.finder .aim.lock{border-color:#f0d78c;border-style:solid}
.finder .tip{position:absolute;left:50%;bottom:3vh;transform:translateX(-50%);color:#fff;font-size:2.2vh;text-shadow:0 2px 6px #000;white-space:nowrap}
.flash{position:fixed;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:7;transition:opacity .35s}
@keyframes blink{50%{opacity:.2}}
.lane{position:absolute;left:50%;bottom:22vh;transform:translateX(-50%);width:min(92vw,820px);height:12vh;display:none}
.lane.on{display:block}
.lane .track{position:absolute;inset:0;background:linear-gradient(180deg,rgba(20,28,54,.85),rgba(20,28,54,.7));border:2px solid #c9a24a;border-radius:8vh}
.lane .ring{position:absolute;left:9%;top:50%;width:9vh;height:9vh;transform:translate(-50%,-50%);border:4px solid #f0d78c;border-radius:50%;box-shadow:0 0 18px rgba(240,215,140,.5)}
.lane .ring.hit{animation:pulse .2s}
@keyframes pulse{50%{transform:translate(-50%,-50%) scale(1.15)}}
.lane .note{position:absolute;top:50%;transform:translate(-50%,-50%);padding:.8vh 1.2vw;background:linear-gradient(180deg,#f8eed6,#ecdcb6);border:2px solid #b99550;border-radius:4px;font:700 italic min(3.6vw,2.4vh) Georgia;color:#2a1a10;white-space:nowrap}
.lane .note.good{background:#c9a24a;color:#fff}
.lane .note.miss{opacity:.3}
.lane .judge{position:absolute;left:9%;top:-5vh;transform:translateX(-50%);font:700 min(4vw,3vh) Georgia;color:#f0d78c;text-shadow:0 2px 8px #000;white-space:nowrap}
.lane .score{position:absolute;right:2vw;top:-4.4vh;color:#f4e8cc;font-size:min(3.2vw,2vh);text-shadow:0 1px 4px #000}
.wit{position:absolute;left:50%;bottom:52vh;transform:translateX(-50%);width:min(86vw,520px);height:1.2vh;background:rgba(20,28,54,.8);border:1.5px solid #c9a24a;border-radius:1vh;overflow:hidden;display:none}
.wit.on{display:block}
.wit i{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(90deg,#7a1f2b,#f0d78c)}
.wit b{position:absolute;left:0;right:0;top:-3.4vh;text-align:center;color:#f0d78c;font-size:min(3.4vw,2.1vh);text-shadow:0 2px 6px #000;letter-spacing:.08em}
.fight{position:absolute;left:50%;top:44%;width:24vh;height:24vh;transform:translate(-50%,-50%);display:none}
.fight.on{display:block}
.fight .core{position:absolute;left:50%;top:50%;width:8vh;height:8vh;transform:translate(-50%,-50%);border-radius:50%;border:4px solid #f0d78c;box-shadow:0 0 14px rgba(240,215,140,.6)}
.fight .shrink{position:absolute;left:50%;top:50%;border-radius:50%;border:3px solid #fff;transform:translate(-50%,-50%)}
.fight .lbl{position:absolute;left:50%;top:100%;transform:translateX(-50%);white-space:nowrap;color:#fff;font:700 min(4vw,2.6vh) Georgia;text-shadow:0 2px 6px #000;letter-spacing:.1em}
.hp{position:absolute;left:50%;top:12vh;transform:translateX(-50%);display:none;gap:3vw;color:#f4e8cc;font-size:min(3.4vw,2.1vh);text-shadow:0 1px 4px #000}
.hp.on{display:flex}
.hp span{display:flex;align-items:center;gap:.5vw}
.hp i{display:inline-block;width:2.2vh;height:2.2vh;border-radius:50%;background:#c9a24a;border:2px solid #fff}
.hp i.off{background:transparent;opacity:.5}
.lines{position:absolute;left:50%;top:22vh;transform:translateX(-50%);width:min(88vw,640px);padding:2vh 2vw;display:none;text-align:left}
.lines.on{display:block}
.lines h3{margin:0 0 1vh;color:var(--burg);font-size:min(4vw,2.6vh);letter-spacing:.06em}
.lines .page{font:italic min(4vw,2.6vh)/1.8 Georgia;min-height:6em;background:repeating-linear-gradient(180deg,transparent 0 calc(1.8em - 1px),rgba(31,45,82,.25) calc(1.8em - 1px) 1.8em);color:#1f2d52}
.lines .page s{color:#7a1f2b;text-decoration:none}
.lines .meter{position:relative;height:1.6vh;margin-top:1.4vh;background:rgba(31,45,82,.2);border-radius:1vh}
.lines .meter .zone{position:absolute;top:0;bottom:0;background:rgba(201,162,74,.6);border-radius:1vh}
.lines .meter .nib{position:absolute;top:-.6vh;width:.6vh;height:2.8vh;background:#7a1f2b;border-radius:.3vh}
.lines .hint{position:static;color:var(--ink);text-shadow:none;margin-top:1vh}
.report{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(92vw,620px);max-height:86vh;padding:2.4vh 2.4vw;display:none;pointer-events:auto;overflow:hidden}
.report.on{display:block}
.report h2{margin:0;text-align:center;color:var(--burg);letter-spacing:.1em;font-size:min(5vw,3.4vh)}
.report .sub{text-align:center;font-style:italic;margin:.4vh 0 1.4vh;font-size:min(3.2vw,2vh)}
.report table{width:100%;border-collapse:collapse;font-size:min(3.2vw,1.95vh)}
.report td{padding:.45vh .4vw;border-bottom:1px solid rgba(122,31,43,.2)}
.report td:last-child{text-align:right;font-weight:700}
.report .verdict{margin-top:1.2vh;text-align:center;font-style:italic;font-size:min(3.4vw,2.1vh)}
.report .menu{position:static;transform:none;margin:1.6vh auto 0;min-width:0;width:min(70vw,320px)}
.tphone{position:absolute;right:4vw;bottom:34vh;width:9vh;height:9vh;border-radius:50%;display:none;align-items:center;justify-content:center;background:rgba(20,28,54,.75);border:2px solid #c9a24a;color:#f0d78c;font:700 1.8vh Georgia;pointer-events:auto}
.touch.on ~ .tphone.can{display:flex}
`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e;
}

export type PhoneTab = 'chat' | 'house' | 'map' | 'camera';
export interface MapPin { x: number; z: number; label: string; colour: string; me?: boolean }

export class DayUI {
  readonly hudEl = el('div', 'dhud panel');
  private clk = el('span', 'clk'); private where = el('span', 'where'); private pips = el('span', 'pips'); readonly phBtn = el('span', 'ph', 'Phone');
  private toasts = el('div', 'toasts');
  readonly phoneEl = el('div', 'phone');
  private tabsEl = el('div', 'tabs'); private body = el('div', 'body'); private foot = el('div', 'foot');
  readonly finder = el('div', 'finder', '<i></i><i></i><i></i><i></i><div class="rec">REC</div><div class="aim"></div><div class="tip"></div>');
  private flashEl = el('div', 'flash');
  readonly lane = el('div', 'lane', '<div class="track"></div><div class="ring"></div><div class="judge"></div><div class="score"></div>');
  readonly wit = el('div', 'wit', '<i></i><b>Think fast!</b>');
  readonly fight = el('div', 'fight', '<div class="core"></div><div class="shrink"></div><div class="lbl"></div>');
  readonly hp = el('div', 'hp');
  readonly lines = el('div', 'lines panel', '<h3></h3><div class="page"></div><div class="meter"><div class="zone"></div><div class="nib"></div></div><div class="hint"></div>');
  readonly report = el('div', 'report panel');
  readonly tphone = el('div', 'tphone', 'Phone');
  tab: PhoneTab = 'chat';
  phoneOpen = false;
  onTab: (t: PhoneTab) => void = () => {};
  onPhoneButton: () => void = () => {};
  private mapCanvas = el('canvas');

  constructor(hud: HTMLElement) {
    const st = el('style'); st.textContent = CSS; document.head.append(st);
    this.hudEl.append(this.clk, this.where, this.pips, this.phBtn);
    this.phBtn.addEventListener('pointerdown', e => { e.stopPropagation(); this.onPhoneButton(); });
    this.tphone.addEventListener('pointerdown', e => { e.stopPropagation(); this.onPhoneButton(); });
    const tabs: [PhoneTab, string][] = [['chat', 'Chat'], ['house', 'House'], ['map', 'Map'], ['camera', 'Camera']];
    for (const [t, n] of tabs) { const b = el('div', 'tab', n); b.dataset.t = t; b.addEventListener('pointerdown', e => { e.stopPropagation(); this.setTab(t); this.onTab(t); }); this.tabsEl.append(b); }
    this.phoneEl.append(el('div', 'top', 'RAVEN HOUSE · 4G'), this.tabsEl, this.body, this.foot);
    this.mapCanvas.width = 280; this.mapCanvas.height = 420;
    hud.append(this.hudEl, this.toasts, this.finder, this.lane, this.wit, this.fight, this.hp, this.lines, this.phoneEl, this.report, this.tphone);
    document.body.append(this.flashEl);
  }

  // ---------- the clock strip
  showHud(on: boolean): void { this.hudEl.classList.toggle('on', on); }
  setClock(time: string, where: string): void { this.clk.textContent = time; this.where.textContent = where; }
  setConduct(n: number): void { this.pips.innerHTML = ''; this.pips.title = 'Conduct marks'; for (let i = 0; i < 5; i++) this.pips.append(el('span', 'pip' + (i < n ? ' on' : ''))); }
  setPhoneOk(ok: boolean): void { this.phBtn.classList.toggle('off', !ok); this.tphone.classList.toggle('can', ok); }

  // ---------- pop-ups
  toast(who: string, text: string, kind: '' | 'rep' = '', secs = 4.5): void {
    const t = el('div', 'toast' + (kind ? ' ' + kind : ''), `<b>${who}</b>${text}`);
    this.toasts.prepend(t);
    while (this.toasts.children.length > 3) this.toasts.lastElementChild!.remove();
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 450); }, secs * 1000);
  }

  // ---------- the phone
  openPhone(on: boolean): void { this.phoneOpen = on; this.phoneEl.classList.toggle('on', on && this.tab !== 'camera'); this.finder.classList.toggle('on', on && this.tab === 'camera'); }
  setTab(t: PhoneTab): void {
    this.tab = t;
    for (const b of this.tabsEl.children) (b as HTMLElement).classList.toggle('on', (b as HTMLElement).dataset.t === t);
    this.openPhone(this.phoneOpen);
  }
  cycleTab(d: number): void { const all: PhoneTab[] = ['chat', 'house', 'map', 'camera']; this.setTab(all[(all.indexOf(this.tab) + d + 4) % 4]); this.onTab(this.tab); }
  paintPhone(d: DayState, pad: boolean, pins: MapPin[] | null): void {
    this.foot.textContent = pad ? 'LB / RB: switch   B: put away' : 'Tab: switch   P: put away';
    if (this.tab === 'chat') {
      this.body.innerHTML = '';
      const last = d.chat.slice(-7);
      if (!last.length) this.body.append(el('div', 'msg', '<b>Raven House 🐦</b>No messages yet.'));
      for (const m of last) this.body.append(el('div', 'msg' + (m.me ? ' me' : ''), `<b>${m.who}</b>${m.text}`));
    } else if (this.tab === 'house') {
      this.body.innerHTML = '';
      this.body.append(el('div', '', '<b style="color:#f0d78c">What the house thinks of you</b>'));
      for (const c of CLIQUES) {
        const v = d.rep[c.id];
        const row = el('div', 'row', `<span>${c.name}</span><span>${v > 0 ? '+' : ''}${v}</span>`);
        const bar = el('div', 'bar'); const fill = el('i'); const w = Math.min(50, Math.abs(v) * 10);
        fill.style.width = w + '%'; fill.style.left = v >= 0 ? '50%' : 50 - w + '%'; fill.style.background = c.colour; bar.append(fill);
        this.body.append(row, bar);
      }
      this.body.append(el('div', 'row', `<span>Staff goodwill</span><span>${d.goodwill > 0 ? '+' : ''}${d.goodwill}</span>`));
      this.body.append(el('div', 'row', `<span>Conduct marks</span><span>${d.conduct} / 5</span>`));
      this.body.append(el('div', '', `<i style="opacity:.75;font-size:.85em">Five conduct marks and the scholarship goes under review.</i>`));
    } else if (this.tab === 'map') {
      if (this.mapCanvas.parentElement !== this.body) { this.body.innerHTML = ''; this.body.append(this.mapCanvas); }
      this.drawMap(pins ?? []);
    }
  }
  private drawMap(pins: MapPin[]): void {
    const c = this.mapCanvas, g = c.getContext('2d')!;
    g.clearRect(0, 0, c.width, c.height);
    // the Upper Corridor, its corner, and the doors off it (x -2..12, z 0..36 in world units)
    const sx = (x: number) => 40 + (x + 2.1) * 15, sz = (z: number) => c.height - 20 - z * 10.6;
    g.fillStyle = '#2b3866'; g.fillRect(sx(-2.1), sz(36.2), 63, sz(0) - sz(36.2)); g.fillRect(sx(-2.1), sz(36.2), sx(12.3) - sx(-2.1), 44);
    g.strokeStyle = '#c9a24a'; g.lineWidth = 1.5; g.strokeRect(sx(-2.1), sz(36.2), 63, sz(0) - sz(36.2));
    g.font = '12px Georgia'; g.fillStyle = '#f0d78c'; g.textAlign = 'left';
    const doors: [number, string][] = [[5.1, 'Classics'], [11.9, 'Latin'], [22.1, 'PREFECTS'], [28.9, 'History']];
    for (const [z, n] of doors) { g.fillStyle = n === 'PREFECTS' ? '#e05a5a' : '#f0d78c'; g.fillRect(sx(2.1), sz(z) - 6, 5, 12); g.fillText(n, sx(2.1) + 9, sz(z) + 4); }
    g.fillStyle = '#f0d78c'; g.fillText('To Raven House ▸', sx(4), sz(34.2) + 30);
    g.fillText('Headmaster', sx(-1.8), sz(0) + 15);
    for (const p of pins) {
      g.fillStyle = p.colour; g.beginPath(); g.arc(sx(p.x), sz(p.z), p.me ? 7 : 5, 0, 7); g.fill();
      if (p.me) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); }
      g.fillStyle = '#fff'; g.textAlign = 'right'; g.fillText(p.label, sx(p.x) - 9, sz(p.z) + 4); g.textAlign = 'left';
    }
  }
  finderState(lock: boolean, tip: string): void { (this.finder.querySelector('.aim') as HTMLElement).classList.toggle('lock', lock); (this.finder.querySelector('.tip') as HTMLElement).textContent = tip; }
  flash(): void { const f = this.flashEl; f.style.transition = 'none'; f.style.opacity = '0.9'; void f.offsetWidth; f.style.transition = 'opacity .45s'; f.style.opacity = '0'; }

  /** A small gold hit star where a shove lands (never a big white burst) */
  star(x: number, y: number): void {
    const s = el('div', '', '✦');
    Object.assign(s.style, { position: 'fixed', left: x + 'px', top: y + 'px', transform: 'translate(-50%,-50%) scale(.6)', color: '#f0d78c', fontSize: '4.2vh', textShadow: '0 0 8px rgba(240,190,80,.9)', transition: 'transform .35s ease-out, opacity .35s', zIndex: '7', pointerEvents: 'none' });
    document.body.append(s); void s.offsetWidth;
    s.style.transform = 'translate(-50%,-60%) scale(1.1) rotate(20deg)'; s.style.opacity = '0';
    setTimeout(() => s.remove(), 400);
  }

  // ---------- comeback timer
  witTimer(on: boolean, frac = 1): void { this.wit.classList.toggle('on', on); (this.wit.querySelector('i') as HTMLElement).style.width = `${Math.max(0, frac) * 100}%`; }

  // ---------- fight ring
  fightRing(on: boolean, ring = 1, label = ''): void {
    this.fight.classList.toggle('on', on);
    const s = this.fight.querySelector('.shrink') as HTMLElement; const px = 8 + ring * 16;
    s.style.width = s.style.height = px + 'vh';
    s.style.borderColor = ring < 0.2 && ring > -0.12 ? '#f0d78c' : '#fff';
    (this.fight.querySelector('.lbl') as HTMLElement).textContent = label;
  }
  hearts(on: boolean, you = 0, youMax = 3, foe = 0, foeMax = 3, foeName = ''): void {
    this.hp.classList.toggle('on', on);
    if (!on) return;
    const row = (n: number, m: number) => Array.from({ length: m }, (_, i) => `<i class="${i < n ? '' : 'off'}"></i>`).join('');
    this.hp.innerHTML = `<span>You ${row(you, youMax)}</span><span>${foeName} ${row(foe, foeMax)}</span>`;
  }

  // ---------- writing lines
  linesShow(on: boolean, title = '', page = '', nib = 0, zone: [number, number] = [0.4, 0.6], hint = ''): void {
    this.lines.classList.toggle('on', on);
    if (!on) return;
    (this.lines.querySelector('h3') as HTMLElement).textContent = title;
    (this.lines.querySelector('.page') as HTMLElement).innerHTML = page;
    const z = this.lines.querySelector('.zone') as HTMLElement; z.style.left = zone[0] * 100 + '%'; z.style.width = (zone[1] - zone[0]) * 100 + '%';
    (this.lines.querySelector('.nib') as HTMLElement).style.left = nib * 100 + '%';
    (this.lines.querySelector('.hint') as HTMLElement).innerHTML = hint;
  }
}
