import { CarPhysics, Controls } from './physics';
import { Track, HALF_WIDTH } from '../world/track';
import { clamp, lerp, wrapAngle } from '../util';

export interface AIOpponentView {
  phys: CarPhysics;
  progress: number;
}

/** Racing-line follower with braking profile, simple overtaking and stuck recovery. */
export class AIDriver {
  skill: number;      // fraction of the speed profile it dares to use
  aggression: number;
  private offset = 0; // lateral deviation from the racing line (overtakes)
  private stuckTime = 0;
  private recoverTime = 0;
  private wobble = Math.random() * 100;
  rubber = 1;
  /** set by the race when this car is well behind the player: use the turbo on straights */
  chase = false;

  constructor(skill: number, aggression: number) {
    this.skill = skill;
    this.aggression = aggression;
  }

  drive(me: CarPhysics, track: Track, others: AIOpponentView[], dt: number): Controls {
    const n = track.count;
    const u = me.speed;
    const idx = me.trackIdx;
    const stepLen = track.length / n;

    // recovery: back off the wall when stuck
    if (this.recoverTime > 0) {
      this.recoverTime -= dt;
      const s = track.at(idx);
      const toLine = s.line - me.lat;
      return { steer: clamp(-toLine * 0.4, -1, 1), throttle: 0, brake: 0.8, handbrake: false };
    }
    if (Math.abs(u) < 1.5) this.stuckTime += dt; else this.stuckTime = 0;
    if (this.stuckTime > 2.2) { this.stuckTime = 0; this.recoverTime = 1.3; }

    // traffic: pick a side to pass slower cars ahead
    let desired = 0;
    for (const o of others) {
      if (o.phys === me) continue;
      const dx = o.phys.x - me.x, dz = o.phys.z - me.z;
      const fx = Math.sin(me.yaw), fz = Math.cos(me.yaw);
      const ahead = dx * fx + dz * fz;
      if (ahead < -2 || ahead > 22) continue;
      const side = dx * -fz + dz * fx;
      if (Math.abs(side) > 3) continue;
      const closing = u - o.phys.speed;
      if (closing < -1 && ahead > 6) continue;
      const push = (1 - ahead / 22) * 3.2;
      desired += side > 0 ? -push : push;
    }
    this.offset = lerp(this.offset, desired, Math.min(1, dt * 1.5));

    const look = 5 + Math.abs(u) * 0.55;
    const ti = idx + Math.round(look / stepLen);
    const t = track.at(ti);
    const latTarget = clamp(t.line + this.offset + Math.sin(this.wobble + me.trackIdx * 0.01) * 0.4, -HALF_WIDTH + 1.1, HALF_WIDTH - 1.1);
    const px = t.x + t.rx * latTarget, pz = t.z + t.rz * latTarget;
    const dx = px - me.x, dz = pz - me.z;
    const fx = Math.sin(me.yaw), fz = Math.cos(me.yaw);
    const fwd = dx * fx + dz * fz;
    const right = dx * -fz + dz * fx;
    let ang = Math.atan2(right, fwd);
    // counter-steer: aim along the velocity when the tail steps out
    const slide = Math.atan2(me.latSpeed, Math.max(Math.abs(u), 4));
    ang = wrapAngle(ang + slide * 0.6);
    const steer = clamp(ang * 2.6, -1, 1);

    // speed target: min over a short brake-lookahead window
    let vt = 99;
    const span = Math.round((8 + Math.abs(u) * 0.4) / stepLen);
    for (let k = 0; k < span; k += 2) vt = Math.min(vt, track.at(idx + k).vmax);
    vt *= this.skill * this.rubber;
    const err = vt - u;
    let throttle = clamp(err * 0.45 + 0.6, 0, 1);
    let brake = clamp(-err * 0.25, 0, 1);
    if (err < -0.5) throttle = 0;
    // ease off when sliding a lot
    if (Math.abs(me.slipRear) > 0.22) throttle *= 0.5;
    if (Math.abs(steer) > 0.9 && Math.abs(u) > 18) throttle *= 0.7;
    const turbo = this.chase && me.turbo > 0.05 && Math.abs(steer) < 0.25 && vt > u + 2 && throttle > 0.9;
    return { steer, throttle, brake, handbrake: false, turbo };
  }
}
