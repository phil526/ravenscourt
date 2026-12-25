// ?lineup: every character side by side on a grey floor, for comparing with the concept sheets.
import * as THREE from 'three';
import { Character, KIDS, CAST, parents } from './render/chars';

export function lineup(renderer: THREE.WebGLRenderer): void {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#d9d5cf');
  const cam = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 100);
  const Q = new URLSearchParams(location.search);
  const which = Q.get('lineup') || 'kids';
  const specs = which === 'kids' ? KIDS : which === 'cast' ? Object.values(CAST) : [...parents(KIDS[0]), ...parents(KIDS[2])];
  scene.add(new THREE.HemisphereLight('#fff6ea', '#8a8070', 1.4));
  const sun = new THREE.DirectionalLight('#fff1dc', 2.4); sun.position.set(3, 6, 5); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5 });
  scene.add(sun);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: '#d9d5cf', roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const chars: Character[] = [];
  const gap = which === 'kids' ? 0.75 : 0.9;
  specs.forEach((s, i) => {
    for (let v = 0; v < (which === 'kids' ? 2 : 1); v++) {
      const c = new Character(s);
      const n = which === 'kids' ? specs.length * 2 : specs.length;
      const idx = which === 'kids' ? i * 2 + v : i;
      c.place((idx - (n - 1) / 2) * gap, 0, v === 1 ? 0.6 : 0);
      c.setExpr(Q.get('expr') as never || (s.id === 'tobi' ? 'grin' : s.id === 'amara' ? 'happy' : s.id === 'ollie' ? 'nervous' : 'neutral'));
      if (Q.get('pose')) c.setPose(Q.get('pose') as never);
      scene.add(c.root); chars.push(c);
    }
  });
  const maxH = Math.max(...chars.map(c => c.height));
  cam.position.set(0, maxH * 0.55, which === 'kids' ? 6.2 : 7.5);
  cam.lookAt(0, maxH * 0.48, 0);
  if (Q.get('zoom')) { cam.position.set(Number(Q.get('zx') || 0), maxH * 0.82, 1.6); cam.lookAt(Number(Q.get('zx') || 0), maxH * 0.8, 0); }
  renderer.shadowMap.enabled = true;
  let last = performance.now();
  const loop = (now: number) => { const dt = Math.min(0.05, (now - last) / 1000); last = now; for (const c of chars) { c.speed = Q.has('walk') ? 1.3 : 0; c.update(dt); } renderer.render(scene, cam); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  (window as unknown as { __lineup: unknown }).__lineup = { chars, scene, cam };
}
