// Everything drawn over the 3D: the title menu, picking your pupil, dialogue with name plates, reply choices,
// location cards, the objective strip, the "pull free" bar, pause, the end card, letterbox bars and fades, and the
// touch controls. Themed to the school: navy and burgundy, gold leaf, parchment and serif type, the raven-and-key
// crest. Menus work with mouse, touch, keyboard and pad (up/down to move, A to choose, B to go back).

import { audio } from '../audio/audio';

const CSS = `
:root{--navy:#1f2d52;--navy2:#141c36;--burg:#7a1f2b;--gold:#d4af5a;--gold2:#f0d78c;--parch:#f4e8cc;--ink:#2a1a10}
#ui{position:fixed;inset:0;pointer-events:none;font-family:Georgia,"Palatino Linotype","Book Antiqua",serif;color:var(--ink);z-index:5;user-select:none;-webkit-user-select:none}
#ui *{box-sizing:border-box}
#ui .layer{position:absolute;inset:0;display:none}
#ui .layer.on{display:block}
.fade{position:fixed;inset:0;background:#000;opacity:0;transition:opacity .6s;pointer-events:none;z-index:8}
.lb{position:fixed;left:0;right:0;height:0;background:#000;transition:height .7s cubic-bezier(.4,0,.2,1);z-index:6;pointer-events:none}
.lb.top{top:0}.lb.bot{bottom:0}
.lb.on{height:9vh}
/* title */
.title{background:linear-gradient(180deg,rgba(10,14,30,.15) 0%,rgba(10,14,30,0) 35%,rgba(10,14,30,.55) 100%)}
.logo{position:absolute;left:50%;top:9vh;transform:translateX(-50%);text-align:center;color:var(--parch);text-shadow:0 3px 18px rgba(0,0,0,.7),0 1px 0 #000}
.logo svg{width:min(15vh,110px);height:auto;filter:drop-shadow(0 6px 14px rgba(0,0,0,.6))}
.logo h1{margin:.6vh 0 0;font-weight:700;font-size:min(10vw,11vh);letter-spacing:.14em;line-height:1;color:#f2d27a;text-shadow:0 1px 0 #fff3c4,0 -1px 0 #8a6420,0 3px 0 #6a4a18,0 6px 18px rgba(0,0,0,.75)}
.logo .sub{font-style:italic;font-size:min(3.8vw,3.4vh);letter-spacing:.08em;margin-top:.6vh;color:#f7ecd2}
.logo .rule{width:min(60vw,440px);height:2px;margin:1.6vh auto 0;background:linear-gradient(90deg,transparent,var(--gold),transparent)}
.menu{position:absolute;left:50%;bottom:9vh;transform:translateX(-50%);display:flex;flex-direction:column;gap:1.1vh;align-items:stretch;min-width:min(78vw,360px);pointer-events:auto}
.btn{display:block;padding:1.35vh 2.2em;font:700 min(4.4vw,2.7vh)/1.2 Georgia,serif;letter-spacing:.12em;text-transform:uppercase;text-align:center;color:var(--parch);background:linear-gradient(180deg,#2a3c6c,#1a2648);border:2px solid rgba(212,175,90,.55);border-radius:3px;box-shadow:inset 0 0 0 3px rgba(20,28,54,.9),inset 0 0 0 4px rgba(212,175,90,.25),0 4px 14px rgba(0,0,0,.45);cursor:pointer;position:relative;transition:transform .12s,background .12s;touch-action:manipulation}
.btn.sel,.btn:hover{background:linear-gradient(180deg,#8a2a36,#5e1520);border-color:var(--gold);color:#fff6dc;transform:scale(1.035)}
.btn.sel::before,.btn.sel::after{content:"❧";position:absolute;top:50%;transform:translateY(-50%);color:var(--gold);font-size:1.1em}
.btn.sel::before{left:.6em;transform:translateY(-50%) scaleX(-1)}.btn.sel::after{right:.6em}
.btn.small{font-size:min(3.6vw,2.1vh);padding:1vh 1.6em}
.hint{position:absolute;bottom:2.6vh;left:0;right:0;text-align:center;color:rgba(244,232,204,.8);font-size:min(3vw,1.9vh);letter-spacing:.06em;text-shadow:0 1px 4px #000}
.ver{position:absolute;left:1.6vw;bottom:1.4vh;color:rgba(244,232,204,.55);font-size:1.5vh}
/* parchment panel */
.panel{background:linear-gradient(180deg,#f8eed6,#ecdcb6);border:2px solid #b99550;box-shadow:inset 0 0 0 4px #f8eed6,inset 0 0 0 5px rgba(122,31,43,.35),0 10px 30px rgba(0,0,0,.5);border-radius:4px}
/* cast */
.cast .head{position:absolute;top:5vh;left:0;right:0;text-align:center;color:var(--parch);font-size:min(4.4vw,3.6vh);letter-spacing:.06em;text-shadow:0 2px 10px rgba(0,0,0,.8)}
.cast .head small{display:block;font-size:.55em;font-style:italic;opacity:.85;margin-top:.6vh}
.cast .info{position:absolute;left:50%;bottom:13vh;transform:translateX(-50%);width:min(80vw,440px);padding:1.4vh 1.4vw 1.6vh;text-align:center;pointer-events:auto}
.cast .info h3{margin:0;font-size:min(4.6vw,3.2vh);letter-spacing:.06em;color:var(--burg)}
.cast .info p{margin:.5vh 0 0;font-size:min(3vw,1.9vh);font-style:italic}
.cast .info .n{font-size:min(2.6vw,1.5vh);opacity:.7;margin-top:.5vh;letter-spacing:.1em}
.cast .back{position:absolute;left:50%;bottom:3.5vh;transform:translateX(-50%);pointer-events:auto}
/* select */
.select .head{position:absolute;top:6vh;left:0;right:0;text-align:center;color:var(--parch);font-size:min(5vw,4.2vh);letter-spacing:.06em;text-shadow:0 2px 10px rgba(0,0,0,.8)}
.select .head small{display:block;font-size:.5em;font-style:italic;opacity:.85;margin-top:.6vh}
.cards{position:absolute;left:50%;bottom:5vh;transform:translateX(-50%);display:flex;gap:1.6vw;pointer-events:auto}
.card{width:min(28vw,240px);padding:1.6vh 1.2vw 1.8vh;text-align:center;cursor:pointer;opacity:.82;transition:transform .15s,opacity .15s}
.card h3{margin:0;font-size:min(4.6vw,3.4vh);letter-spacing:.08em;color:var(--burg)}
.card p{margin:.6vh 0 0;font-size:min(2.6vw,1.75vh);line-height:1.35;font-style:italic;min-height:4.8em}
.card.sel{opacity:1;transform:translateY(-1.2vh) scale(1.05);box-shadow:inset 0 0 0 4px #f8eed6,inset 0 0 0 6px var(--gold),0 14px 34px rgba(0,0,0,.55)}
.arrow{position:absolute;top:44%;font-size:6vh;color:var(--gold2);text-shadow:0 2px 8px #000;pointer-events:auto;cursor:pointer;padding:2vh}
/* dialogue */
.dlg{position:absolute;left:50%;bottom:11vh;transform:translateX(-50%) translateY(8px);width:min(92vw,880px);padding:2.2vh 2.4vw 2.4vh;opacity:0;transition:opacity .18s,transform .18s;pointer-events:none}
.dlg.on{opacity:1;transform:translateX(-50%);pointer-events:auto}
.dlg .who{position:absolute;top:-2.2vh;left:2vw;padding:.4vh 1.2em;background:linear-gradient(180deg,#8a2a36,#5e1520);color:#fff1cf;border:2px solid var(--gold);font-weight:700;font-size:min(3.6vw,2.2vh);letter-spacing:.12em;text-transform:uppercase;border-radius:2px;box-shadow:0 3px 8px rgba(0,0,0,.4)}
.dlg .txt{font-size:min(4.4vw,2.9vh);line-height:1.42;min-height:2.9em}
.dlg .more{position:absolute;right:1.4vw;bottom:.8vh;color:var(--burg);font-size:2vh;animation:bob 1s infinite}
@keyframes bob{50%{transform:translateY(-4px)}}
.choices{position:absolute;left:50%;bottom:30vh;transform:translateX(-50%);display:flex;flex-direction:column;gap:1vh;min-width:min(86vw,520px);pointer-events:auto}
.choices .btn{text-transform:none;letter-spacing:.02em;font-size:min(4vw,2.5vh)}
.choices .lbl{color:var(--parch);text-align:center;font-style:italic;text-shadow:0 2px 6px #000;font-size:min(3.4vw,2.2vh);margin-bottom:.4vh}
/* location card */
.place{position:absolute;left:4vw;top:13vh;color:var(--parch);text-shadow:0 2px 12px rgba(0,0,0,.85);opacity:0;transition:opacity 1s}
.place.on{opacity:1}
.place b{display:block;font-size:min(6vw,5.2vh);letter-spacing:.12em;font-weight:700;color:var(--gold2)}
.place i{display:block;font-size:min(3.4vw,2.4vh);margin-top:.4vh}
.place .rule{width:min(40vw,300px);height:2px;margin-top:1vh;background:linear-gradient(90deg,var(--gold),transparent)}
/* objective */
.obj{position:absolute;left:2vw;top:2.4vh;padding:.9vh 1.4em .9vh 1em;font-size:min(3.4vw,2.2vh);opacity:0;transform:translateX(-10px);transition:opacity .4s,transform .4s;max-width:70vw}
.obj.on{opacity:1;transform:none}
.obj::before{content:"✦ ";color:var(--burg)}
/* prompt + mash */
.prompt{position:absolute;left:50%;bottom:24vh;transform:translateX(-50%);display:none;align-items:center;gap:.8em;padding:.8vh 1.4em;font-size:min(3.8vw,2.4vh);pointer-events:auto;cursor:pointer}
.prompt.on{display:flex}
.key{display:inline-grid;place-items:center;min-width:2.1em;height:2.1em;padding:0 .4em;border-radius:50%;background:radial-gradient(circle at 35% 30%,#7fd36b,#2f7a2a);color:#fff;font:700 1em/1 Arial,sans-serif;box-shadow:0 2px 0 #1a4a18,0 3px 8px rgba(0,0,0,.4)}
.key.kb{border-radius:5px;background:linear-gradient(180deg,#fff,#ddd);color:#222;box-shadow:0 2px 0 #999}
.mash{position:absolute;left:50%;top:18vh;transform:translateX(-50%);width:min(80vw,460px);padding:1.4vh 1.6vw;text-align:center;display:none;pointer-events:auto}
.mash.on{display:block}
.mash .bar{height:2.2vh;margin-top:1vh;background:#3a2a1a;border:2px solid #b99550;border-radius:2px;overflow:hidden}
.mash .fill{height:100%;width:0;background:linear-gradient(90deg,#c9a24a,#f0d78c)}
.mash .t{font-weight:700;font-size:min(4vw,2.6vh);letter-spacing:.06em;color:var(--burg)}
/* pause / end */
.dim{background:rgba(8,10,22,.62)}
.pausebox{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);padding:3vh 3vw 3.4vh;min-width:min(86vw,420px);text-align:center;pointer-events:auto}
.pausebox h2{margin:0 0 2vh;font-size:min(6vw,4.4vh);letter-spacing:.16em;color:var(--burg)}
.pausebox .menu{position:static;transform:none;min-width:0}
.pausebox .row{display:flex;justify-content:space-between;align-items:center;margin:.6vh 0;font-size:min(3.6vw,2.3vh)}
.end{background:radial-gradient(circle at 50% 45%,rgba(20,28,54,.55),rgba(6,8,16,.92))}
.end .big{position:absolute;left:0;right:0;top:22vh;text-align:center;color:var(--parch);text-shadow:0 3px 16px #000}
.end .big small{display:block;font-size:min(3.6vw,2.6vh);letter-spacing:.3em;color:var(--gold);text-transform:uppercase}
.end .big b{display:block;font-size:min(9vw,8vh);letter-spacing:.06em;margin:1vh 0;font-weight:700}
.end .big i{display:block;font-size:min(3.6vw,2.6vh);opacity:.9}
.end .menu{bottom:12vh}
/* touch */
.touch{display:none}
.touch.on{display:block}
.stick{position:absolute;left:4vw;bottom:6vh;width:min(32vw,170px);height:min(32vw,170px);border-radius:50%;background:radial-gradient(circle,rgba(31,45,82,.25),rgba(31,45,82,.45));border:2px solid rgba(212,175,90,.6);pointer-events:auto;touch-action:none}
.knob{position:absolute;left:50%;top:50%;width:42%;height:42%;margin:-21% 0 0 -21%;border-radius:50%;background:radial-gradient(circle at 35% 30%,#f8eed6,#cdb07a);border:2px solid #9a7a3a;box-shadow:0 3px 8px rgba(0,0,0,.4)}
.abtn{position:absolute;right:5vw;bottom:8vh;width:min(20vw,96px);height:min(20vw,96px);border-radius:50%;display:grid;place-items:center;font:700 min(6vw,30px)/1 Georgia,serif;color:var(--burg);background:radial-gradient(circle at 35% 30%,#fff6dc,#d8bd80);border:3px solid var(--gold);box-shadow:0 4px 12px rgba(0,0,0,.45);pointer-events:auto;touch-action:none}
.pbtn{position:absolute;left:2vw;top:2vh;width:44px;height:44px;border-radius:6px;display:grid;place-items:center;color:var(--gold2);background:rgba(20,28,54,.7);border:2px solid rgba(212,175,90,.8);pointer-events:auto;font:700 18px/1 Georgia,serif}
.skip{position:absolute;right:2vw;bottom:2vh;color:rgba(244,232,204,.6);font-size:min(2.8vw,1.7vh);letter-spacing:.06em;text-shadow:0 1px 3px #000;z-index:7}
`;

export const CREST_SVG = `<svg viewBox="0 0 120 140" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6dc8e"/><stop offset="1" stop-color="#a9792b"/></linearGradient></defs>
<path d="M10 10h100v58c0 38-26 58-50 66C36 126 10 106 10 68z" fill="#1f2d52" stroke="url(#cg)" stroke-width="6"/>
<path d="M10 10h100v22H10z" fill="#7a1f2b"/><path d="M10 32h100" stroke="url(#cg)" stroke-width="3"/>
<circle cx="60" cy="62" r="11" fill="none" stroke="url(#cg)" stroke-width="5"/><path d="M60 73v36M60 98h10M60 106h7" stroke="url(#cg)" stroke-width="5" fill="none" stroke-linecap="round"/>
<path d="M30 19c6-5 12-5 16 0-4 0-6 2-7 4-2-3-5-4-9-4zM74 19c6-5 12-5 16 0-4 0-6 2-7 4-2-3-5-4-9-4z" fill="#f0d78c"/></svg>`;

export type MenuItem = { label: string; act: () => void; id?: string };

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e;
}

/** A vertical list of buttons that pad, keys, mouse and touch can all drive. */
export class Menu {
  readonly root: HTMLDivElement;
  private btns: HTMLDivElement[] = [];
  sel = 0;
  constructor(cls = 'menu', private items: MenuItem[] = []) { this.root = el('div', cls); this.set(items); }
  set(items: MenuItem[], keep = false): void {
    this.items = items; this.root.innerHTML = ''; this.btns = [];
    if (!keep) this.sel = 0;
    items.forEach((it, i) => {
      const b = el('div', 'btn', it.label); if (it.id) b.id = it.id;
      b.addEventListener('pointerenter', e => { if ((e as PointerEvent).pointerType === 'mouse' && this.sel !== i) { this.sel = i; this.paint(); audio.play('tick'); } });
      b.addEventListener('click', () => { this.sel = i; this.paint(); this.choose(); });
      this.root.append(b); this.btns.push(b);
    });
    this.sel = Math.min(this.sel, items.length - 1);
    this.paint();
  }
  label(i: number, html: string): void { if (this.btns[i]) this.btns[i].innerHTML = html; }
  paint(): void { this.btns.forEach((b, i) => b.classList.toggle('sel', i === this.sel)); }
  nav(d: 'up' | 'down' | 'left' | 'right' | 'accept' | 'back'): boolean {
    if (d === 'up' || d === 'left') { this.sel = (this.sel + this.items.length - 1) % this.items.length; this.paint(); audio.play('tick'); return true; }
    if (d === 'down' || d === 'right') { this.sel = (this.sel + 1) % this.items.length; this.paint(); audio.play('tick'); return true; }
    if (d === 'accept') { this.choose(); return true; }
    return false;
  }
  choose(): void { audio.play('chime'); this.items[this.sel]?.act(); }
}

export class UI {
  readonly root = el('div'); readonly fadeEl = el('div', 'fade');
  readonly lbTop = el('div', 'lb top'); readonly lbBot = el('div', 'lb bot');
  readonly title = el('div', 'layer title'); readonly select = el('div', 'layer select');
  readonly cast = el('div', 'layer cast'); readonly hud = el('div', 'layer on'); readonly pause = el('div', 'layer dim'); readonly end = el('div', 'layer end');
  readonly titleMenu = new Menu('menu');
  readonly pauseMenu = new Menu('menu');
  readonly endMenu = new Menu('menu');
  private dlg = el('div', 'dlg panel'); private who = el('div', 'who'); private txt = el('div', 'txt'); private more = el('div', 'more', '▼');
  private choiceBox = el('div', 'choices'); choiceMenu: Menu | null = null;
  private placeEl = el('div', 'place'); private objEl = el('div', 'obj panel');
  private promptEl = el('div', 'prompt panel'); private mashEl = el('div', 'mash panel');
  private cardsEl = el('div', 'cards'); private cards: HTMLDivElement[] = [];
  readonly touch = el('div', 'touch'); readonly stick = el('div', 'stick'); readonly knob = el('div', 'knob'); readonly abtn = el('div', 'abtn', 'A'); readonly pbtn = el('div', 'pbtn', 'II');
  readonly skip = el('div', 'skip');
  onDialogTap: () => void = () => {};
  padMode = false;

  constructor() {
    const st = el('style'); st.textContent = CSS; document.head.append(st);
    this.root.id = 'ui';
    document.body.append(this.fadeEl, this.lbTop, this.lbBot, this.root);
    // title
    const logo = el('div', 'logo', `${CREST_SVG}<h1>RAVENSCOURT</h1><div class="sub">First Day</div><div class="rule"></div>`);
    this.title.append(logo, this.titleMenu.root, el('div', 'ver', 'Vertical slice 0.7.1'));
    // select
    this.select.append(el('div', 'head', 'Who is starting at Ravenscourt today?<small>Choose your new pupil</small>'), this.cardsEl);
    const la = el('div', 'arrow', '‹'); la.style.left = '2vw'; const ra = el('div', 'arrow', '›'); ra.style.right = '2vw';
    la.addEventListener('click', () => this.onCard(-1)); ra.addEventListener('click', () => this.onCard(1));
    this.select.append(la, ra);
    // cast
    const cl = el('div', 'arrow', '‹'); cl.style.left = '2vw'; const cr = el('div', 'arrow', '›'); cr.style.right = '2vw';
    cl.addEventListener('click', () => this.onCastMove(-1)); cr.addEventListener('click', () => this.onCastMove(1));
    this.castBack.addEventListener('click', () => this.onCastBack());
    this.cast.append(el('div', 'head', 'The Cast<small>Drag to turn them round</small>'), this.castInfo, cl, cr, this.castBack);
    // dialogue
    this.dlg.append(this.who, this.txt, this.more);
    this.dlg.addEventListener('click', () => this.onDialogTap());
    this.hud.append(this.placeEl, this.objEl, this.dlg, this.choiceBox, this.promptEl, this.mashEl, this.touch, this.skip);
    this.touch.append(this.stick, this.abtn, this.pbtn); this.stick.append(this.knob);
    // pause
    const pb = el('div', 'pausebox panel'); pb.append(el('h2', '', 'PAUSED'), this.pauseMenu.root); this.pause.append(pb);
    // end
    this.end.append(el('div', 'big', '<small>Chapter One</small><b>First Day</b><i>To be continued…</i>'), this.endMenu.root);
    this.root.append(this.title, this.select, this.cast, this.hud, this.pause, this.end);
  }

  show(layer: 'title' | 'select' | 'cast' | 'pause' | 'end', on: boolean): void { this[layer].classList.toggle('on', on); }
  fade(to: number, secs = 0.6): Promise<void> { this.fadeEl.style.transition = `opacity ${secs}s`; this.fadeEl.style.opacity = String(to); return new Promise(r => setTimeout(r, secs * 1000)); }
  letterbox(on: boolean): void { this.lbTop.classList.toggle('on', on); this.lbBot.classList.toggle('on', on); }

  // ---------- cast viewer
  private castInfo = el('div', 'info panel'); private castBack = el('div', 'btn small back', 'Back');
  onCastMove: (d: number) => void = () => {}; onCastBack: () => void = () => {};
  setCast(name: string, role: string, i: number, n: number, loading: boolean): void {
    this.castInfo.innerHTML = `<h3>${name}</h3><p>${loading ? 'Loading…' : role}</p><div class="n">${i + 1} / ${n}</div>`;
  }

  // ---------- select cards
  private onCard: (d: number) => void = () => {};
  setCards(list: { name: string; blurb: string }[], onPick: (i: number) => void, onMove: (d: number) => void): void {
    this.cardsEl.innerHTML = ''; this.cards = [];
    this.onCard = onMove;
    list.forEach((k, i) => { const c = el('div', 'card panel', `<h3>${k.name}</h3><p>${k.blurb}</p>`); c.addEventListener('click', () => onPick(i)); this.cardsEl.append(c); this.cards.push(c); });
  }
  selCard(i: number): void { this.cards.forEach((c, k) => c.classList.toggle('sel', k === i)); }

  // ---------- dialogue
  dialog(name: string | null, html: string, more: boolean): void {
    this.dlg.classList.add('on');
    this.who.style.display = name ? '' : 'none'; this.who.textContent = name ?? '';
    this.txt.innerHTML = html; this.more.style.display = more ? '' : 'none';
  }
  hideDialog(): void { this.dlg.classList.remove('on'); }

  choices(label: string, items: MenuItem[]): Menu {
    this.choiceBox.innerHTML = '';
    if (label) this.choiceBox.append(el('div', 'lbl', label));
    const m = new Menu('', items); m.root.style.display = 'contents';
    this.choiceBox.append(m.root); this.choiceMenu = m;
    return m;
  }
  hideChoices(): void { this.choiceBox.innerHTML = ''; this.choiceMenu = null; }

  place(title: string, sub: string, secs = 3.4): void {
    this.placeEl.innerHTML = `<b>${title}</b><i>${sub}</i><div class="rule"></div>`;
    this.placeEl.classList.add('on'); setTimeout(() => this.placeEl.classList.remove('on'), secs * 1000);
  }
  objective(text: string | null): void { if (text) { this.objEl.textContent = text; this.objEl.classList.add('on'); } else this.objEl.classList.remove('on'); }
  prompt(text: string | null): void {
    if (!text) { this.promptEl.classList.remove('on'); return; }
    const k = this.padMode ? '<span class="key">A</span>' : this.touch.classList.contains('on') ? '<span class="key">A</span>' : '<span class="key kb">E</span>';
    this.promptEl.innerHTML = `${k}<span>${text}</span>`; this.promptEl.classList.add('on');
  }
  mash(on: boolean, text = '', frac = 0): void {
    this.mashEl.classList.toggle('on', on);
    if (on) { const k = this.padMode || this.touch.classList.contains('on') ? '<span class="key">A</span>' : '<span class="key kb">E</span>'; this.mashEl.innerHTML = `<div class="t">${text} ${k}</div><div class="bar"><div class="fill" style="width:${Math.round(frac * 100)}%"></div></div>`; }
  }
  skipHint(text: string): void { this.skip.textContent = text; }
}
