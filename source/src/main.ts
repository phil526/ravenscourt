// Ravenscourt: First Day. Boot: pick a quality level for the device, make the renderer, start the game.
// ?lineup / ?view are developer views (character line-ups, places without the story).
import * as THREE from 'three';
import { lineup } from './lineup';
import { setAniso } from './render/textures';
import { IS_XBOX } from './game/input';

const Q = new URLSearchParams(location.search);
const touchy = matchMedia('(pointer: coarse)').matches;
const quality: 'high' | 'low' = Q.get('q') === 'high' ? 'high' : Q.get('q') === 'low' || IS_XBOX || touchy ? 'low' : 'high';
const renderer = new THREE.WebGLRenderer({ antialias: quality === 'high' || !IS_XBOX, powerPreference: 'high-performance' });
renderer.setPixelRatio(quality === 'high' ? Math.min(devicePixelRatio || 1, 2) : Math.min(devicePixelRatio || 1, IS_XBOX ? 1 : 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = quality === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
setAniso(Math.min(quality === 'high' ? 8 : 4, renderer.capabilities.getMaxAnisotropy()));
document.getElementById('app')!.append(renderer.domElement);

async function boot(): Promise<void> {
  if (Q.has('skintest')) { const { skintest } = await import('./skintest'); await skintest(renderer, Q.get('skintest')!, Q.get('who') ?? 'tobi'); document.getElementById('preboot')?.remove(); return; }
  if (Q.has('lineup')) { lineup(renderer); document.getElementById('preboot')?.remove(); return; }
  const { Game } = await import('./game/game');
  new Game(renderer, quality);
  document.getElementById('preboot')?.remove();
}
void boot();
