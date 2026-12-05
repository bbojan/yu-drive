import { CarSpec } from './cars';
import { Track, HALF_WIDTH, WALL } from '../world/track';
import { clamp, lerp, sign } from '../util';

const G = 9.81;

export interface Controls {
  steer: number;     // -1..1, + = right
  throttle: number;  // 0..1
  brake: number;     // 0..1
  handbrake: boolean;
  turbo?: boolean;   // boost while held, drains the turbo tank
}

/**
 * Loose-surface tyre: peaks around 10-11 deg of slip and only sags to ~80%
 * past it, so slides are long and catchable: the "gravel rally" feel.
 */
function tyre(slip: number) {
  const B = 6.5, C = 1.35;
  return Math.sin(C * Math.atan(B * slip));
}

export class CarPhysics {
  spec: CarSpec;
  // state
  x = 0; y = 0; z = 0; vy = 0;
  yaw = 0;            // forward = (sin yaw, cos yaw)
  vx = 0; vz = 0;
  yawRate = 0;        // + = turning right
  gear = 1;
  rpm = 900;
  shiftTimer = 0;
  airborne = false;
  // derived / telemetry
  speed = 0;          // forward speed m/s (signed)
  latSpeed = 0;
  slipFront = 0;
  slipRear = 0;
  skid = 0;           // 0..1 for audio / smoke
  onGravel = 0;
  wallHit = 0;        // impact magnitude this frame
  landHit = 0;
  axSmooth = 0;
  aySmooth = 0;
  wheelSpin = 0;      // rad, for visuals
  steerAngle = 0;
  pitch = 0;          // ground pitch (rad)
  bankSlope = 0;      // ground lateral slope (dy per m to the right)
  trackIdx = 0;
  lat = 0;
  wet = 0;
  reversing = false;
  turbo = 1;          // tank 0..1: ~5 s of boost, refills in ~20 s
  boosting = false;
  powerMul = 1;       // AI catch-up (rubber band)
  gripMul = 1;
  controls: Controls = { steer: 0, throttle: 0, brake: 0, handbrake: false };

  constructor(spec: CarSpec) {
    this.spec = spec;
    this.rpm = spec.idle;
  }

  place(track: Track, idx: number, lat: number) {
    const s = track.at(idx);
    this.x = s.x + s.rx * lat;
    this.z = s.z + s.rz * lat;
    this.y = track.surfaceY(s.y, s.bank, lat);
    this.yaw = Math.atan2(s.tx, s.tz);
    this.vx = this.vz = this.vy = 0;
    this.yawRate = 0;
    this.gear = 1;
    this.rpm = this.spec.idle;
    this.turbo = 1;
    this.trackIdx = ((idx % track.count) + track.count) % track.count;
    this.lat = lat;
  }

  private groundAt(track: Track, x: number, z: number) {
    const L = track.localize(x, z, this.trackIdx);
    return track.surfaceY(L.cy, L.bank, L.lat);
  }

  step(track: Track, dt: number) {
    const sp = this.spec;
    const c = this.controls;
    this.wallHit = 0;
    this.landHit = 0;

    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const rx = -fz, rz = fx; // right vector
    let u = this.vx * fx + this.vz * fz; // forward speed
    let w = this.vx * rx + this.vz * rz; // lateral speed (+ right)

    const L = track.localize(this.x, this.z, this.trackIdx);
    this.trackIdx = L.idx;
    this.lat = L.lat;
    this.wet = L.wet;
    const absLat = Math.abs(L.lat);
    const gravel = absLat > HALF_WIDTH - 0.2 ? 1 : 0;
    this.onGravel = lerp(this.onGravel, gravel, 0.2);
    let mu = sp.grip * this.gripMul * (gravel ? 0.7 : L.grip);

    // --- geometry / loads
    const wb = sp.wheelbase;
    const a = wb * (1 - sp.cgFront); // CG -> front axle
    const b = wb * sp.cgFront;       // CG -> rear axle
    const m = sp.mass;
    const transfer = (m * this.axSmooth * sp.cgHeight) / wb;
    const Wf = Math.max(m * G * sp.cgFront - transfer, m * G * 0.12);
    const Wr = Math.max(m * G * (1 - sp.cgFront) + transfer, m * G * 0.12);

    // --- steering: speed sensitive, a little self-aligning
    const speedAbs = Math.abs(u);
    const steerLimit = sp.steerMax / (1 + speedAbs / 24);
    const targetSteer = c.steer * steerLimit;
    this.steerAngle += (targetSteer - this.steerAngle) * Math.min(1, dt * 14);
    const d = this.steerAngle;

    // --- engine / gearbox (automatic)
    const gearRatio = this.reversing ? 3.2 : sp.gears[this.gear - 1];
    const wheelOmega = speedAbs / sp.wheelR;
    let rpm = (wheelOmega * gearRatio * sp.final * 60) / (2 * Math.PI);
    // clutch slip off the line
    const launch = sp.idle + c.throttle * (sp.redline * 0.55 - sp.idle);
    if (this.gear === 1 || this.reversing) rpm = Math.max(rpm, launch);
    rpm = clamp(rpm, sp.idle, sp.redline * 1.02);
    this.rpm = lerp(this.rpm, rpm, Math.min(1, dt * 20));
    if (this.shiftTimer > 0) this.shiftTimer -= dt;
    else if (!this.reversing) {
      if (this.rpm > sp.redline * 0.95 && this.gear < sp.gears.length) { this.gear++; this.shiftTimer = 0.2; }
      else if (this.rpm < sp.redline * 0.48 && this.gear > 1) { this.gear--; this.shiftTimer = 0.15; }
    }
    // reverse when holding brake at a standstill
    if (!this.reversing && c.brake > 0.5 && c.throttle < 0.1 && u < 0.5 && u > -0.5) this.reversing = true;
    if (this.reversing && (c.throttle > 0.1 || u > 1)) this.reversing = false;

    this.boosting = !!c.turbo && this.turbo > 0.01 && c.throttle > 0.3 && !this.reversing;
    if (this.boosting) this.turbo = Math.max(0, this.turbo - dt / 5);
    else this.turbo = Math.min(1, this.turbo + dt / 20);
    const rpmN = this.rpm / sp.redline;
    const powerFrac = rpmN < 0.82 ? Math.sin((Math.PI / 2) * Math.min(1, (rpmN + 0.08) / 0.9)) : 1 - (rpmN - 0.82) * 1.4;
    const omegaE = Math.max((this.rpm * 2 * Math.PI) / 60, 50);
    const torque = (sp.power * this.powerMul * 1000 * clamp(powerFrac, 0.25, 1)) / omegaE;
    let drive = 0;
    if (this.shiftTimer <= 0) {
      const thr = this.reversing ? c.brake : c.throttle;
      drive = (thr * torque * gearRatio * sp.final * 0.88) / sp.wheelR;
      if (this.boosting) drive *= 1.6;
      if (this.reversing) drive = -Math.min(drive, m * 2.5);
      if (this.rpm >= sp.redline * 1.0 && !this.reversing) drive *= 0.2; // limiter
    }

    // --- brakes
    const brakeIn = this.reversing ? 0 : c.brake;
    const brakeTotal = brakeIn * m * G * 1.05;
    let bf = brakeTotal * 0.66, br = brakeTotal * 0.34;
    if (c.handbrake) br += Wr * mu * 0.9;
    const dirU = Math.abs(u) > 0.3 ? sign(u) : 0;

    // --- slip angles
    const den = Math.max(Math.abs(u), 3);
    const vlatF = w + a * this.yawRate;
    const vlatR = w - b * this.yawRate;
    let slipF = Math.atan2(vlatF, den) - d * sign(u || 1);
    let slipR = Math.atan2(vlatR, den);
    this.slipFront = slipF;
    this.slipRear = slipR;

    // --- per-axle longitudinal forces and friction circles
    const fwd = sp.drive === 'FWD';
    let FxF = (fwd ? drive : 0) - bf * dirU;
    let FxR = (fwd ? 0 : drive) - br * dirU;
    const capF = mu * Wf * 1.05, capR = mu * Wr * 1.05;
    let spinF = 0, spinR = 0;
    if (Math.abs(FxF) > capF) { spinF = clamp((Math.abs(FxF) - capF) / capF, 0, 1); FxF = sign(FxF) * capF * 0.92; }
    if (Math.abs(FxR) > capR) { spinR = clamp((Math.abs(FxR) - capR) / capR, 0, 1); FxR = sign(FxR) * capR * 0.92; }
    const latCapF = Math.sqrt(Math.max(capF * capF - FxF * FxF, (capF * 0.3) ** 2)) * (1 - spinF * 0.4);
    let latCapR = Math.sqrt(Math.max(capR * capR - FxR * FxR, (capR * 0.25) ** 2)) * (1 - spinR * 0.5);
    if (c.handbrake && speedAbs > 2) latCapR *= 0.42;

    let FyF = -latCapF * tyre(slipF);
    let FyR = -latCapR * tyre(slipR);
    // low-speed damping so a stationary car doesn't jitter
    if (speedAbs < 2) {
      FyF = -vlatF * m * 2;
      FyR = -vlatR * m * 2;
    }

    // --- resistances
    const drag = sp.drag * u * Math.abs(u);
    const roll = (0.015 + (gravel ? 0.05 : 0)) * m * G * (Math.abs(u) > 0.2 ? sign(u) : u * 5);

    // --- slope from the road surface
    let slopeF = 0, slopeR = 0;
    if (!this.airborne) {
      const ga = this.groundAt(track, this.x + fx * 1.2, this.z + fz * 1.2);
      const gb = this.groundAt(track, this.x - fx * 1.2, this.z - fz * 1.2);
      slopeF = (ga - gb) / 2.4;
      const gr = this.groundAt(track, this.x + rx * 0.8, this.z + rz * 0.8);
      const gl = this.groundAt(track, this.x - rx * 0.8, this.z - rz * 0.8);
      slopeR = (gr - gl) / 1.6;
      this.bankSlope = slopeR;
      this.pitch = Math.atan(slopeF);
    }

    const cosd = Math.cos(d), sind = Math.sin(d);
    let Fx = FxF * cosd - FyF * sind + FxR - drag - roll;
    let Fy = FxF * sind + FyF * cosd + FyR;
    let torqueYaw = a * (FyF * cosd + FxF * sind) - b * FyR;
    if (this.airborne) {
      Fx = -drag;
      Fy = 0;
      torqueYaw = 0;
    } else {
      Fx -= m * G * slopeF;
      Fy -= m * G * slopeR;
    }

    const ax = Fx / m, ay = Fy / m;
    u += ax * dt;
    w += ay * dt;
    // centripetal coupling: rotating frame
    const yr = this.yawRate;
    const I = m * (wb * 0.5) ** 2 * 1.25;
    this.yawRate += (torqueYaw / I) * dt;
    if (this.airborne) this.yawRate *= 0.995;
    // gentle yaw damping on the ground keeps slides progressive
    this.yawRate *= 1 - dt * (speedAbs < 3 ? 6 : 0.35);
    // rotate the velocity frame
    this.yaw -= yr * dt; // right turn = yaw decreasing (forward = sin,cos)
    const nfx = Math.sin(this.yaw), nfz = Math.cos(this.yaw);
    const nrx = -nfz, nrz = nfx;
    // world velocity from body-frame (computed in the old frame)
    this.vx = fx * u + rx * w;
    this.vz = fz * u + rz * w;
    // stop creeping at rest
    if (c.throttle < 0.05 && !this.reversing && Math.abs(u) < 0.4 && brakeIn > 0.1) {
      this.vx *= 0.8; this.vz *= 0.8;
    }

    this.x += this.vx * dt;
    this.z += this.vz * dt;

    // --- vertical: follow the ground, fly off crests
    const gy = this.groundAt(track, this.x, this.z);
    const vyNew = this.vy - G * dt;
    const yNew = this.y + vyNew * dt;
    if (yNew <= gy + 0.02) {
      if (this.airborne) this.landHit = Math.max(0, -this.vy);
      const followVy = clamp((gy - this.y) / dt, -30, 30);
      this.y = gy;
      this.vy = followVy;
      this.airborne = false;
    } else {
      this.y = yNew;
      this.vy = vyNew;
      this.airborne = yNew > gy + 0.12;
    }

    // --- barriers
    const L2 = track.localize(this.x, this.z, this.trackIdx);
    const limit = WALL - 0.85;
    if (Math.abs(L2.lat) > limit) {
      const s = sign(L2.lat);
      const push = Math.abs(L2.lat) - limit;
      this.x -= L2.rx * push * s;
      this.z -= L2.rz * push * s;
      const vn = (this.vx * L2.rx + this.vz * L2.rz) * s; // outward speed
      if (vn > 0) {
        this.vx -= L2.rx * s * vn * 1.3;
        this.vz -= L2.rz * s * vn * 1.3;
        this.vx *= 0.985;
        this.vz *= 0.985;
        this.wallHit = vn;
        // nudge the nose away from the wall
        const toWall = (nrx * L2.rx + nrz * L2.rz) * s;
        this.yawRate -= toWall * vn * 0.05;
      } else {
        this.vx *= 0.995; this.vz *= 0.995;
      }
    }

    // --- telemetry
    const nu = this.vx * nfx + this.vz * nfz;
    const nw = this.vx * nrx + this.vz * nrz;
    this.speed = nu;
    this.latSpeed = nw;
    this.axSmooth = lerp(this.axSmooth, this.airborne ? 0 : clamp(ax + G * slopeF, -12, 12), Math.min(1, dt * 8));
    this.aySmooth = lerp(this.aySmooth, clamp(Fy / m, -12, 12), Math.min(1, dt * 6));
    const slideAmt = Math.max(Math.abs(slipR), Math.abs(slipF) * 0.8);
    this.skid = this.airborne ? 0 : clamp((slideAmt - 0.1) * 3, 0, 1) * clamp(speedAbs / 8, 0, 1) + Math.max(spinF, spinR) * 0.7 + (c.handbrake && speedAbs > 3 ? 0.4 : 0);
    this.skid = clamp(this.skid, 0, 1);
    const wheelSign = this.shiftTimer > 0 ? 1 : 1 + Math.max(spinF, spinR) * 2;
    this.wheelSpin += (nu / sp.wheelR) * dt * wheelSign;
  }

  get speedKmh() {
    return Math.abs(this.speed) * 3.6;
  }
}
