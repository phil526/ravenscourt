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
  private readonly hipRatio: number;
  private headOffset = new THREE.Vector3();

  constructor(readonly char: Character, model: THREE.Object3D, opt: SkinnedOptions = {}) {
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
    const m = this.meshes[0]; if (!m) return;
    const pos = m.geometry.attributes.position as THREE.BufferAttribute;
    const fx = Math.sin(-yaw), fz = Math.cos(-yaw);        // the face's forward axis in the mesh's own space
    let minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); if (y < minY) minY = y; if (y > maxY) maxY = y; }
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

  /** Copy the rig's pose. Call after Character.update(). */
  update(dt = 1 / 60): void {
    const c = this.char;
    this.updateFace(dt);
    c.root.updateMatrixWorld(true);
    const inv = this.invCq().clone();
    // hips: height and sway scaled to the model's legs
    this.posC(c.hips, v1);
    const hb = this.bones.hips;
    v2.set(v1.x * this.hipRatio, this.restHips.y + (v1.y - this.rigHipY) * this.hipRatio, v1.z * this.hipRatio);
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
  }
}
