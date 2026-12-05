import { clamp, smoothstep, fbm } from '../util';

// Vodno circuit: x = east, z = south (summit), y = up. Start/finish is on the
// north ridge looking over Skopje, the lap climbs east through forest esses,
// a hairpin, crests near the Millennium Cross and dives back west through the
// (rainy) deep forest.
const CONTROL: [number, number, number][] = [
  [-300, 10, -350],
  [-60, 11, -372],
  [180, 14, -352],
  [360, 20, -290],
  [455, 28, -170],
  [430, 36, -40],
  [380, 42, 60],
  [440, 50, 150],
  [530, 58, 240],
  [500, 64, 335],
  [400, 68, 365],
  [330, 68, 300],
  [300, 66, 200],
  [210, 65, 150],
  [100, 72, 220],
  [-10, 80, 300],
  [-150, 76, 310],
  [-270, 66, 230],
  [-250, 56, 110],
  [-330, 46, 10],
  [-470, 38, -30],
  [-570, 30, -120],
  [-560, 22, -240],
  [-460, 14, -330],
];

export const HALF_WIDTH = 6; // tarmac half width (m)
export const SHOULDER = 3.2; // gravel verge beyond the tarmac
export const WALL = HALF_WIDTH + SHOULDER; // barrier / bank line
const STEP = 2; // sample spacing (m)

export interface Sample {
  x: number; y: number; z: number;
  tx: number; tz: number; // unit tangent (xz)
  rx: number; rz: number; // unit right (xz)
  s: number;               // distance from start
  k: number;               // signed curvature (+ = turning right)
  bank: number;            // lateral slope dy/dlat
  wet: number;             // 0..1 rain amount
  line: number;            // racing-line lateral offset
  vmax: number;            // AI target speed (m/s) for an average car
  grip: number;            // surface grip multiplier
}

function catmull(p0: number, p1: number, p2: number, p3: number, t: number) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

export function wetnessAtFraction(f: number) {
  return smoothstep(0.43, 0.5, f) * (1 - smoothstep(0.9, 0.97, f));
}

export class Track {
  samples: Sample[] = [];
  length = 0;
  private hash = new Map<number, number[]>();
  private cell = 25;

  constructor() {
    this.build();
  }

  get count() {
    return this.samples.length;
  }

  at(i: number) {
    const n = this.samples.length;
    return this.samples[((i % n) + n) % n];
  }

  private build() {
    // 1. dense polyline through the control points
    const dense: [number, number, number][] = [];
    const n = CONTROL.length;
    for (let i = 0; i < n; i++) {
      const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i], p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
      for (let k = 0; k < 60; k++) {
        const t = k / 60;
        dense.push([catmull(p0[0], p1[0], p2[0], p3[0], t), catmull(p0[1], p1[1], p2[1], p3[1], t), catmull(p0[2], p1[2], p2[2], p3[2], t)]);
      }
    }
    // 2. resample at constant arc length
    const cum = [0];
    for (let i = 1; i <= dense.length; i++) {
      const a = dense[i - 1], b = dense[i % dense.length];
      cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[2] - a[2]));
    }
    const total = cum[cum.length - 1];
    const count = Math.round(total / STEP);
    const step = total / count;
    this.length = total;
    const pts: [number, number, number][] = [];
    let j = 0;
    for (let i = 0; i < count; i++) {
      const s = i * step;
      while (cum[j + 1] < s) j++;
      const t = (s - cum[j]) / (cum[j + 1] - cum[j]);
      const a = dense[j], b = dense[(j + 1) % dense.length];
      pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
    }
    // smooth heights so crests and dips are gentle
    for (let pass = 0; pass < 30; pass++) {
      const ys = pts.map((p) => p[1]);
      for (let i = 0; i < count; i++) pts[i][1] = (ys[(i - 1 + count) % count] + ys[i] * 2 + ys[(i + 1) % count]) / 4;
    }
    // 3. frames
    for (let i = 0; i < count; i++) {
      const a = pts[(i - 1 + count) % count], b = pts[(i + 1) % count];
      let tx = b[0] - a[0], tz = b[2] - a[2];
      const l = Math.hypot(tx, tz);
      tx /= l; tz /= l;
      const f = (i * step) / total;
      const wet = wetnessAtFraction(f);
      this.samples.push({
        x: pts[i][0], y: pts[i][1], z: pts[i][2], tx, tz, rx: -tz, rz: tx, s: i * step, k: 0, bank: 0, wet,
        line: 0, vmax: 40, grip: 1 - wet * 0.22,
      });
    }
    const S = this.samples;
    for (let i = 0; i < count; i++) {
      const a = S[(i - 3 + count) % count], b = S[(i + 3) % count], c = S[i];
      const dtx = (b.tx - a.tx) / (6 * step), dtz = (b.tz - a.tz) / (6 * step);
      c.k = dtx * c.rx + dtz * c.rz;
    }
    // bank: inside of corners slightly lower
    const banks = S.map((s) => clamp(-s.k * 2.2, -0.06, 0.06));
    for (let i = 0; i < count; i++) {
      let acc = 0;
      for (let d = -8; d <= 8; d++) acc += banks[(i + d + count) % count];
      S[i].bank = acc / 17;
    }
    this.computeRacingLine(step);
    for (let i = 0; i < count; i++) {
      const s = S[i];
      const key = this.key(s.x, s.z);
      let arr = this.hash.get(key);
      if (!arr) this.hash.set(key, (arr = []));
      arr.push(i);
    }
  }

  private computeRacingLine(step: number) {
    const S = this.samples, n = S.length;
    const lim = HALF_WIDTH - 1.7;
    const off = new Float64Array(n);
    // Iteratively pull each point toward the midpoint of its neighbours: the
    // classic "elastic band" minimum-curvature approximation.
    for (const span of [24, 12, 6, 3]) {
      for (let it = 0; it < 120; it++) {
        for (let i = 0; i < n; i++) {
          const a = S[(i - span + n) % n], b = S[(i + span) % n], c = S[i];
          const ao = off[(i - span + n) % n], bo = off[(i + span) % n];
          const mx = (a.x + a.rx * ao + b.x + b.rx * bo) / 2;
          const mz = (a.z + a.rz * ao + b.z + b.rz * bo) / 2;
          const target = (mx - c.x) * c.rx + (mz - c.z) * c.rz;
          off[i] = clamp(off[i] + (target - off[i]) * 0.5, -lim, lim);
        }
      }
    }
    for (let i = 0; i < n; i++) S[i].line = off[i];
    // curvature of the racing line itself
    const kl = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const a = S[(i - 4 + n) % n], b = S[i], c = S[(i + 4) % n];
      const ax = a.x + a.rx * a.line, az = a.z + a.rz * a.line;
      const bx = b.x + b.rx * b.line, bz = b.z + b.rz * b.line;
      const cx = c.x + c.rx * c.line, cz = c.z + c.rz * c.line;
      const area2 = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
      const d = Math.hypot(bx - ax, bz - az) * Math.hypot(cx - bx, cz - bz) * Math.hypot(cx - ax, cz - az);
      kl[i] = Math.abs((2 * area2) / (d || 1));
    }
    // speed profile: lateral grip limit, then backward braking pass
    const G = 9.81;
    const v = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let kk = 0;
      for (let d = -3; d <= 3; d++) kk = Math.max(kk, kl[(i + d + n) % n]);
      v[i] = Math.min(58, Math.sqrt((0.88 * S[i].grip * G) / Math.max(kk, 1e-4)));
    }
    for (let rep = 0; rep < 2; rep++)
      for (let i = n - 1; i >= 0; i--) {
        const nx = v[(i + 1) % n];
        const brake = 6.2 * S[i].grip;
        v[i] = Math.min(v[i], Math.sqrt(nx * nx + 2 * brake * step));
      }
    for (let i = 0; i < n; i++) S[i].vmax = v[i];
  }

  private key(x: number, z: number) {
    return (Math.floor(x / this.cell) + 1000) * 10000 + (Math.floor(z / this.cell) + 1000);
  }

  /** Nearest sample index in a radius (for terrain building / scenery). Returns -1 if none. */
  nearest(x: number, z: number, radiusCells = 3): { i: number; d2: number } {
    const cx = Math.floor(x / this.cell), cz = Math.floor(z / this.cell);
    let best = -1, bd = Infinity;
    for (let dx = -radiusCells; dx <= radiusCells; dx++)
      for (let dz = -radiusCells; dz <= radiusCells; dz++) {
        const arr = this.hash.get((cx + dx + 1000) * 10000 + (cz + dz + 1000));
        if (!arr) continue;
        for (const i of arr) {
          const s = this.samples[i];
          const d = (s.x - x) ** 2 + (s.z - z) ** 2;
          if (d < bd) { bd = d; best = i; }
        }
      }
    return { i: best, d2: bd };
  }

  /**
   * Project a point onto the centreline. Searches around `hint` when given
   * (cars), otherwise uses the spatial hash.
   */
  localize(x: number, z: number, hint = -1) {
    const n = this.samples.length;
    let best = -1, bd = Infinity;
    if (hint >= 0) {
      for (let d = -14; d <= 14; d++) {
        const i = (hint + d + n) % n;
        const s = this.samples[i];
        const dd = (s.x - x) ** 2 + (s.z - z) ** 2;
        if (dd < bd) { bd = dd; best = i; }
      }
    }
    if (best < 0 || bd > 30 * 30) {
      const r = this.nearest(x, z, 4);
      if (r.i >= 0) { best = r.i; bd = r.d2; }
      else {
        for (let i = 0; i < n; i++) {
          const s = this.samples[i];
          const dd = (s.x - x) ** 2 + (s.z - z) ** 2;
          if (dd < bd) { bd = dd; best = i; }
        }
      }
    }
    const s = this.samples[best];
    let along = (x - s.x) * s.tx + (z - s.z) * s.tz;
    let i0 = best;
    if (along < 0) i0 = (best - 1 + n) % n;
    const a = this.samples[i0], b = this.samples[(i0 + 1) % n];
    const segLen = this.length / n;
    along = (x - a.x) * a.tx + (z - a.z) * a.tz;
    const frac = clamp(along / segLen, 0, 1);
    const cx = a.x + (b.x - a.x) * frac, cz = a.z + (b.z - a.z) * frac;
    const rx = a.rx + (b.rx - a.rx) * frac, rz = a.rz + (b.rz - a.rz) * frac;
    const lat = (x - cx) * rx + (z - cz) * rz;
    const cy = a.y + (b.y - a.y) * frac;
    const bank = a.bank + (b.bank - a.bank) * frac;
    return {
      idx: i0, frac, lat, cy, bank,
      wet: a.wet + (b.wet - a.wet) * frac,
      grip: a.grip + (b.grip - a.grip) * frac,
      tx: a.tx, tz: a.tz, rx, rz,
    };
  }

  /** Road surface height at lateral offset (tarmac banked; verges fall off). */
  surfaceY(cy: number, bank: number, lat: number) {
    const a = Math.abs(lat);
    let y = cy + bank * clamp(lat, -HALF_WIDTH, HALF_WIDTH);
    if (a > HALF_WIDTH) y -= (a - HALF_WIDTH) * 0.06;
    return y;
  }
}

/** Forest canopy light: 1 = open sun, low = deep shade. Dappled with noise. */
export function sunlightAt(x: number, z: number) {
  // ridge along the north (start straight) is open; the rest is forest
  const open = smoothstep(-300, -380, z) * 0.7;
  const dapple = fbm(x * 0.03 + 7, z * 0.03 - 3, 3);
  const gaps = smoothstep(0.55, 0.7, dapple);
  return clamp(0.32 + open + gaps * 0.6, 0, 1);
}
