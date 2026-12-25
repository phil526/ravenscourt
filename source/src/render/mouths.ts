// Mouth shapes for the cute faces, drawn once into small canvases and shared by every character. Each is laid over the
// lower front of a head as a transparent decal (see chars.ts), so a face changes expression by swapping one texture.
import * as THREE from 'three';

export type Mouth = 'flat' | 'smile' | 'grin' | 'bigGrin' | 'open' | 'o' | 'frown' | 'sneer' | 'smirk' | 'worried' | 'teeth' | 'gasp' | 'talkA' | 'talkE' | 'talkO';

const W = 256, H = 128;
const LINE = '#3a1712', INSIDE = '#5c1a1f', TONGUE = '#d9707a', TEETH = '#fbf6ee';
const cache = new Map<Mouth, THREE.CanvasTexture>();

function base(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = LINE; g.lineWidth = 9;
  return [c, g];
}

/** An open mouth: a filled shape with a dark inside, a tongue at the bottom and an optional row of top teeth. */
function openShape(g: CanvasRenderingContext2D, w: number, top: number, bot: number, curve: number, teeth = true): void {
  const cx = W / 2, cy = H / 2;
  g.beginPath();
  g.moveTo(cx - w, cy + top * 0.2 - curve);
  g.bezierCurveTo(cx - w * 0.5, cy - top, cx + w * 0.5, cy - top, cx + w, cy + top * 0.2 - curve);
  g.bezierCurveTo(cx + w * 0.6, cy + bot, cx - w * 0.6, cy + bot, cx - w, cy + top * 0.2 - curve);
  g.closePath();
  g.save(); g.clip();
  g.fillStyle = INSIDE; g.fillRect(0, 0, W, H);
  g.fillStyle = TONGUE; g.beginPath(); g.ellipse(cx, cy + bot * 0.95, w * 0.62, bot * 0.55, 0, 0, Math.PI * 2); g.fill();
  if (teeth) { g.fillStyle = TEETH; g.fillRect(cx - w, cy - top - 4, w * 2, top * 0.75 + 4); }
  g.restore();
  g.lineWidth = 7; g.stroke();
}

const DRAW: Record<Mouth, (g: CanvasRenderingContext2D) => void> = {
  flat: g => { g.beginPath(); g.moveTo(96, 66); g.quadraticCurveTo(128, 70, 160, 66); g.stroke(); },
  smile: g => { g.beginPath(); g.moveTo(84, 56); g.quadraticCurveTo(128, 92, 172, 56); g.stroke(); },
  smirk: g => { g.beginPath(); g.moveTo(98, 68); g.quadraticCurveTo(140, 78, 172, 52); g.stroke(); },
  worried: g => { g.beginPath(); g.moveTo(92, 72); g.bezierCurveTo(108, 60, 124, 74, 138, 64); g.bezierCurveTo(150, 58, 158, 66, 166, 70); g.stroke(); },
  frown: g => { g.beginPath(); g.moveTo(92, 78); g.quadraticCurveTo(128, 50, 164, 78); g.stroke(); },
  sneer: g => {
    g.beginPath(); g.moveTo(88, 72); g.quadraticCurveTo(112, 64, 128, 66); g.quadraticCurveTo(152, 58, 172, 46); g.stroke();
    g.fillStyle = TEETH; g.beginPath(); g.moveTo(134, 64); g.lineTo(166, 50); g.lineTo(160, 60); g.lineTo(136, 69); g.closePath(); g.fill();
  },
  grin: g => openShape(g, 46, 8, 24, 8),
  bigGrin: g => openShape(g, 58, 10, 34, 12),
  teeth: g => {
    const cx = W / 2, cy = H / 2;
    g.fillStyle = TEETH; g.beginPath(); g.roundRect(cx - 50, cy - 12, 100, 24, 10); g.fill();
    g.lineWidth = 6; g.stroke();
    g.lineWidth = 3; g.beginPath(); g.moveTo(cx - 50, cy); g.lineTo(cx + 50, cy); g.stroke();
  },
  open: g => openShape(g, 34, 14, 30, 0),
  talkA: g => openShape(g, 30, 10, 26, 2),
  talkE: g => openShape(g, 38, 6, 12, 2),
  talkO: g => openShape(g, 20, 14, 22, 0, false),
  o: g => openShape(g, 16, 14, 18, 0, false),
  gasp: g => openShape(g, 24, 22, 30, 0, false),
};

export function mouthTexture(m: Mouth): THREE.CanvasTexture {
  let t = cache.get(m);
  if (!t) {
    const [c, g] = base();
    DRAW[m](g);
    t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    cache.set(m, t);
  }
  return t;
}

/** Cheeks, freckles and a soft nose shadow, drawn per character onto the same kind of face decal. */
export function cheekTexture(blush: string, freckles: boolean, seed: number): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d')!;
  for (const x of [58, 198]) {
    const r = g.createRadialGradient(x, 150, 4, x, 150, 46);
    r.addColorStop(0, blush); r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r; g.fillRect(x - 50, 100, 100, 100);
  }
  if (freckles) {
    let s = seed;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    g.fillStyle = 'rgba(150,80,40,0.55)';
    for (const side of [-1, 1]) for (let i = 0; i < 9; i++) {
      const x = 128 + side * (40 + rnd() * 44), y = 120 + rnd() * 34;
      g.beginPath(); g.arc(x, y, 2.5 + rnd() * 2, 0, Math.PI * 2); g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
