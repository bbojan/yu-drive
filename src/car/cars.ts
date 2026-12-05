import * as pc from 'playcanvas';
import { MeshBuilder } from '../render/meshBuilder';

// Vertex-colour alpha flags understood by carFS:
const PAINT = 1.0, GLASS = 0.25, LAMP = 0.5, TRIM = 0.0;

export interface CarSpec {
  id: string;
  name: string;        // nickname-style display name (no trademarks / logos)
  origin: string;
  blurb: string;
  drive: 'FWD' | 'RWD';
  mass: number;        // kg incl. driver
  power: number;       // peak kW (Vodno rally trim)
  redline: number;
  idle: number;
  gears: number[];
  final: number;
  wheelR: number;
  drag: number;        // F = drag * v^2
  wheelbase: number;
  track: number;       // wheel track width
  cgFront: number;     // static weight fraction on the front axle
  cgHeight: number;
  grip: number;        // tyre grip multiplier
  steerMax: number;    // rad
  roll: number;        // visual body roll softness
  cylinders: number;
  colors: [number, number, number][];
  shape: Shape;
}

type Station = [number, number, number, number]; // z, bottom y, top y, half width

interface Lamp { kind: 'round' | 'rect'; x: number; y: number; z: number; w: number; h: number }

export interface Shape {
  L: number; W: number;
  n: number;            // body cross-section superellipse exponent (2 = round, 8 = boxy)
  ghN: number;          // greenhouse roundness
  body: Station[];      // rear -> front
  gh: Station[];        // greenhouse rear -> front (first/last are the glass bases)
  pillars: [number, number][];
  axle: number;         // z of the wheelbase centre
  head: Lamp;           // right-hand headlamp (mirrored)
  tail: Lamp;           // right-hand tail lamp (mirrored)
  grille: 'none' | 'slats' | 'band' | 'r4';
  bumpers: 'chrome' | 'black' | 'grey';
  bumperY: number;
  plateY: number;       // rear plate height
  extras?: ('spoiler' | 'louvres' | 'mustache')[];
}

export const CARS: CarSpec[] = [
  {
    id: 'fica', name: 'FIĆA 750', origin: 'Kragujevac', blurb: 'Rear engine, light nose. The tail wants to overtake you.',
    drive: 'RWD', mass: 640, power: 40, redline: 7000, idle: 900, gears: [3.25, 2.07, 1.37, 0.96], final: 4.6, wheelR: 0.27,
    drag: 0.55, wheelbase: 2.0, track: 1.15, cgFront: 0.37, cgHeight: 0.5, grip: 1.0, steerMax: 0.62, roll: 1.1, cylinders: 2,
    colors: [[0.85, 0.82, 0.68], [0.55, 0.75, 0.85], [0.75, 0.15, 0.12], [0.3, 0.45, 0.3]],
    shape: { L: 3.21, W: 1.38, n: 2.6, ghN: 2.2, axle: -0.05,
      body: [[-1.6, 0.34, 0.66, 0.5], [-1.54, 0.28, 0.8, 0.62], [-1.35, 0.25, 0.86, 0.68], [-0.9, 0.24, 0.88, 0.69], [0, 0.24, 0.87, 0.69], [0.8, 0.25, 0.84, 0.69], [1.25, 0.26, 0.79, 0.67], [1.48, 0.3, 0.7, 0.61], [1.6, 0.36, 0.58, 0.5]],
      gh: [[-1.22, 0.86, 0.87, 0.6], [-0.95, 0.87, 1.3, 0.56], [-0.75, 0.87, 1.38, 0.55], [0.05, 0.86, 1.38, 0.55], [0.3, 0.86, 1.28, 0.56], [0.58, 0.84, 0.85, 0.62]],
      pillars: [[-0.4, -0.32]],
      head: { kind: 'round', x: 0.47, y: 0.64, z: 1.44, w: 0.085, h: 0.085 }, tail: { kind: 'rect', x: 0.5, y: 0.62, z: -1.57, w: 0.08, h: 0.15 },
      grille: 'none', bumpers: 'chrome', bumperY: 0.36, plateY: 0.5, extras: ['louvres', 'mustache'] },
  },
  {
    id: 'yugo45', name: 'JUGO 45', origin: 'Kragujevac', blurb: 'Light and nimble. Front-wheel drive, eager to turn in.',
    drive: 'FWD', mass: 800, power: 52, redline: 6600, idle: 850, gears: [3.5, 2.2, 1.45, 1.0], final: 4.1, wheelR: 0.28,
    drag: 0.5, wheelbase: 2.15, track: 1.3, cgFront: 0.6, cgHeight: 0.52, grip: 1.02, steerMax: 0.6, roll: 0.9, cylinders: 4,
    colors: [[0.95, 0.95, 0.92], [0.85, 0.65, 0.1], [0.2, 0.3, 0.6], [0.6, 0.12, 0.1]],
    shape: { L: 3.49, W: 1.55, n: 6, ghN: 5, axle: 0.05,
      body: [[-1.745, 0.3, 0.93, 0.74], [-1.7, 0.27, 0.955, 0.765], [-1.3, 0.26, 0.95, 0.775], [0, 0.26, 0.9, 0.775], [1.1, 0.27, 0.84, 0.775], [1.6, 0.29, 0.79, 0.765], [1.745, 0.31, 0.75, 0.74]],
      gh: [[-1.66, 0.95, 0.96, 0.72], [-1.55, 0.95, 1.36, 0.64], [-1.4, 0.95, 1.38, 0.63], [0, 0.91, 1.39, 0.63], [0.15, 0.9, 1.37, 0.64], [0.8, 0.85, 0.86, 0.73]],
      pillars: [[-1.45, -1.32], [-0.3, -0.22]],
      head: { kind: 'rect', x: 0.5, y: 0.62, z: 1.75, w: 0.36, h: 0.15 }, tail: { kind: 'rect', x: 0.55, y: 0.74, z: -1.75, w: 0.3, h: 0.16 },
      grille: 'slats', bumpers: 'black', bumperY: 0.38, plateY: 0.56 },
  },
  {
    id: 'koral', name: 'KORAL 65', origin: 'Kragujevac', blurb: 'The hot one. Five gears and a bad attitude.',
    drive: 'FWD', mass: 830, power: 63, redline: 6900, idle: 900, gears: [3.5, 2.2, 1.5, 1.12, 0.9], final: 3.9, wheelR: 0.28,
    drag: 0.5, wheelbase: 2.15, track: 1.32, cgFront: 0.6, cgHeight: 0.5, grip: 1.04, steerMax: 0.6, roll: 0.8, cylinders: 4,
    colors: [[0.75, 0.08, 0.08], [0.1, 0.1, 0.12], [0.95, 0.95, 0.95], [0.2, 0.45, 0.8]],
    shape: { L: 3.49, W: 1.56, n: 6, ghN: 5, axle: 0.05,
      body: [[-1.745, 0.28, 0.93, 0.745], [-1.7, 0.25, 0.955, 0.77], [-1.3, 0.24, 0.95, 0.78], [0, 0.24, 0.9, 0.78], [1.1, 0.25, 0.84, 0.78], [1.6, 0.26, 0.79, 0.77], [1.745, 0.28, 0.75, 0.745]],
      gh: [[-1.66, 0.95, 0.96, 0.72], [-1.55, 0.95, 1.35, 0.64], [-1.4, 0.95, 1.37, 0.63], [0, 0.91, 1.38, 0.63], [0.15, 0.9, 1.36, 0.64], [0.8, 0.85, 0.86, 0.73]],
      pillars: [[-1.45, -1.32], [-0.3, -0.22]],
      head: { kind: 'rect', x: 0.5, y: 0.6, z: 1.75, w: 0.36, h: 0.15 }, tail: { kind: 'rect', x: 0.55, y: 0.74, z: -1.75, w: 0.3, h: 0.16 },
      grille: 'slats', bumpers: 'black', bumperY: 0.35, plateY: 0.56, extras: ['spoiler'] },
  },
  {
    id: 'stojadin', name: 'STOJADIN 101', origin: 'Kragujevac', blurb: 'Heavier, planted and honest. Understeers when pushed.',
    drive: 'FWD', mass: 900, power: 57, redline: 6300, idle: 800, gears: [3.58, 2.38, 1.56, 1.04], final: 4.08, wheelR: 0.28,
    drag: 0.52, wheelbase: 2.45, track: 1.33, cgFront: 0.62, cgHeight: 0.54, grip: 1.0, steerMax: 0.55, roll: 1.0, cylinders: 4,
    colors: [[0.9, 0.88, 0.8], [0.45, 0.6, 0.35], [0.7, 0.35, 0.1], [0.25, 0.35, 0.55]],
    shape: { L: 3.83, W: 1.59, n: 5, ghN: 4, axle: 0.05,
      body: [[-1.915, 0.32, 0.86, 0.76], [-1.86, 0.28, 0.9, 0.785], [-1.4, 0.27, 0.92, 0.795], [0, 0.27, 0.91, 0.795], [1.25, 0.28, 0.85, 0.795], [1.78, 0.3, 0.79, 0.78], [1.915, 0.33, 0.74, 0.75]],
      gh: [[-1.8, 0.9, 0.91, 0.74], [-1.0, 0.91, 1.32, 0.66], [-0.75, 0.91, 1.37, 0.655], [0.1, 0.9, 1.38, 0.655], [0.28, 0.89, 1.35, 0.66], [0.95, 0.85, 0.86, 0.74]],
      pillars: [[-0.4, -0.32]],
      head: { kind: 'rect', x: 0.56, y: 0.62, z: 1.915, w: 0.3, h: 0.16 }, tail: { kind: 'rect', x: 0.56, y: 0.7, z: -1.915, w: 0.3, h: 0.12 },
      grille: 'slats', bumpers: 'chrome', bumperY: 0.4, plateY: 0.55 },
  },
  {
    id: 'osmica', name: '128 LIMUZINA', origin: 'Kragujevac', blurb: 'Three-box saloon. Long trunk, calm on the brakes.',
    drive: 'FWD', mass: 880, power: 57, redline: 6300, idle: 800, gears: [3.58, 2.38, 1.56, 1.04], final: 4.08, wheelR: 0.28,
    drag: 0.5, wheelbase: 2.45, track: 1.33, cgFront: 0.6, cgHeight: 0.54, grip: 1.0, steerMax: 0.55, roll: 1.0, cylinders: 4,
    colors: [[0.85, 0.8, 0.55], [0.3, 0.3, 0.32], [0.55, 0.15, 0.15], [0.9, 0.9, 0.9]],
    shape: { L: 3.86, W: 1.59, n: 5, ghN: 4, axle: 0.05,
      body: [[-1.93, 0.34, 0.9, 0.76], [-1.88, 0.29, 0.93, 0.785], [-1.4, 0.27, 0.93, 0.795], [0, 0.27, 0.91, 0.795], [1.25, 0.28, 0.85, 0.795], [1.78, 0.3, 0.79, 0.78], [1.93, 0.33, 0.74, 0.75]],
      gh: [[-1.08, 0.92, 0.93, 0.74], [-0.78, 0.92, 1.36, 0.66], [-0.6, 0.92, 1.38, 0.655], [0.12, 0.9, 1.38, 0.655], [0.3, 0.89, 1.35, 0.66], [0.95, 0.85, 0.86, 0.74]],
      pillars: [[-0.35, -0.27]],
      head: { kind: 'rect', x: 0.55, y: 0.62, z: 1.93, w: 0.32, h: 0.15 }, tail: { kind: 'rect', x: 0.55, y: 0.74, z: -1.93, w: 0.34, h: 0.13 },
      grille: 'slats', bumpers: 'chrome', bumperY: 0.4, plateY: 0.6 },
  },
  {
    id: 'golf', name: 'GOLFIĆ', origin: 'Sarajevo', blurb: 'Boxy, light, quick. The fastest car in the field.',
    drive: 'FWD', mass: 800, power: 72, redline: 7000, idle: 900, gears: [3.45, 2.12, 1.44, 1.13, 0.91], final: 3.9, wheelR: 0.28,
    drag: 0.48, wheelbase: 2.4, track: 1.39, cgFront: 0.61, cgHeight: 0.5, grip: 1.05, steerMax: 0.58, roll: 0.75, cylinders: 4,
    colors: [[0.9, 0.9, 0.9], [0.1, 0.1, 0.1], [0.8, 0.1, 0.1], [0.15, 0.4, 0.2]],
    shape: { L: 3.7, W: 1.61, n: 8, ghN: 7, axle: 0.03,
      body: [[-1.85, 0.32, 0.9, 0.77], [-1.8, 0.28, 0.93, 0.795], [-1.4, 0.27, 0.93, 0.805], [0, 0.27, 0.91, 0.805], [1.2, 0.28, 0.87, 0.805], [1.75, 0.3, 0.84, 0.795], [1.85, 0.32, 0.82, 0.77]],
      gh: [[-1.78, 0.93, 0.94, 0.74], [-1.62, 0.93, 1.37, 0.665], [-1.5, 0.93, 1.39, 0.66], [0.1, 0.91, 1.39, 0.66], [0.25, 0.9, 1.37, 0.665], [0.82, 0.87, 0.88, 0.75]],
      pillars: [[-1.42, -1.08], [-0.3, -0.22]],
      head: { kind: 'round', x: 0.56, y: 0.66, z: 1.855, w: 0.09, h: 0.09 }, tail: { kind: 'rect', x: 0.62, y: 0.74, z: -1.85, w: 0.2, h: 0.2 },
      grille: 'band', bumpers: 'chrome', bumperY: 0.4, plateY: 0.56 },
  },
  {
    id: 'katrca', name: 'KATRCA R4', origin: 'Novo Mesto', blurb: 'Soft and floaty. Leans like a sailboat, never gives up.',
    drive: 'FWD', mass: 720, power: 43, redline: 6000, idle: 800, gears: [3.8, 2.3, 1.48, 1.03], final: 4.1, wheelR: 0.28,
    drag: 0.6, wheelbase: 2.45, track: 1.25, cgFront: 0.58, cgHeight: 0.6, grip: 0.97, steerMax: 0.6, roll: 2.2, cylinders: 4,
    colors: [[0.95, 0.95, 0.9], [0.4, 0.6, 0.85], [0.95, 0.75, 0.15], [0.35, 0.5, 0.3]],
    shape: { L: 3.66, W: 1.49, n: 7, ghN: 6, axle: 0.0,
      body: [[-1.83, 0.34, 0.98, 0.71], [-1.8, 0.3, 1.0, 0.735], [-1.4, 0.3, 1.0, 0.745], [0, 0.3, 0.98, 0.745], [1.0, 0.31, 0.93, 0.745], [1.62, 0.33, 0.86, 0.72], [1.83, 0.36, 0.8, 0.66]],
      gh: [[-1.8, 1.0, 1.01, 0.7], [-1.77, 1.0, 1.53, 0.64], [-1.6, 1.0, 1.55, 0.635], [0.32, 0.98, 1.55, 0.635], [0.42, 0.97, 1.52, 0.64], [0.85, 0.93, 0.94, 0.7]],
      pillars: [[-1.35, -1.25], [-0.45, -0.37]],
      head: { kind: 'round', x: 0.48, y: 0.7, z: 1.83, w: 0.085, h: 0.085 }, tail: { kind: 'rect', x: 0.6, y: 0.74, z: -1.83, w: 0.12, h: 0.2 },
      grille: 'r4', bumpers: 'grey', bumperY: 0.42, plateY: 0.6 },
  },
  {
    id: 'florida', name: 'FLORIDA', origin: 'Kragujevac', blurb: 'Biggest car here, most power. Heavy in the hairpins.',
    drive: 'FWD', mass: 990, power: 75, redline: 6200, idle: 800, gears: [3.9, 2.16, 1.48, 1.12, 0.92], final: 3.7, wheelR: 0.29,
    drag: 0.47, wheelbase: 2.5, track: 1.42, cgFront: 0.62, cgHeight: 0.55, grip: 1.02, steerMax: 0.52, roll: 0.9, cylinders: 4,
    colors: [[0.6, 0.62, 0.66], [0.15, 0.2, 0.35], [0.6, 0.1, 0.12], [0.9, 0.9, 0.88]],
    shape: { L: 4.18, W: 1.69, n: 6, ghN: 5, axle: 0.05,
      body: [[-2.09, 0.33, 0.94, 0.8], [-2.04, 0.29, 0.97, 0.83], [-1.5, 0.28, 0.96, 0.845], [0, 0.28, 0.92, 0.845], [1.3, 0.29, 0.85, 0.845], [1.95, 0.31, 0.78, 0.83], [2.09, 0.33, 0.73, 0.8]],
      gh: [[-2.0, 0.97, 0.98, 0.78], [-1.55, 0.97, 1.38, 0.7], [-1.35, 0.96, 1.42, 0.695], [0.25, 0.91, 1.42, 0.695], [0.4, 0.9, 1.39, 0.7], [1.05, 0.84, 0.85, 0.79]],
      pillars: [[-1.3, -1.15], [-0.25, -0.17]],
      head: { kind: 'rect', x: 0.55, y: 0.63, z: 2.09, w: 0.42, h: 0.13 }, tail: { kind: 'rect', x: 0.55, y: 0.76, z: -2.09, w: 0.42, h: 0.14 },
      grille: 'slats', bumpers: 'black', bumperY: 0.4, plateY: 0.6 },
  },
];

// ------------------------------------------------------------------ geometry

const catmull = (a: number, b: number, c: number, d: number, t: number) =>
  0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);

/** Densify stations: z linear, other channels Catmull-Rom for smooth curvature. */
function densify(st: Station[], sub: number): Station[] {
  const out: Station[] = [];
  for (let i = 0; i < st.length - 1; i++) {
    const a = st[Math.max(i - 1, 0)], b = st[i], c = st[i + 1], d = st[Math.min(i + 2, st.length - 1)];
    for (let k = 0; k < sub; k++) {
      const t = k / sub;
      out.push([b[0] + (c[0] - b[0]) * t, catmull(a[1], b[1], c[1], d[1], t), catmull(a[2], b[2], c[2], d[2], t), catmull(a[3], b[3], c[3], d[3], t)]);
    }
  }
  out.push(st[st.length - 1]);
  return out;
}

const se = (v: number, n: number) => Math.sign(v) * Math.pow(Math.abs(v), 2 / n);

/** Half-width of the lower body at z (for placing wheels, arches, mirrors). */
function bodyAt(shape: Shape, z: number): Station {
  const st = shape.body;
  if (z <= st[0][0]) return st[0];
  for (let i = 0; i < st.length - 1; i++) {
    const a = st[i], b = st[i + 1];
    if (z <= b[0]) {
      const t = (z - a[0]) / (b[0] - a[0]);
      return [z, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
    }
  }
  return st[st.length - 1];
}

/** Smooth-shaded closed loft of superellipse rings, with flat end caps. */
function loftBody(mb: MeshBuilder, shape: Shape) {
  const rings = densify(shape.body, 4);
  const K = 24;
  const base = mb.vertexCount;
  const ringPts: number[][][] = [];
  for (const [z, yb, yt, hw] of rings) {
    const yc = (yb + yt) / 2, hh = (yt - yb) / 2;
    const pts: number[][] = [];
    for (let k = 0; k < K; k++) {
      const th = -Math.PI / 2 + (k / K) * Math.PI * 2;
      const c = Math.cos(th), s = Math.sin(th);
      let x = hw * se(c, shape.n);
      const y = yc + hh * se(s, shape.n);
      x *= 1 - 0.06 * Math.max(0, s); // tumblehome
      pts.push([x, y, z]);
    }
    ringPts.push(pts);
  }
  // accumulate smooth normals
  const R = ringPts.length;
  const nrm = ringPts.map((r) => r.map(() => [0, 0, 0]));
  const addN = (ri: number, k: number, n: number[]) => { const t = nrm[ri][k]; t[0] += n[0]; t[1] += n[1]; t[2] += n[2]; };
  for (let r = 0; r < R - 1; r++)
    for (let k = 0; k < K; k++) {
      const a = ringPts[r][k], b = ringPts[r][(k + 1) % K], c = ringPts[r + 1][(k + 1) % K];
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      for (const [ri, kk] of [[r, k], [r, (k + 1) % K], [r + 1, k], [r + 1, (k + 1) % K]]) addN(ri, kk, n);
    }
  for (let r = 0; r < R; r++)
    for (let k = 0; k < K; k++) {
      const p = ringPts[r][k];
      let n = nrm[r][k];
      const l = Math.hypot(n[0], n[1], n[2]) || 1;
      n = n.map((v) => v / l);
      // under-tray and sills darker
      const shade = p[1] < ringPts[r][0][1] + 0.06 ? 0.25 : 1;
      mb.v(p[0], p[1], p[2], n[0], n[1], n[2], 0, 0, shade, shade, shade, PAINT);
    }
  for (let r = 0; r < R - 1; r++)
    for (let k = 0; k < K; k++) {
      const a = base + r * K + k, b = base + r * K + ((k + 1) % K);
      const c = base + (r + 1) * K + ((k + 1) % K), d = base + (r + 1) * K + k;
      // counter-clockwise seen from outside
      mb.tri(a, b, c);
      mb.tri(a, c, d);
    }
  // end caps (flat)
  for (const [ri, dir] of [[0, -1], [R - 1, 1]] as const) {
    const ring = ringPts[ri];
    const cy = ring.reduce((s, p) => s + p[1], 0) / K;
    const z = ring[0][2];
    const cb = mb.vertexCount;
    mb.v(0, cy, z, 0, 0, dir, 0, 0, 1, 1, 1, PAINT);
    for (const p of ring) mb.v(p[0], p[1], p[2], 0, 0, dir, 0, 0, 1, 1, 1, PAINT);
    for (let k = 0; k < K; k++) {
      const a = cb + 1 + k, b = cb + 1 + ((k + 1) % K);
      if (dir > 0) mb.tri(cb, a, b); else mb.tri(cb, b, a);
    }
  }
}

/** Faceted greenhouse: glass panes, painted roof and pillars (own vertices per face). */
function greenhouse(mb: MeshBuilder, shape: Shape) {
  // insert stations at pillar edges so pillars become separate faces
  let st = shape.gh.slice();
  const interp = (z: number): Station => {
    for (let i = 0; i < st.length - 1; i++) {
      const a = st[i], b = st[i + 1];
      if (z >= a[0] && z <= b[0]) {
        const t = (z - a[0]) / (b[0] - a[0]);
        return [z, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
      }
    }
    return st[0];
  };
  for (const [z0, z1] of shape.pillars) st.push(interp(z0), interp(z1));
  st = st.sort((a, b) => a[0] - b[0]);
  const isPillar = (za: number, zb: number) => shape.pillars.some(([p0, p1]) => za >= p0 - 1e-4 && zb <= p1 + 1e-4);
  const K = 10;
  const ring = (s: Station) => {
    const pts: number[][] = [];
    for (let k = 0; k <= K; k++) {
      const th = (k / K) * Math.PI; // right belt -> roof -> left belt
      const x = s[3] * se(Math.cos(th), shape.ghN);
      const y = s[1] + (s[2] - s[1]) * se(Math.sin(th), shape.ghN);
      pts.push([x, y, s[0]]);
    }
    return pts;
  };
  const rings = st.map(ring);
  const glass = [0.13, 0.16, 0.2];
  const white = [1, 1, 1];
  const last = rings.length - 2;
  for (let r = 0; r < rings.length - 1; r++)
    for (let k = 0; k < K; k++) {
      const a = rings[r][k], b = rings[r][k + 1], c = rings[r + 1][k + 1], d = rings[r + 1][k];
      if (Math.abs(a[2] - d[2]) < 1e-5) continue;
      const roofBand = k >= 3 && k <= K - 4;
      const endSeg = r === 0 || r === last; // windscreen / rear glass
      const sidePillar = isPillar(a[2], d[2]) && !roofBand;
      // A/C posts: outermost strips of the windscreen & rear glass
      const post = endSeg && (k === 2 || k === K - 3);
      let paint = sidePillar || post || (roofBand && !endSeg);
      // the drip rail line between side glass and roof
      if (!endSeg && (k === 2 || k === K - 3)) paint = true;
      const flag = paint ? PAINT : GLASS;
      const col = paint ? white : glass;
      // ensure outward facing: compare with radial direction from centre
      const cx = (a[0] + c[0]) / 2, cy = (a[1] + c[1]) / 2 - (st[r][1] + 0.1);
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const outward = n[0] * cx + n[1] * cy + n[2] * (r === 0 ? -1 : r === last ? 1 : 0) > 0;
      const q = outward ? [a, b, c, d] : [d, c, b, a];
      mb.flatQuad(q, [[0, 0], [1, 0], [1, 1], [0, 1]], col, flag);
    }
}

function disc(mb: MeshBuilder, cx: number, cy: number, cz: number, r: number, axis: 'x' | 'z', dir: number, color: number[], flag: number, seg = 12, start = 0, end = Math.PI * 2) {
  const base = mb.vertexCount;
  const n = axis === 'x' ? [dir, 0, 0] : [0, 0, dir];
  mb.v(cx, cy, cz, n[0], n[1], n[2], 0, 0, color[0], color[1], color[2], flag);
  for (let i = 0; i <= seg; i++) {
    const a = start + ((end - start) * i) / seg;
    const u = Math.cos(a) * r, v = Math.sin(a) * r;
    if (axis === 'x') mb.v(cx, cy + v, cz + u, n[0], n[1], n[2], 0, 0, color[0], color[1], color[2], flag);
    else mb.v(cx + u, cy + v, cz, n[0], n[1], n[2], 0, 0, color[0], color[1], color[2], flag);
  }
  for (let i = 0; i < seg; i++) {
    const a = base + 1 + i, b = base + 2 + i;
    // CCW when looking against the normal
    const flip = axis === 'x' ? dir < 0 : dir > 0;
    if (flip) mb.tri(base, a, b); else mb.tri(base, b, a);
  }
}

export interface CarBuild {
  mesh: pc.Mesh;
  wheelX: number;
  wheelZ: [number, number];
  plateRear: { y: number; z: number };
  plateFront: { y: number; z: number };
}

export function buildCarMesh(device: pc.GraphicsDevice, spec: CarSpec): CarBuild {
  const s = spec.shape;
  const mb = new MeshBuilder();
  loftBody(mb, s);
  greenhouse(mb, s);
  const front = s.body[s.body.length - 1], rear = s.body[0];
  const zf = front[0], zr = rear[0];
  const chrome = [0.82, 0.83, 0.86], black = [0.07, 0.07, 0.08], grey = [0.45, 0.46, 0.48];
  const bumperCol = s.bumpers === 'chrome' ? chrome : s.bumpers === 'black' ? black : grey;

  // bumpers: main bar + wrap-around ends
  const bw = Math.max(front[3], rear[3]) * 2 + 0.06;
  const bh = s.bumpers === 'black' ? 0.16 : 0.09;
  for (const [z, dir] of [[zf, 1], [zr, -1]] as const) {
    mb.box(0, s.bumperY, z + dir * 0.05, bw, bh, 0.1, bumperCol, TRIM);
    for (const side of [-1, 1]) mb.box(side * (bw / 2 - 0.03), s.bumperY, z - dir * 0.08, 0.06, bh, 0.26, bumperCol, TRIM);
  }

  // headlamps
  const h = s.head;
  for (const side of [-1, 1]) {
    const x = side * h.x;
    if (h.kind === 'round') {
      disc(mb, x, h.y, h.z + 0.012, h.w + 0.02, 'z', 1, chrome, TRIM, 14);
      disc(mb, x, h.y, h.z + 0.022, h.w, 'z', 1, [1.0, 0.97, 0.85], TRIM, 14);
    } else {
      mb.box(x, h.y, h.z, h.w + 0.03, h.h + 0.03, 0.03, black, TRIM);
      mb.box(x, h.y, h.z + 0.012, h.w, h.h, 0.03, [1.0, 0.97, 0.86], TRIM);
    }
    // indicators
    mb.box(side * (h.x + (h.kind === 'round' ? 0.13 : h.w / 2 + 0.06)), h.y - (h.kind === 'round' ? 0.02 : 0), h.z, 0.08, 0.06, 0.03, [1.0, 0.6, 0.15], TRIM);
    // tail lamps (glow when braking via LAMP flag)
    const t = s.tail;
    mb.box(side * t.x, t.y, t.z - 0.008, t.w + 0.02, t.h + 0.02, 0.03, black, TRIM);
    mb.box(side * t.x, t.y, t.z - 0.02, t.w, t.h, 0.03, [0.85, 0.08, 0.06], LAMP);
    mb.box(side * (t.x - t.w / 2 + 0.03), t.y - t.h * 0.25, t.z - 0.025, 0.05, t.h * 0.4, 0.02, [0.95, 0.95, 0.95], TRIM);
  }

  // grille
  if (s.grille === 'slats' || s.grille === 'r4') {
    const gw = h.x * 2 - (h.kind === 'rect' ? h.w + 0.04 : 0.28);
    const gy = h.y, gh = s.grille === 'r4' ? 0.2 : h.h + 0.02;
    mb.box(0, gy, zf + 0.005, gw, gh, 0.03, black, TRIM);
    const slats = s.grille === 'r4' ? 6 : 3;
    for (let i = 0; i < slats; i++) mb.box(0, gy - gh / 2 + (gh * (i + 0.5)) / slats, zf + 0.02, gw, 0.018, 0.02, s.grille === 'r4' ? grey : chrome, TRIM);
  } else if (s.grille === 'band') {
    // Golf: full-width black grille band carrying the round lamps
    mb.box(0, h.y, zf + 0.004, h.x * 2 + 0.24, 0.24, 0.02, black, TRIM);
    for (let i = 0; i < 3; i++) mb.box(0, h.y - 0.06 + i * 0.06, zf + 0.016, h.x * 2 - 0.28, 0.015, 0.02, [0.18, 0.18, 0.2], TRIM);
  }
  if (s.extras?.includes('mustache')) {
    // Fića: chrome nose strip + hood crease
    mb.box(0, 0.55, zf - 0.02, 0.5, 0.03, 0.06, chrome, TRIM);
    mb.box(0, 0.6, zf - 0.08, 0.04, 0.02, 0.2, chrome, TRIM);
  }
  if (s.extras?.includes('louvres')) {
    // rear engine lid with cooling slats
    for (let i = 0; i < 5; i++) mb.box(0, 0.52 + i * 0.035, zr - 0.02, 0.55, 0.015, 0.03, black, TRIM);
  }
  if (s.extras?.includes('spoiler')) {
    const g0 = s.gh[1];
    mb.box(0, g0[2] + 0.02, g0[0] - 0.08, g0[3] * 1.7, 0.035, 0.22, [1, 1, 1], PAINT);
  }

  // mirrors at the A-pillar base
  const g = s.gh[s.gh.length - 1];
  const mz = g[0] - 0.18;
  const mw = bodyAt(s, mz)[3];
  for (const side of [-1, 1]) {
    mb.box(side * (mw + 0.07), g[1] + 0.12, mz, 0.12, 0.08, 0.06, black, TRIM);
    // door handle + side rubbing strip
    mb.box(side * (bodyAt(s, -0.35)[3] - 0.0), g[1] - 0.1, -0.4, 0.02, 0.025, 0.12, chrome, TRIM);
  }

  // wheel arches: dark half-discs on the body sides
  const wb = spec.wheelbase / 2;
  const wz: [number, number] = [s.axle + wb, s.axle - wb];
  for (const z of wz) {
    const hw = bodyAt(s, z)[3];
    for (const side of [-1, 1]) {
      disc(mb, side * (hw * 0.985 + 0.004), spec.wheelR, z, spec.wheelR + 0.07, 'x', side, black, TRIM, 12, 0, Math.PI);
    }
  }
  const axleHW = Math.min(bodyAt(s, wz[0])[3], bodyAt(s, wz[1])[3]);
  return {
    mesh: mb.build(device),
    wheelX: axleHW - 0.06,
    wheelZ: wz,
    plateRear: { y: s.plateY, z: zr - 0.035 },
    plateFront: { y: s.bumperY - (s.bumpers === 'black' ? 0.0 : 0.09), z: zf + 0.11 },
  };
}

export function buildWheelMesh(device: pc.GraphicsDevice, r: number, w: number) {
  const mb = new MeshBuilder();
  const N = 16;
  const tyre = [0.08, 0.08, 0.09];
  const rimC = [0.7, 0.71, 0.74];
  const rr = r * 0.62;
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2;
    const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
    // tread (rounded shoulders)
    const tread = i % 2 ? tyre : [0.11, 0.11, 0.12];
    mb.flatQuad([[-w / 2 + 0.02, c0 * r, s0 * r], [-w / 2 + 0.02, c1 * r, s1 * r], [w / 2 - 0.02, c1 * r, s1 * r], [w / 2 - 0.02, c0 * r, s0 * r]], [[0, 0], [1, 0], [1, 1], [0, 1]], tread, TRIM);
    for (const side of [-1, 1]) {
      const xo = (side * w) / 2, xs = side * (w / 2 - 0.02);
      const k = 0.94;
      const sh = [[xs, c0 * r, s0 * r], [xs, c1 * r, s1 * r], [xo, c1 * r * k, s1 * r * k], [xo, c0 * r * k, s0 * r * k]];
      const wall = [[xo, c0 * r * k, s0 * r * k], [xo, c1 * r * k, s1 * r * k], [xo, c1 * rr, s1 * rr], [xo, c0 * rr, s0 * rr]];
      const rim = [[xo, c0 * rr, s0 * rr], [xo, c1 * rr, s1 * rr], [xo - side * 0.03, c1 * rr * 0.55, s1 * rr * 0.55], [xo - side * 0.03, c0 * rr * 0.55, s0 * rr * 0.55]];
      for (const q of [sh, wall, rim]) {
        if (side > 0) q.reverse();
      }
      mb.flatQuad(sh, [[0, 0], [1, 0], [1, 1], [0, 1]], tyre, TRIM);
      mb.flatQuad(wall, [[0, 0], [1, 0], [1, 1], [0, 1]], [0.1, 0.1, 0.11], TRIM);
      mb.flatQuad(rim, [[0, 0], [1, 0], [1, 1], [0, 1]], i % 4 === 0 ? [0.35, 0.35, 0.37] : rimC, TRIM);
      const hub = [[xo - side * 0.03, 0, 0], [xo - side * 0.03, c0 * rr * 0.55, s0 * rr * 0.55], [xo - side * 0.03, c1 * rr * 0.55, s1 * rr * 0.55]];
      if (side > 0) hub.reverse();
      mb.flatTri(hub, [0.85, 0.86, 0.88], TRIM);
    }
  }
  // tread faces point away from the axle, side faces away from the centre plane
  mb.orientOutward(() => [0, 0, 0]);
  return mb.build(device);
}

/** Licence plate quad (faces -z). */
export function plateQuad(device: pc.GraphicsDevice, w: number, h: number) {
  const mb = new MeshBuilder();
  mb.v(w / 2, -h / 2, 0, 0, 0, -1, 0, 1, 0.5, 0.5, 0.5, 0);
  mb.v(-w / 2, -h / 2, 0, 0, 0, -1, 1, 1, 0.5, 0.5, 0.5, 0);
  mb.v(-w / 2, h / 2, 0, 0, 0, -1, 1, 0, 0.5, 0.5, 0.5, 0);
  mb.v(w / 2, h / 2, 0, 0, 0, -1, 0, 0, 0.5, 0.5, 0.5, 0);
  mb.tri(0, 1, 2);
  mb.tri(0, 2, 3);
  return mb.build(device);
}
