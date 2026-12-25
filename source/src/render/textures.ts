// Painted textures (made in Nano Banana, 25 Dec: stone, oak panelling, flagstones, stained glass, portraits, sky)
// plus a few drawn in code (grass, gravel, slate, ivy, rugs, book spines, signs).
import * as THREE from 'three';
import stoneUrl from '../../assets/tex/stone.jpg';
import woodUrl from '../../assets/tex/wood.jpg';
import floorUrl from '../../assets/tex/floor.jpg';
import windowUrl from '../../assets/tex/window.jpg';
import skyUrl from '../../assets/tex/sky.jpg';
import p0 from '../../assets/tex/portrait0.jpg';
import p1 from '../../assets/tex/portrait1.jpg';
import p2 from '../../assets/tex/portrait2.jpg';
import p3 from '../../assets/tex/portrait3.jpg';
import stone2Url from '../../assets/tex/stone2.jpg';
import stone2NUrl from '../../assets/tex/stone2_n.jpg';
import slateUrl from '../../assets/tex/slate.jpg';
import slateNUrl from '../../assets/tex/slate_n.jpg';
import gravelUrl from '../../assets/tex/gravel.jpg';
import lancetUrl from '../../assets/tex/lancet.jpg';
import foliageUrl from '../../assets/tex/foliage.webp';
import ivyUrl from '../../assets/tex/ivy.webp';
import lawnUrl from '../../assets/tex/lawn.jpg';

const loader = new THREE.TextureLoader();
let maxAniso = 4;
export function setAniso(n: number): void { maxAniso = n; }

function load(url: string, repeat = true): THREE.Texture {
  const t = loader.load(url);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

const cache = new Map<string, THREE.Texture>();
function once(key: string, make: () => THREE.Texture): THREE.Texture {
  let t = cache.get(key);
  if (!t) { t = make(); cache.set(key, t); }
  return t;
}

export const TEX = {
  stone: () => once('stone', () => load(stoneUrl)),
  wood: () => once('wood', () => load(woodUrl)),
  floor: () => once('floor', () => load(floorUrl)),
  window: () => once('window', () => load(windowUrl, false)),
  sky: () => once('sky', () => { const t = load(skyUrl, false); t.wrapS = THREE.RepeatWrapping; return t; }),
  stone2: () => once('stone2', () => load(stone2Url)),
  lawn: () => once('lawn', () => load(lawnUrl)),
  stone2N: () => once('stone2N', () => { const t = load(stone2NUrl); t.colorSpace = THREE.NoColorSpace; return t; }),
  slate: () => once('slate', () => load(slateUrl)),
  slateN: () => once('slateN', () => { const t = load(slateNUrl); t.colorSpace = THREE.NoColorSpace; return t; }),
  gravel: () => once('gravel', () => load(gravelUrl)),
  foliage: () => once('foliage', () => load(foliageUrl, false)),
  ivy: () => once('ivy2', () => load(ivyUrl, false)),
  lancet: () => once('lancet', () => load(lancetUrl, false)),
  portrait: (i: number) => once('p' + i, () => load([p0, p1, p2, p3][i % 4], false)),
};

/** A texture that repeats every `size` metres on a surface w x h metres. */
export function tiled(t: THREE.Texture, w: number, h: number, size: number): THREE.Texture {
  const c = t.clone();
  c.needsUpdate = true;
  c.repeat.set(w / size, h / size);
  return c;
}

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat = true): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function rng(seed: number): () => number { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

export const DRAWN = {
  grass: () => once('grass', () => canvasTex(512, 512, g => {
    g.fillStyle = '#6d8f3c'; g.fillRect(0, 0, 512, 512);
    const r = rng(5);
    for (let i = 0; i < 9000; i++) {
      const x = r() * 512, y = r() * 512, l = 2 + r() * 5;
      const k = r();
      g.strokeStyle = k < 0.33 ? '#86ad4b' : k < 0.66 ? '#5f8836' : '#97b95a';
      g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 2, y - l); g.stroke();
    }
    // mowing stripes
    g.fillStyle = 'rgba(255,255,230,0.025)'; for (let x = 0; x < 512; x += 128) g.fillRect(x, 0, 64, 512);
  })),
  gravel: () => once('gravel', () => canvasTex(512, 512, g => {
    g.fillStyle = '#a8916c'; g.fillRect(0, 0, 512, 512);
    const r = rng(9);
    for (let i = 0; i < 7000; i++) {
      const x = r() * 512, y = r() * 512, s = 1 + r() * 3;
      const v = 120 + r() * 100;
      g.fillStyle = `rgb(${v + 22},${v + 4},${v - 30})`;
      g.beginPath(); g.ellipse(x, y, s, s * 0.8, r() * 3, 0, Math.PI * 2); g.fill();
    }
  })),
  slate: () => once('slate', () => canvasTex(256, 256, g => {
    g.fillStyle = '#4c5566'; g.fillRect(0, 0, 256, 256);
    const r = rng(3);
    for (let row = 0; row < 16; row++) for (let col = 0; col < 9; col++) {
      const x = col * 32 - (row % 2) * 16, y = row * 16;
      const v = 60 + r() * 30;
      g.fillStyle = `rgb(${v},${v + 8},${v + 22})`; g.fillRect(x + 1, y + 1, 30, 14);
      g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(x, y + 14, 32, 2);
    }
  })),
  ivy: () => once('ivy', () => canvasTex(256, 256, g => {
    g.clearRect(0, 0, 256, 256);
    const r = rng(21);
    for (let i = 0; i < 520; i++) {
      const x = r() * 256, y = Math.pow(r(), 0.6) * 256, s = 5 + r() * 6;
      const v = r();
      g.fillStyle = v < 0.4 ? '#3f6b2a' : v < 0.75 ? '#557f33' : v < 0.9 ? '#7a8f3a' : '#a0522d';
      g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s, y); g.lineTo(x, y + s * 0.6); g.lineTo(x - s, y); g.closePath(); g.fill();
    }
  }, false)),
  leaves: (hue: string) => once('leaves' + hue, () => canvasTex(128, 128, g => {
    g.fillStyle = hue; g.fillRect(0, 0, 128, 128);
    const r = rng(hue.length * 13);
    for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,220,120' : '60,30,10'},${0.12 + r() * 0.12})`; g.beginPath(); g.arc(r() * 128, r() * 128, 2 + r() * 4, 0, Math.PI * 2); g.fill(); }
  })),
  rug: () => once('rug', () => canvasTex(512, 512, g => {
    g.fillStyle = '#6a1b24'; g.fillRect(0, 0, 512, 512);
    g.strokeStyle = '#c9a24a'; g.lineWidth = 10; g.strokeRect(20, 20, 472, 472);
    g.strokeStyle = '#1f2d52'; g.lineWidth = 22; g.strokeRect(48, 48, 416, 416);
    g.fillStyle = '#8a2a32';
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { g.save(); g.translate(110 + i * 58, 110 + j * 58); g.rotate(Math.PI / 4); g.fillRect(-14, -14, 28, 28); g.restore(); }
    g.fillStyle = '#c9a24a'; g.beginPath(); g.arc(256, 256, 50, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#6a1b24'; g.beginPath(); g.arc(256, 256, 34, 0, Math.PI * 2); g.fill();
  }, false)),
  books: () => once('books', () => canvasTex(512, 128, g => {
    const r = rng(77); let x = 0;
    const cols = ['#6a1b24', '#1f2d52', '#2f4a2a', '#5a3a1a', '#3a2a4a', '#8a6a2a', '#202020', '#7a4a2a'];
    g.fillStyle = '#2a1a10'; g.fillRect(0, 0, 512, 128);
    while (x < 512) {
      const w = 8 + r() * 14, h = 90 + r() * 36;
      g.fillStyle = cols[Math.floor(r() * cols.length)]; g.fillRect(x, 128 - h, w - 1, h);
      g.fillStyle = 'rgba(220,180,90,0.7)'; g.fillRect(x + 1, 128 - h + 10, w - 3, 3); g.fillRect(x + 1, 128 - 18, w - 3, 3);
      x += w;
    }
  })),
  sign: (lines: string[], bg = '#d8c8a0', fg = '#2a1a10', w = 1024, h = 256) => once('sign' + lines.join('|') + bg, () => canvasTex(w, h, g => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    const size = Math.min(h / (lines.length + 0.6), w / (Math.max(...lines.map(l => l.length)) * 0.62));
    g.font = `700 ${size}px Georgia, "Times New Roman", serif`;
    lines.forEach((l, i) => g.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 1.1));
  }, false)),
  clock: () => once('clock', () => canvasTex(512, 512, g => {
    g.fillStyle = '#efe6cf'; g.beginPath(); g.arc(256, 256, 250, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#2a2018'; g.lineWidth = 14; g.stroke();
    g.fillStyle = '#1e160f'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 54px Georgia, serif';
    const nums = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    nums.forEach((n, i) => { const a = i / 12 * Math.PI * 2; g.save(); g.translate(256 + Math.sin(a) * 190, 256 - Math.cos(a) * 190); g.rotate(a); g.fillText(n, 0, 0); g.restore(); });
    for (let i = 0; i < 60; i++) { const a = i / 60 * Math.PI * 2; g.fillRect(256 + Math.sin(a) * 232 - 2, 256 - Math.cos(a) * 232 - 2, 4, 4); }
  }, false)),
  noticeboard: () => once('notice', () => canvasTex(512, 384, g => {
    g.fillStyle = '#9a6b3a'; g.fillRect(0, 0, 512, 384);
    g.fillStyle = '#b5824a'; g.fillRect(14, 14, 484, 356);
    const r = rng(4);
    const papers = ['#fbf7ec', '#f5e9a8', '#d9ecf5', '#f7d6d6', '#fbf7ec'];
    const titles = ['HOUSE RULES', 'CHAPEL ROTA', 'RUGBY XV', 'LOST: ONE TROMBONE', 'DEBATING SOC.', 'NO RUNNING'];
    for (let i = 0; i < 7; i++) {
      const x = 30 + r() * 360, y = 30 + r() * 230, w = 90 + r() * 60, h = 100 + r() * 50;
      g.save(); g.translate(x + w / 2, y + h / 2); g.rotate((r() - 0.5) * 0.2);
      g.fillStyle = papers[i % papers.length]; g.fillRect(-w / 2, -h / 2, w, h);
      g.fillStyle = '#222'; g.font = '700 13px Georgia'; g.textAlign = 'center'; g.fillText(titles[i % titles.length], 0, -h / 2 + 20);
      g.fillStyle = 'rgba(0,0,0,0.35)'; for (let k = 0; k < 6; k++) g.fillRect(-w / 2 + 10, -h / 2 + 34 + k * 11, w - 20 - r() * 20, 3);
      g.fillStyle = '#c0392b'; g.beginPath(); g.arc(0, -h / 2 + 6, 5, 0, Math.PI * 2); g.fill();
      g.restore();
    }
  }, false)),
};

/** A pointed (Gothic) arch outline, width w, straight sides up to h0, apex at h. */
export function archShape(w: number, h0: number, h: number): THREE.Shape {
  const s = new THREE.Shape();
  const r = w / 2;
  s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, h0);
  s.quadraticCurveTo(r, h0 + (h - h0) * 0.55, 0, h);
  s.quadraticCurveTo(-r, h0 + (h - h0) * 0.55, -r, h0);
  s.lineTo(-r, 0);
  return s;
}

/** Shape geometry with UVs stretched over its bounding box, so a whole picture fits the shape. */
export function shapeGeo(shape: THREE.Shape): THREE.ShapeGeometry {
  const g = new THREE.ShapeGeometry(shape, 12);
  g.computeBoundingBox();
  const b = g.boundingBox!;
  const uv = g.attributes.uv as THREE.BufferAttribute, p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (p.getX(i) - b.min.x) / (b.max.x - b.min.x), (p.getY(i) - b.min.y) / (b.max.y - b.min.y));
  return g;
}

/**
 * Weathering for big stone surfaces, so a painted tile never reads as wallpaper: soot and damp darken the bottom few
 * metres, slow world-space blotches vary the tone over tens of metres, and faint vertical rain streaks run down walls.
 */
export function weather(m: THREE.MeshStandardMaterial, amount = 1): THREE.MeshStandardMaterial {
  m.onBeforeCompile = sh => {
    sh.uniforms.uWeather = { value: amount };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWPos; uniform float uWeather;
float wHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wHash(i), wHash(i + vec2(1, 0)), f.x), mix(wHash(i + vec2(0, 1)), wHash(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
{
  float h = vWPos.y;
  float ground = 1.0 - 0.38 * smoothstep(3.0, 0.0, h);
  vec2 q = vec2(vWPos.x + vWPos.z, h);
  float blot = 0.82 + 0.3 * wNoise(q * 0.07) + 0.12 * wNoise(q * 0.31);
  float streak = 1.0 - 0.22 * smoothstep(0.55, 1.0, wNoise(vec2(q.x * 1.7, h * 0.045))) * smoothstep(0.0, 6.0, h);
  float g = mix(1.0, ground * blot * streak, uWeather);
  diffuseColor.rgb *= g;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.86, 0.95, 0.8), 0.25 * smoothstep(0.62, 0.9, wNoise(q * 0.18)) * uWeather);
}`);
  };
  m.customProgramCacheKey = () => 'weather' + amount;
  return m;
}

/** Breaks up a tiled ground texture with big soft patches in world XZ (greener, browner, lighter, darker). */
export function vary(m: THREE.MeshStandardMaterial, tintA = '#b9c48a', tintB = '#8f9a5c'): THREE.MeshStandardMaterial {
  const a = new THREE.Color(tintA), b = new THREE.Color(tintB);
  m.onBeforeCompile = sh => {
    sh.uniforms.uTA = { value: a }; sh.uniforms.uTB = { value: b };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWPos; uniform vec3 uTA; uniform vec3 uTB;
float vHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(vHash(i), vHash(i + vec2(1, 0)), f.x), mix(vHash(i + vec2(0, 1)), vHash(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
{
  vec2 q = vWPos.xz;
  float n1 = vNoise(q * 0.045) * 0.65 + vNoise(q * 0.13) * 0.35;
  float n2 = vNoise(q * 0.021 + 17.0);
  diffuseColor.rgb *= mix(uTA, uTB, smoothstep(0.25, 0.75, n1)) * 1.12;
  diffuseColor.rgb *= 0.88 + 0.24 * n2;
}`);
  };
  m.customProgramCacheKey = () => 'vary' + tintA + tintB;
  return m;
}
