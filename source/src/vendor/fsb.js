/* Full screen button, Trocadero Arcade (13 Dec 2026). Top-right corner of the main menu; click or tap
   to fill the screen, again to leave. Hidden where the browser has no full screen for pages (iPhone,
   the Claude link's frame, an installed home-screen app). The game says when its main menu is up:
   call FSB.menu() every frame the menu is drawn (hides itself 0.4 s after the calls stop), or give
   FSB.when(() => true while the menu shows). FSB.style({bg, fg, border, radius, shadow, size, top, right})
   themes it. Gamepads cannot start full screen in any browser (it needs a click, tap or key);
   on an Xbox the browser pointer clicks it, and holding View does Edge's own full screen. */
(() => {
  if (window.FSB) return;
  const d = document, root = d.documentElement;
  const standalone = navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches);
  const can = !!(d.fullscreenEnabled || d.webkitFullscreenEnabled) && !standalone && !!(root.requestFullscreen || root.webkitRequestFullscreen);
  const xbox = /\bXbox\b/i.test(navigator.userAgent);
  const isFs = () => !!(d.fullscreenElement || d.webkitFullscreenElement);
  const cfg = { bg: 'rgba(14,12,20,.72)', fg: '#ffd23f', border: '2px solid rgba(255,210,63,.85)', radius: '10px', shadow: '0 2px 10px rgba(0,0,0,.45)', size: 46, top: xbox ? '4vh' : '12px', right: xbox ? '4vw' : '12px' };
  const ICON_IN = '<svg viewBox="0 0 24 24" width="60%" height="60%" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
  const ICON_OUT = '<svg viewBox="0 0 24 24" width="60%" height="60%" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>';
  let b = null, last = -1e9, pred = null, shownFs = null;
  function paint() {
    if (!b) return;
    const s = b.style, z = cfg.size + 'px';
    s.cssText = `position:fixed;z-index:2147483000;top:calc(env(safe-area-inset-top,0px) + ${cfg.top});right:calc(env(safe-area-inset-right,0px) + ${cfg.right});width:${z};height:${z};padding:0;margin:0;display:${s.display || 'none'};align-items:center;justify-content:center;background:${cfg.bg};color:${cfg.fg};border:${cfg.border};border-radius:${cfg.radius};box-shadow:${cfg.shadow};cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;transition:transform .12s, filter .12s;outline:none`;
  }
  function toggle() {
    try {
      if (isFs()) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
      else if (root.requestFullscreen) { const p = root.requestFullscreen({ navigationUI: 'hide' }); if (p && p.catch) p.catch(() => {}); }
      else root.webkitRequestFullscreen();
    } catch (e) { /* refused: leave the page as it is */ }
  }
  function make() {
    b = d.createElement('button');
    b.type = 'button'; b.id = 'fsb'; b.tabIndex = -1; b.className = 'fsb';
    paint();
    const stop = e => e.stopPropagation();
    ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'dblclick', 'contextmenu', 'wheel'].forEach(t => b.addEventListener(t, stop, { passive: true }));
    b.addEventListener('touchend', e => { e.preventDefault(); e.stopPropagation(); toggle(); });
    b.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); b.blur(); toggle(); });
    b.addEventListener('mouseenter', () => { b.style.transform = 'scale(1.08)'; b.style.filter = 'brightness(1.2)'; });
    b.addEventListener('mouseleave', () => { b.style.transform = ''; b.style.filter = ''; });
    (d.body || root).appendChild(b);
  }
  function update() {
    let on = false;
    if (can) { if (pred) { try { on = !!pred(); } catch (e) { on = false; } } else on = performance.now() - last < 400; }
    if (on && !b && (d.body || d.readyState !== 'loading')) make();
    if (!b) return;
    const disp = on ? 'flex' : 'none';
    if (b.style.display !== disp) b.style.display = disp;
    const fs = isFs();
    if (fs !== shownFs) { shownFs = fs; b.innerHTML = fs ? ICON_OUT : ICON_IN; const t = fs ? 'Leave full screen' : 'Full screen'; b.title = t; b.setAttribute('aria-label', t); }
  }
  setInterval(update, 150);
  d.addEventListener('fullscreenchange', update);
  d.addEventListener('webkitfullscreenchange', update);
  window.FSB = {
    supported: can,
    menu() { const was = performance.now() - last < 400; last = performance.now(); if (!was) update(); },
    when(fn) { pred = fn; update(); },
    style(o) { Object.assign(cfg, o || {}); paint(); update(); },
    toggle,
  };
})();
