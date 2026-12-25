// Developer view (?skintest=<url>): a rigged model driven by the procedural rig, beside the rig itself, cycling
// through walks, runs and acting poses. Used to check retargeting on each new character model.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { Character, KIDS, CAST, type Pose, type Expr } from './render/chars';
import { SkinnedBody } from './render/skinned';

export async function skintest(renderer: THREE.WebGLRenderer, url: string, specId: string): Promise<void> {
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#d8d4cc');
  scene.add(new THREE.HemisphereLight('#ffffff', '#806a50', 1.6));
  const sun = new THREE.DirectionalLight('#fff0dd', 2.5); sun.position.set(2, 4, 3); scene.add(sun);
  const cam = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.05, 100); cam.position.set(0, 1.0, 5.2); cam.lookAt(0, 0.75, 0);
  const spec = [...KIDS, ...Object.values(CAST)].find(s => s.id === specId) ?? KIDS[0];
  const rig = new Character(spec); rig.root.position.x = 0.7; scene.add(rig.root);
  const driven = new Character(spec); driven.root.position.x = -0.7; scene.add(driven.root);
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
  const yaw = +(new URLSearchParams(location.search).get('yaw') ?? 0) * Math.PI / 180;
  const body = new SkinnedBody(driven, gltf.scene, { yaw });
  const steps: [string, (c: Character) => void][] = [
    ['idle', c => { c.speed = 0; c.pose = 'idle'; }], ['walk', c => { c.speed = 1.4; c.pose = 'idle'; }], ['run', c => { c.speed = 3.4; }],
    ['wave', c => { c.speed = 0; c.pose = 'wave'; }], ['clutch', c => { c.pose = 'clutch'; }], ['hips', c => { c.pose = 'hips'; }],
    ['point', c => { c.pose = 'point'; }], ['pin', c => { c.pose = 'pin'; }], ['sit', c => { c.pose = 'idle'; c.sitting = 1; }],
  ];
  (window as unknown as { __skin: unknown }).__skin = { rig, driven, body, cam, scene, steps, render: () => renderer.render(scene, cam),
    set: (i: number, t = 1.5) => { for (const c of [rig, driven]) { c.sitting = 0; steps[i][1](c); for (let k = 0; k < t * 30; k++) c.update(1 / 30); } body.update(); renderer.render(scene, cam); },
    expr: (e: Expr, p: Pose) => { for (const c of [rig, driven]) { c.expr = e; c.pose = p; } } };
  renderer.render(scene, cam);
}
