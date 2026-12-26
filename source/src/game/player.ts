// Walking about as the new pupil: the stick (or WASD, or the touch stick) walks relative to the camera, holding a
// trigger / Shift jogs, and the camera follows over the shoulder, turned with the right stick or by dragging.
// The walkable floor is a set of rectangles per place; the camera is kept inside the room's box.

import * as THREE from 'three';
import type { Character } from '../render/chars';
import { inRects, type Rect } from '../render/build';
import type { Input } from './input';

export interface Area { walk: Rect[]; groundY(x: number, z: number): number; camBox?: THREE.Box3 }

export class Player {
  yaw = 0; pitch = 0.2; dist = 2.9;
  private lastLook = 0;
  readonly target = new THREE.Vector3();
  constructor(public c: Character) {}

  /** Put the camera straight behind the pupil. */
  behind(): void { this.yaw = this.c.root.rotation.y + Math.PI; }

  private runFor = 0;
  update(dt: number, input: Input, cam: THREE.PerspectiveCamera, area: Area, blockers: { x: number; z: number; r: number }[] = []): void {
    const lk = input.lookDelta(dt);
    if (lk.x || lk.y) this.lastLook = 0; else this.lastLook += dt;
    this.yaw += lk.x; this.pitch = Math.max(-0.05, Math.min(0.75, this.pitch + lk.y));
    const mv = input.move();
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    const fx = -sy, fz = -cy, rx = cy, rz = -sy;
    let dx = fx * mv.y + rx * mv.x, dz = fz * mv.y + rz * mv.x;
    const mag = Math.hypot(dx, dz);
    const pos = this.c.root.position;
    let speed = 0;
    if (mag <= 0.08) this.runFor = 0;
    if (mag > 0.08) {
      dx /= mag; dz /= mag;
      // hold run: a jog at once, and after about a second of running flat out it opens up into a sprint
      this.runFor = input.run && mag > 0.7 ? this.runFor + dt : 0;
      const sprint = Math.min(1, Math.max(0, (this.runFor - 0.9) / 0.7));
      speed = Math.min(1, mag) * (input.run ? 3.3 + 1.9 * sprint : 1.75);
      const step = speed * dt;
      const tryMove = (nx: number, nz: number) => {
        if (!inRects(area.walk, nx, nz, 0.22)) return false;
        for (const b of blockers) if (Math.hypot(nx - b.x, nz - b.z) < b.r) return false;
        return true;
      };
      const nx = pos.x + dx * step, nz = pos.z + dz * step;
      if (tryMove(nx, nz)) { pos.x = nx; pos.z = nz; }
      else if (tryMove(nx, pos.z)) pos.x = nx;
      else if (tryMove(pos.x, nz)) pos.z = nz;
      else speed *= 0.3;
      this.c.heading = Math.atan2(dx, dz);
      // the camera drifts round behind when walking and not being steered
      if (this.lastLook > 1.2) {
        let d = (this.c.root.rotation.y + Math.PI) - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
        this.yaw += d * Math.min(1, dt * 0.9) * Math.min(1, mag);
      }
    }
    pos.y += (area.groundY(pos.x, pos.z) - pos.y) * Math.min(1, dt * 12);
    this.c.speed += (speed - this.c.speed) * Math.min(1, dt * 10);
    // camera
    this.target.set(pos.x, pos.y + 1.05, pos.z);
    const cp = Math.cos(this.pitch);
    const want = new THREE.Vector3(pos.x + sy * cp * this.dist, pos.y + 1.15 + Math.sin(this.pitch) * this.dist, pos.z + cy * cp * this.dist);
    if (area.camBox) want.clamp(area.camBox.min, area.camBox.max);
    cam.position.lerp(want, Math.min(1, dt * 8));
    cam.lookAt(this.target);
  }
}
