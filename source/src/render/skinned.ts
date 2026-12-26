// Real 3D characters (Tripo models, Mixamo-style skeletons) driven by the hand-animated rig in chars.ts.
//
// The procedural Character keeps doing all the acting: walks, poses, sitting, looking, leaning. Its own meshes are
// hidden and a skinned model copies it every frame:
//  - the torso, neck and head bones take the rig's rotations (as a change from its rest pose),
//  - each arm and leg bone is turned so it points where the rig's matching limb points (shoulder->elbow and so on),
//    which works whatever the model's bind pose (Tripo rigs bind in a T-pose, the rig rests with arms down),
//  - hands and feet follow their forearm or shin, fingers and toes keep their rest pose.
// Limb directions rather than positions are copied, so a model with longer legs or a bigger head than the rig is
// never stretched.

import * as THREE from 'three';
import type { Character } from './chars';

type Key = 'hips' | 'spine' | 'spine1' | 'spine2' | 'neck' | 'head' | 'lSh' | 'lArm' | 'lFore' | 'lHand' | 'rSh' | 'rArm' | 'rFore' | 'rHand' | 'lUp' | 'lLeg' | 'lFoot' | 'rUp' | 'rLeg' | 'rFoot';
const NAMES: Record<Key, string> = {
  hips: 'Hips', spine: 'Spine', spine1: 'Spine1', spine2: 'Spine2', neck: 'Neck', head: 'Head',
  lSh: 'LeftShoulder', lArm: 'LeftArm', lFore: 'LeftForeArm', lHand: 'LeftHand', rSh: 'RightShoulder', rArm: 'RightArm', rFore: 'RightForeArm', rHand: 'RightHand',
  lUp: 'LeftUpLeg', lLeg: 'LeftLeg', lFoot: 'LeftFoot', rUp: 'RightUpLeg', rLeg: 'RightLeg', rFoot: 'RightFoot',
};
const ORDER: Key[] = ['hips', 'spine', 'spine1', 'spine2', 'neck', 'head', 'lSh', 'lArm', 'lFore', 'lHand', 'rSh', 'rArm', 'rFore', 'rHand', 'lUp', 'lLeg', 'lFoot', 'rUp', 'rLeg', 'rFoot'];
/** limb bone -> the bone it points at */
const AIM: Partial<Record<Key, Key>> = { lArm: 'lFore', lFore: 'lHand', rArm: 'rFore', rFore: 'rHand', lUp: 'lLeg', lLeg: 'lFoot', rUp: 'rLeg', rLeg: 'rFoot' };

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
const v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), v5 = new THREE.Vector3(), v6 = new THREE.Vector3(), q3 = new THREE.Quaternion(), m0 = new THREE.Matrix4(), m1 = new THREE.Matrix4();

export interface SkinnedOptions {
  /** extra turn if a model doesn't face +Z */
  yaw?: number;
  /** scale the model to this height (defaults to the rig's height) */
  height?: number;
}

export class SkinnedBody {
  readonly container = new THREE.Group();
  readonly bones = {} as Record<Key, THREE.Bone>;
  readonly meshes: THREE.SkinnedMesh[] = [];
  private restQ = {} as Record<Key, THREE.Quaternion>;       // container-space rest rotations
  private restDir = {} as Partial<Record<Key, THREE.Vector3>>;
  private restHinge = {} as Partial<Record<Key, THREE.Vector3>>;
  private parentRestQ = new THREE.Quaternion();               // container-space rotation of the hips' parent
  private restHips = new THREE.Vector3();
  private rigHipY: number;
  private nowQ = {} as Record<Key, THREE.Quaternion>;
  private invC = new THREE.Quaternion();
  private seatLift = 0;
  private readonly hipRatio: number;
  private headOffset = new THREE.Vector3();
  // motion-capture clips (Blender bakes of the Muse reference videos), layered over the rig
  private model: THREE.Object3D;
  private mixer: THREE.AnimationMixer | null = null;
  private acts: Record<string, THREE.AnimationAction> = {};
  private native: Record<string, number> = {};   // ground speed each locomotion clip was captured at (m/s)
  private clipQ = {} as Record<Key, THREE.Quaternion>;
  private clipHip = new THREE.Vector3();
  private w = { loco: 0, move: 0, once: 0 };
  private moveName: string | null = null;
  private onceName: string | null = null; private onceN = 0; private onceT = 0;
  private locoMix: Record<string, number> = { idle: 1, walk: 0, run: 0, sprint: 0 };

  constructor(readonly char: Character, model: THREE.Object3D, opt: SkinnedOptions = {}) {
    this.model = model;
    // find the bones by name, whatever prefix the exporter used ("mixamorig:Hips", "Hips"...)
    const all: THREE.Bone[] = [];
    model.traverse(o => { if ((o as THREE.Bone).isBone) all.push(o as THREE.Bone); if ((o as THREE.SkinnedMesh).isSkinnedMesh) this.meshes.push(o as THREE.SkinnedMesh); });
    // Higgsfield's auto-rig names the spine bottom-up the other way round: Hips > Spine02 > Spine01 > Spine > neck
    const names = { ...NAMES };
    const byName = (n: string) => all.find(b => b.name.toLowerCase().replace(/^.*[:_]/, '') === n.toLowerCase());
    if (byName('Spine02') && byName('Spine01') && byName('Spine02')!.parent === byName('Hips')) { names.spine = 'Spine02'; names.spine1 = 'Spine01'; names.spine2 = 'Spine'; }
    for (const k of ORDER) {
      const want = names[k].toLowerCase();
      const b = all.find(b => b.name.toLowerCase().replace(/^.*[:_]/, '') === want) ?? all.find(b => b.name.toLowerCase().endsWith(want));
      if (!b) throw new Error('model has no bone ' + names[k]);
      this.bones[k] = b;
    }
    for (const m of this.meshes) { m.castShadow = true; m.receiveShadow = false; m.frustumCulled = false; }

    // fit the model: feet on the ground, facing +Z, as tall as asked
    this.container.add(model);
    model.rotation.y = opt.yaw ?? 0;
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model, true);
    const h = box.max.y - box.min.y;
    const k = (opt.height ?? char.height / (char.spec.scale ?? 1)) / h;
    model.scale.multiplyScalar(k);
    model.position.y = -box.min.y * k;
    char.root.add(this.container);
    this.container.updateMatrixWorld(true);

    // rest pose, in container space
    const toC = (o: THREE.Object3D, out: THREE.Quaternion) => { o.getWorldQuaternion(out); return out.premultiply(q2.copy(this.invCq())); };
    for (const k of ORDER) { this.restQ[k] = toC(this.bones[k], new THREE.Quaternion()); this.nowQ[k] = this.restQ[k].clone(); }
    toC(this.bones.hips.parent!, this.parentRestQ);
    for (const k of Object.keys(AIM) as Key[]) {
      const a = this.posC(this.bones[k], new THREE.Vector3()), b = this.posC(this.bones[AIM[k]!], new THREE.Vector3());
      this.restDir[k] = b.sub(a).normalize();
    }
    // the model's elbows: in its T/A pose the forearm bends forwards (+Z), so the hinge is (arm direction) x (+Z)
    for (const k of ['lArm', 'lFore', 'rArm', 'rFore'] as Key[]) {
      const h = new THREE.Vector3().crossVectors(this.restDir[k]!, new THREE.Vector3(0, 0, 1));
      if (h.lengthSq() < 1e-4) h.set(0, k[0] === 'l' ? -1 : 1, 0);
      h.addScaledVector(this.restDir[k]!, -h.dot(this.restDir[k]!)).normalize();
      this.restHinge[k] = h;
    }
    this.posC(this.bones.hips, this.restHips);
    this.rigHipY = char.hipY;
    this.hipRatio = this.restHips.y / this.rigHipY;
    // seated, the model rests on the backs of its thighs: how far its hip joints are below the hips bone
    const lu = this.posC(this.bones.lUp, new THREE.Vector3()), ru = this.posC(this.bones.rUp, new THREE.Vector3());
    this.seatLift = this.restHips.y - (lu.y + ru.y) / 2 + this.restHips.y * 0.11;
    // where the face is, relative to the head bone (for the face overlay)
    this.headOffset.set(0, 0, 0);

    this.faceRig(opt.yaw ?? 0);

    // hide the rig's own meshes; the groups still move and drive this body
    char.root.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && !this.meshes.includes(m as THREE.SkinnedMesh) && !this.isProp(m)) m.visible = false; });
  }

  // ------------------------------------------------------------------------------------------------ face
  // The models' faces are painted on, with no face bones. A few soft vertex pushes around the brows and mouth corners
  // (found from the nose tip of each mesh) are enough to knit the brows, lift them, and turn the mouth up or down,
  // and the painted brows and lips move with the skin.
  private face: { frown: { value: number }; raise: { value: number }; smile: { value: number } } | null = null;
  private faceNow = { frown: 0, raise: 0, smile: 0 };

  private faceRig(yaw: number): void {
    // Blender-built people come in pieces (head, clothes, glasses): find the nose on the head piece, measure the whole body
    const matName = (x: THREE.SkinnedMesh) => (Array.isArray(x.material) ? x.material[0] : x.material).name;
    const m = this.meshes.find(x => matName(x) === 'head_m') ?? this.meshes[0]; if (!m) return;
    const pos = m.geometry.attributes.position as THREE.BufferAttribute;
    const fx = Math.sin(-yaw), fz = Math.cos(-yaw);        // the face's forward axis in the mesh's own space
    let minY = Infinity, maxY = -Infinity;
    for (const mm of this.meshes) {
      const pp = mm.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pp.count; i++) { const y = pp.getY(i); if (y < minY) minY = y; if (y > maxY) maxY = y; }
    }
    const H = maxY - minY, u = H / 2;
    let best = -Infinity, nose = -1;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i); if (y < maxY - H * 0.1) continue;
      const x = pos.getX(i), z = pos.getZ(i), side = x * fz - z * fx, fwd = x * fx + z * fz;
      if (Math.abs(side) < 0.03 * u && fwd > best) { best = fwd; nose = i; }
    }
    if (nose < 0) return;
    const N = new THREE.Vector3(pos.getX(nose), pos.getY(nose), pos.getZ(nose));
    const uni = { frown: { value: 0 }, raise: { value: 0 }, smile: { value: 0 } };
    this.face = uni;
    const f = (v: number) => v.toFixed(5);
    for (const mesh of this.meshes) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        mat.onBeforeCompile = sh => {
          sh.uniforms.uFrown = uni.frown; sh.uniforms.uRaise = uni.raise; sh.uniforms.uSmile = uni.smile;
          sh.vertexShader = 'uniform float uFrown, uRaise, uSmile;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  {
    vec3 N = vec3(${f(N.x)}, ${f(N.y)}, ${f(N.z)}); vec3 F = vec3(${f(fx)}, 0.0, ${f(fz)}); vec3 S = vec3(${f(fz)}, 0.0, ${f(-fx)});
    float u = ${f(u)}, r2 = (0.013 * u) * (0.013 * u);
    for (int k = 0; k < 2; k++) {
      float sd = k == 0 ? -1.0 : 1.0;
      vec3 bi = N + S * (sd * 0.012 * u) + vec3(0.0, 0.028 * u, 0.0) - F * (0.014 * u);
      vec3 bo = N + S * (sd * 0.032 * u) + vec3(0.0, 0.029 * u, 0.0) - F * (0.026 * u);
      vec3 mc = N + S * (sd * 0.019 * u) - vec3(0.0, 0.019 * u, 0.0) - F * (0.017 * u);
      vec3 d;
      d = position - bi; float wi = exp(-dot(d, d) / r2);
      d = position - bo; float wo = exp(-dot(d, d) / r2);
      d = position - mc; float wm = exp(-dot(d, d) / (r2 * 1.1));
      transformed.y += u * (wi * (-0.0085 * uFrown + 0.0055 * uRaise) + wo * (0.003 * uFrown + 0.0055 * uRaise) + wm * 0.009 * uSmile);
      transformed -= S * (sd * u * wi * 0.002 * uFrown);
      transformed -= F * (u * wi * 0.002 * max(uFrown, 0.0));
    }
  }`);
        };
        mat.needsUpdate = true;
      }
    }
  }

  private static readonly FACES: Record<string, [number, number, number]> = {
    neutral: [0, 0, 0], happy: [-0.3, 0.3, 0.9], grin: [0.35, 0, 1], nervous: [-0.9, 0.6, -0.4], scared: [-1, 1, -0.6],
    sad: [-0.8, 0.1, -0.8], angry: [1, -0.2, -0.9], smug: [0.35, -0.3, 0.6], sneer: [0.8, -0.1, -0.5], surprised: [-0.3, 1.2, -0.2],
    fake: [-0.45, 0.55, 1], cold: [0.75, -0.3, -0.35], determined: [0.7, -0.1, -0.2], bored: [0, -0.5, -0.3],
    disdain: [0.4, 0.3, -0.5], kind: [-0.35, 0.3, 0.7], wince: [0.9, -0.3, -0.6],
  };

  private updateFace(dt: number): void {
    if (!this.face) return;
    const t = SkinnedBody.FACES[this.char.expr] ?? SkinnedBody.FACES.neutral, n = this.faceNow, k = Math.min(1, dt * 9);
    n.frown += (t[0] - n.frown) * k; n.raise += (t[1] - n.raise) * k; n.smile += (t[2] - n.smile) * k;
    this.face.frown.value = n.frown; this.face.raise.value = n.raise; this.face.smile.value = n.smile;
  }

  /** Rotate bone k from its rest frame (rest direction + rest elbow hinge) to the given direction and hinge. */
  private frame(k: Key, dir: THREE.Vector3, hinge: THREE.Vector3): void {
    const d0 = this.restDir[k]!, h0 = this.restHinge[k]!;
    const h1 = v5.copy(hinge).addScaledVector(dir, -hinge.dot(dir));
    if (h1.lengthSq() < 1e-6) { q1.setFromUnitVectors(d0, dir); this.nowQ[k].multiplyQuaternions(q1, this.restQ[k]); return; }
    h1.normalize();
    m0.makeBasis(d0, h0, v6.crossVectors(d0, h0));
    m1.makeBasis(dir, h1, v6.crossVectors(dir, h1));
    m1.multiply(m0.transpose());
    q1.setFromRotationMatrix(m1);
    this.nowQ[k].multiplyQuaternions(q1, this.restQ[k]);
  }

  private isProp(m: THREE.Object3D): boolean {
    for (let o: THREE.Object3D | null = m; o; o = o.parent) if (o === this.char.bag || o === this.char.phone) return true;
    return false;
  }
  private invCq(): THREE.Quaternion { this.container.getWorldQuaternion(this.invC); return this.invC.invert(); }
  private posC(o: THREE.Object3D, out: THREE.Vector3): THREE.Vector3 { o.getWorldPosition(out); return this.container.worldToLocal(out); }
  private rigQ(o: THREE.Object3D, out: THREE.Quaternion, inv: THREE.Quaternion): THREE.Quaternion { o.getWorldQuaternion(out); return out.premultiply(inv); }

  // ------------------------------------------------------------------------------------------------ clips
  /** Give this body its motion-capture clips. Walk, run and idle then drive the legs (and the arms when the rig isn't
   *  acting a pose); Character.move / playOnce play the fight moves over the whole body. */
  attachClips(clips: THREE.AnimationClip[]): void {
    if (!clips.length) return;
    const mixer = new THREE.AnimationMixer(this.model);
    for (const c of clips) {
      const a = mixer.clipAction(c);
      if (!['idle', 'walk', 'run', 'sprint', 'sneak', 'guard', 'block'].includes(c.name)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
      a.enabled = true; a.setEffectiveWeight(0); a.play();
      this.acts[c.name] = a;
    }
    this.mixer = mixer;
    for (const k of ORDER) this.clipQ[k] = new THREE.Quaternion();
    // how fast each gait was going: the planted foot slides back over the stance by as far as the body moves. The
    // fractions are tuned in the game so the planted foot holds still (measured, not textbook stance times)
    const stance: Record<string, number> = { walk: 0.48, run: 0.31, sprint: 0.27, sneak: 0.5 };
    for (const name of Object.keys(stance)) {
      const a = this.acts[name]; if (!a) continue;
      for (const o of Object.values(this.acts)) o.setEffectiveWeight(0);
      a.setEffectiveWeight(1);
      const dur = a.getClip().duration; let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < 32; i++) {
        mixer.setTime((i / 32) * dur);
        this.model.updateMatrixWorld(true);
        const z = this.posC(this.bones.lFoot, v1).z;
        lo = Math.min(lo, z); hi = Math.max(hi, z);
      }
      this.native[name] = (hi - lo) / (stance[name] * dur);
      a.setEffectiveWeight(0);
    }
    mixer.setTime(0);
  }
  get hasClips(): boolean { return !!this.mixer; }

  /** Run the clips and keep their pose (local bone rotations and the hips' offset) for update() to blend in. */
  private runClips(dt: number): void {
    const c = this.char, A = this.acts, w = this.w, mixer = this.mixer!;
    const ease = (cur: number, want: number, rate: number) => cur + (want - cur) * Math.min(1, dt * rate);
    // a one-off move
    if (c.once && c.once.n !== this.onceN && A[c.once.name]) {
      this.onceN = c.once.n; this.onceName = c.once.name; this.onceT = 0;
      A[this.onceName].reset().play();
    }
    let onceWant = 0;
    if (this.onceName) {
      const d = A[this.onceName].getClip().duration;
      this.onceT += dt;
      onceWant = this.onceT < d - 0.18 ? 1 : 0;
      if (this.onceT > d + 0.3) this.onceName = null;
    }
    w.once = ease(w.once, onceWant, onceWant ? 18 : 6);
    // a held move
    const mv = c.move && A[c.move] ? c.move : null;
    if (mv && mv !== this.moveName) { if (this.moveName) A[this.moveName].setEffectiveWeight(0); A[mv].reset().play(); }
    if (mv) this.moveName = mv;
    w.move = ease(w.move, mv ? 1 : 0, 7);
    if (!mv && w.move < 0.01) this.moveName = null;
    // walking, running, standing: off when sitting or on steps (the rig's foot planting handles stairs)
    const sp = c.speed, sit = c.sitNow;
    w.loco = ease(w.loco, (1 - sit) * (1 - Math.min(1, Math.abs(c.climbing) * 5)), 8);
    const L = this.locoMix;
    const walkT = Math.min(1, Math.max(0, (sp - 0.12) / 0.6)), runT = Math.min(1, Math.max(0, (sp - 2.2) / 0.9));
    // a sprint clip (from the 26 Dec Muse take) takes over above a fast run, where the game lets the player sprint
    const sprT = A.sprint ? Math.min(1, Math.max(0, (sp - 3.6) / 1.1)) : 0;
    L.idle = ease(L.idle, 1 - walkT, 10); L.run = ease(L.run, walkT * runT * (1 - sprT), 10);
    L.sprint = ease(L.sprint ?? 0, walkT * runT * sprT, 10); L.walk = Math.max(0, 1 - L.idle - L.run - L.sprint);
    // the gaits keep their feet planted: play them at the speed the body is really moving
    if (A.walk && this.native.walk) A.walk.timeScale = Math.max(0.35, sp / (this.native.walk * c.root.scale.y * this.scaleK()));
    if (A.run && this.native.run) A.run.timeScale = Math.max(0.5, sp / (this.native.run * c.root.scale.y * this.scaleK()));
    if (A.sprint && this.native.sprint) A.sprint.timeScale = Math.max(0.6, sp / (this.native.sprint * c.root.scale.y * this.scaleK()));
    // the gaits share a phase so they cross-fade foot for foot (all start on the left foot forward)
    const gaits = (['walk', 'run', 'sprint'] as const).filter(n => A[n]);
    if (gaits.length > 1) {
      const lead = gaits.reduce((a, b) => (L[b] ?? 0) > (L[a] ?? 0) ? b : a);
      const ph = A[lead].time / A[lead].getClip().duration;
      for (const n of gaits) if (n !== lead) A[n].time = ph * A[n].getClip().duration;
    }
    const top = Math.max(w.once, 0), mid = (1 - top) * w.move, base = (1 - top) * (1 - w.move);
    for (const [n, a] of Object.entries(A)) {
      let k = 0;
      if (n === this.onceName) k = top;
      else if (n === this.moveName) k = mid;
      else if (n === 'idle') k = base * L.idle;
      else if (n === 'walk') k = base * L.walk;
      else if (n === 'run') k = base * L.run;
      else if (n === 'sprint') k = base * (L.sprint ?? 0);
      a.setEffectiveWeight(k);
    }
    mixer.update(dt);
    for (const k of ORDER) this.clipQ[k].copy(this.bones[k].quaternion);
    this.clipHip.copy(this.bones.hips.position);
  }
  /** model units per container unit (the model was scaled to the rig's height) */
  private scaleK(): number { return 1; }

  /** Copy the rig's pose. Call after Character.update(). */
  update(dt = 1 / 60): void {
    const c = this.char;
    this.updateFace(dt);
    if (this.mixer) this.runClips(dt);
    c.root.updateMatrixWorld(true);
    const inv = this.invCq().clone();
    // hips: height and sway scaled to the model's legs
    this.posC(c.hips, v1);
    const hb = this.bones.hips;
    v2.set(v1.x * this.hipRatio, this.restHips.y + (v1.y - this.rigHipY) * this.hipRatio, v1.z * this.hipRatio);
    // sitting: put the backs of the model's thighs on the seat the rig sits on, whatever its leg length
    const sit = c.sitNow;
    if (sit > 0.001) v2.y += ((v1.y - 0.02 + this.seatLift) - v2.y) * sit;
    // the bone's position is in its parent's space
    hb.parent!.updateMatrixWorld(true);
    const pw = v2.clone(); this.container.localToWorld(pw); hb.parent!.worldToLocal(pw); hb.position.copy(pw);

    const dHips = this.rigQ(c.hips, new THREE.Quaternion(), inv);
    const dSpine = this.rigQ(c.spine, new THREE.Quaternion(), inv);
    const dNeck = this.rigQ(c.neck, new THREE.Quaternion(), inv);
    const dHead = this.rigQ(c.head, new THREE.Quaternion(), inv);
    const N = this.nowQ, R = this.restQ;
    N.hips.multiplyQuaternions(dHips, R.hips);
    N.spine.multiplyQuaternions(q1.copy(dHips).slerp(dSpine, 0.4), R.spine);
    N.spine1.multiplyQuaternions(q1.copy(dHips).slerp(dSpine, 0.75), R.spine1);
    N.spine2.multiplyQuaternions(dSpine, R.spine2);
    N.neck.multiplyQuaternions(dNeck, R.neck);
    N.head.multiplyQuaternions(dHead, R.head);
    N.lSh.multiplyQuaternions(dSpine, R.lSh);
    N.rSh.multiplyQuaternions(dSpine, R.rSh);
    // limbs: point each bone along the rig's limb
    const aim = (k: Key, from: THREE.Object3D, to: THREE.Vector3) => {
      this.posC(from, v1); v2.copy(to).sub(v1).normalize();
      q1.setFromUnitVectors(this.restDir[k]!, v2);
      N[k].multiplyQuaternions(q1, R[k]);
    };
    const follow = (k: Key, parent: Key) => { q1.copy(R[parent]).invert(); N[k].multiplyQuaternions(N[parent], q1).multiply(R[k]); };
    for (let s = 0; s < 2; s++) {
      const L = s === 0;
      const elbow = this.posC(c.el[s], new THREE.Vector3()), wrist = this.posC(c.hands[s], new THREE.Vector3());
      // arms: aim each bone and roll it so the elbow hinges the same way as the rig's (the rig's elbow bends about
      // the shoulder's X axis). Without the roll the palm can end up facing backwards when the arm is raised.
      const sh = this.posC(c.sh[s], new THREE.Vector3());
      const hinge = v3.set(-1, 0, 0).applyQuaternion(this.rigQ(c.sh[s], q3, inv));
      const kA = L ? 'lArm' : 'rArm', kF = L ? 'lFore' : 'rFore';
      this.frame(kA, v4.copy(elbow).sub(sh).normalize(), hinge);
      this.frame(kF, v4.copy(wrist).sub(elbow).normalize(), hinge);
      follow(L ? 'lHand' : 'rHand', kF);
      const knee = this.posC(c.kn[s], new THREE.Vector3());
      const ankle = c.kn[s].localToWorld(new THREE.Vector3(0, -c.p.shin, 0)); this.container.worldToLocal(ankle);
      aim(L ? 'lUp' : 'rUp', c.hip[s], knee);
      aim(L ? 'lLeg' : 'rLeg', c.kn[s], ankle);
      follow(L ? 'lFoot' : 'rFoot', L ? 'lLeg' : 'rLeg');
    }
    // write local rotations, parents first
    const parentQ = (b: THREE.Bone): THREE.Quaternion => {
      const p = b.parent!;
      for (const k of ORDER) if (this.bones[k] === p) return N[k];
      // a bone we don't drive sits between (e.g. a twist bone): use its rest relation to the nearest driven parent
      return q2.copy(this.parentRestQ);
    };
    for (const k of ORDER) {
      const b = this.bones[k];
      q1.copy(parentQ(b)).invert();
      b.quaternion.multiplyQuaternions(q1, N[k]);
    }
    if (this.mixer) this.blendClips();
    this.straighten();
  }

  /** Keep the body upright. The mocap clips, the rig's weight shifts and the blend between them could leave the head a
   *  few degrees off to one side and the shoulders hunched, so the people looked as if they were leaning into a wind.
   *  Measure where the head sits over the hips in the character's own frame and turn the lower spine to put it back:
   *  no sideways lean at all, and a forward lean that grows with speed (upright standing, a little into a walk, more
   *  into a sprint). Sitting and fight moves keep whatever they do. */
  private straighten(): void {
    const c = this.char;
    // standing clips (idle, hands in pockets, a wave, sneaking) are straightened too; fight moves are left alone
    const fight = this.moveName && !/^(idle|pockets|wave|sneak)$/.test(this.moveName) ? this.w.move : 0;
    const k = (1 - c.sitNow) * (1 - Math.max(this.w.once, fight));
    if (k < 0.02) return;
    // arm poses (holding, waving, hands on hips) still stand up straight; poses that reach or push forward keep their
    // forward lean, but nothing leans sideways
    const kF = k * (1 - (/^(hug|push|reach|grab|shove|pin|defend|write)$/.test(c.pose) ? c.poseWeight : 0));
    const hips = this.bones.hips, sp = this.bones.spine, head = this.bones.head;
    this.container.updateMatrixWorld(true);
    const ph = hips.getWorldPosition(v1), d = head.getWorldPosition(v2).sub(ph);
    const hr = c.root.rotation.y, fwd = v3.set(Math.sin(hr), 0, Math.cos(hr)), side = v4.set(fwd.z, 0, -fwd.x);
    const len = d.length(); if (len < 1e-4) return;
    const f = d.dot(fwd), s = d.dot(side), up = d.y;
    // the forward lean allowed: none standing, about 5 degrees walking, up to about 14 at a full sprint
    const maxF = Math.tan((1.5 + Math.min(12.5, c.speed * 2.6)) * Math.PI / 180) * up;
    const fT = Math.min(f, maxF) * (f > 0 ? 1 : 0.4);
    const want = v5.copy(fwd).multiplyScalar(f + (fT - f) * kF).addScaledVector(side, s * (1 - k)).setY(up).normalize().multiplyScalar(len);
    q1.setFromUnitVectors(v6.copy(d).normalize(), want.normalize());
    // apply the world-space turn to the spine bone: local = parentWorld^-1 * turn * world
    sp.getWorldQuaternion(q2);
    q2.premultiply(q1);
    sp.parent!.getWorldQuaternion(q3).invert();
    sp.quaternion.copy(q3.multiply(q2));
  }

  /** Lay the clip pose over the rig's. Legs and hips take the gait; arms too unless the rig is acting a pose; the neck
   *  and head stay mostly with the rig so looking at people still works. Fight moves take the whole body. */
  private blendClips(): void {
    const c = this.char, w = this.w;
    const full = Math.max(w.once, w.move), loco = w.loco * (1 - full);
    const legs = full + loco, arms = full + loco * (1 - c.poseWeight), spine = full * 0.9 + loco * 0.55, head = full * 0.5 + loco * 0.15;
    for (const k of ORDER) {
      const g = k === 'neck' || k === 'head' ? head : k.startsWith('spine') ? spine
        : k === 'hips' || k.endsWith('Up') || k.endsWith('Leg') || k.endsWith('Foot') ? legs : arms;
      if (g > 0.001) this.bones[k].quaternion.slerp(this.clipQ[k], Math.min(1, g));
    }
    // the hips' height and sway; sitting is left to the rig
    if (legs > 0.001) this.bones.hips.position.lerp(this.clipHip, Math.min(1, legs) * (1 - c.sitNow));
  }
}
