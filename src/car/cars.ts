import * as pc from 'playcanvas';
import { MeshBuilder } from '../render/meshBuilder';
import { BLUEPRINTS, buildHull, paintAtlas, lengthOf, bottomAt, topAt, hwAt, beltAt } from './carModel';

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

interface Lamp { kind: 'round' | 'rect'; x: number; y: number; z: number; w: number; h: number }

export interface Shape {
  L: number; W: number;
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
    colors: [[0.56, 0.74, 0.86], [0.88, 0.84, 0.7], [0.8, 0.2, 0.14], [0.55, 0.72, 0.52]],
    shape: { L: 3.21, W: 1.38, axle: -0.05,
      head: { kind: 'round', x: 0.47, y: 0.64, z: 1.44, w: 0.085, h: 0.085 }, tail: { kind: 'rect', x: 0.5, y: 0.62, z: -1.57, w: 0.08, h: 0.15 },
      grille: 'none', bumpers: 'chrome', bumperY: 0.36, plateY: 0.5, extras: ['louvres', 'mustache'] },
  },
  {
    id: 'yugo45', name: 'JUGO 45', origin: 'Kragujevac', blurb: 'Light and nimble. Front-wheel drive, eager to turn in.',
    drive: 'FWD', mass: 800, power: 52, redline: 6600, idle: 850, gears: [3.5, 2.2, 1.45, 1.0], final: 4.1, wheelR: 0.28,
    drag: 0.5, wheelbase: 2.15, track: 1.3, cgFront: 0.6, cgHeight: 0.52, grip: 1.02, steerMax: 0.6, roll: 0.9, cylinders: 4,
    colors: [[0.78, 0.09, 0.07], [0.94, 0.94, 0.9], [0.16, 0.26, 0.55], [0.86, 0.76, 0.5]],
    shape: { L: 3.49, W: 1.55, axle: 0.05,
      head: { kind: 'rect', x: 0.5, y: 0.62, z: 1.75, w: 0.36, h: 0.15 }, tail: { kind: 'rect', x: 0.55, y: 0.74, z: -1.75, w: 0.3, h: 0.16 },
      grille: 'slats', bumpers: 'black', bumperY: 0.38, plateY: 0.56 },
  },
  {
    id: 'koral', name: 'KORAL 65', origin: 'Kragujevac', blurb: 'The hot one. Five gears and a bad attitude.',
    drive: 'FWD', mass: 830, power: 63, redline: 6900, idle: 900, gears: [3.5, 2.2, 1.5, 1.12, 0.9], final: 3.9, wheelR: 0.28,
    drag: 0.5, wheelbase: 2.15, track: 1.32, cgFront: 0.6, cgHeight: 0.5, grip: 1.04, steerMax: 0.6, roll: 0.8, cylinders: 4,
    colors: [[0.93, 0.93, 0.9], [0.08, 0.08, 0.1], [0.62, 0.64, 0.68], [0.7, 0.06, 0.06]],
    shape: { L: 3.49, W: 1.56, axle: 0.05,
      head: { kind: 'rect', x: 0.5, y: 0.6, z: 1.75, w: 0.36, h: 0.15 }, tail: { kind: 'rect', x: 0.55, y: 0.74, z: -1.75, w: 0.3, h: 0.16 },
      grille: 'slats', bumpers: 'black', bumperY: 0.35, plateY: 0.56, extras: ['spoiler'] },
  },
  {
    id: 'stojadin', name: 'STOJADIN 101', origin: 'Kragujevac', blurb: 'Heavier, planted and honest. Understeers when pushed.',
    drive: 'FWD', mass: 900, power: 57, redline: 6300, idle: 800, gears: [3.58, 2.38, 1.56, 1.04], final: 4.08, wheelR: 0.28,
    drag: 0.52, wheelbase: 2.45, track: 1.33, cgFront: 0.62, cgHeight: 0.54, grip: 1.0, steerMax: 0.55, roll: 1.0, cylinders: 4,
    colors: [[0.9, 0.45, 0.08], [0.82, 0.68, 0.18], [0.42, 0.1, 0.12], [0.58, 0.76, 0.84]],
    shape: { L: 3.83, W: 1.59, axle: 0.05,
      head: { kind: 'rect', x: 0.56, y: 0.62, z: 1.915, w: 0.3, h: 0.16 }, tail: { kind: 'rect', x: 0.56, y: 0.7, z: -1.915, w: 0.3, h: 0.12 },
      grille: 'slats', bumpers: 'chrome', bumperY: 0.4, plateY: 0.55 },
  },
  {
    id: 'osmica', name: '128 LIMUZINA', origin: 'Kragujevac', blurb: 'Three-box saloon. Long trunk, calm on the brakes.',
    drive: 'FWD', mass: 880, power: 57, redline: 6300, idle: 800, gears: [3.58, 2.38, 1.56, 1.04], final: 4.08, wheelR: 0.28,
    drag: 0.5, wheelbase: 2.45, track: 1.33, cgFront: 0.6, cgHeight: 0.54, grip: 1.0, steerMax: 0.55, roll: 1.0, cylinders: 4,
    colors: [[0.86, 0.78, 0.58], [0.4, 0.26, 0.14], [0.2, 0.36, 0.24], [0.94, 0.94, 0.9]],
    shape: { L: 3.86, W: 1.59, axle: 0.05,
      head: { kind: 'rect', x: 0.55, y: 0.62, z: 1.93, w: 0.32, h: 0.15 }, tail: { kind: 'rect', x: 0.55, y: 0.74, z: -1.93, w: 0.34, h: 0.13 },
      grille: 'slats', bumpers: 'chrome', bumperY: 0.4, plateY: 0.6 },
  },
  {
    id: 'golf', name: 'GOLFIĆ', origin: 'Sarajevo', blurb: 'Boxy, light, quick. The fastest car in the field.',
    drive: 'FWD', mass: 800, power: 72, redline: 7000, idle: 900, gears: [3.45, 2.12, 1.44, 1.13, 0.91], final: 3.9, wheelR: 0.28,
    drag: 0.48, wheelbase: 2.4, track: 1.39, cgFront: 0.61, cgHeight: 0.5, grip: 1.05, steerMax: 0.58, roll: 0.75, cylinders: 4,
    colors: [[0.92, 0.74, 0.1], [0.72, 0.08, 0.06], [0.93, 0.93, 0.9], [0.32, 0.55, 0.78]],
    shape: { L: 3.7, W: 1.61, axle: 0.03,
      head: { kind: 'round', x: 0.56, y: 0.66, z: 1.855, w: 0.09, h: 0.09 }, tail: { kind: 'rect', x: 0.62, y: 0.74, z: -1.85, w: 0.2, h: 0.2 },
      grille: 'band', bumpers: 'chrome', bumperY: 0.4, plateY: 0.56 },
  },
  {
    id: 'katrca', name: 'KATRCA R4', origin: 'Novo Mesto', blurb: 'Soft and floaty. Leans like a sailboat, never gives up.',
    drive: 'FWD', mass: 720, power: 43, redline: 6000, idle: 800, gears: [3.8, 2.3, 1.48, 1.03], final: 4.1, wheelR: 0.28,
    drag: 0.6, wheelbase: 2.45, track: 1.25, cgFront: 0.58, cgHeight: 0.6, grip: 0.97, steerMax: 0.6, roll: 2.2, cylinders: 4,
    colors: [[0.3, 0.46, 0.3], [0.94, 0.94, 0.9], [0.5, 0.66, 0.84], [0.86, 0.3, 0.1]],
    shape: { L: 3.66, W: 1.49, axle: 0.0,
      head: { kind: 'round', x: 0.48, y: 0.7, z: 1.83, w: 0.085, h: 0.085 }, tail: { kind: 'rect', x: 0.6, y: 0.74, z: -1.83, w: 0.12, h: 0.2 },
      grille: 'r4', bumpers: 'grey', bumperY: 0.42, plateY: 0.6 },
  },
  {
    id: 'florida', name: 'FLORIDA', origin: 'Kragujevac', blurb: 'Biggest car here, most power. Heavy in the hairpins.',
    drive: 'FWD', mass: 990, power: 75, redline: 6200, idle: 800, gears: [3.9, 2.16, 1.48, 1.12, 0.92], final: 3.7, wheelR: 0.29,
    drag: 0.47, wheelbase: 2.5, track: 1.42, cgFront: 0.62, cgHeight: 0.55, grip: 1.02, steerMax: 0.52, roll: 0.9, cylinders: 4,
    colors: [[0.6, 0.63, 0.68], [0.13, 0.18, 0.34], [0.46, 0.08, 0.1], [0.92, 0.92, 0.9]],
    shape: { L: 4.18, W: 1.69, axle: 0.05,
      head: { kind: 'rect', x: 0.55, y: 0.63, z: 2.09, w: 0.42, h: 0.13 }, tail: { kind: 'rect', x: 0.55, y: 0.76, z: -2.09, w: 0.42, h: 0.14 },
      grille: 'slats', bumpers: 'black', bumperY: 0.4, plateY: 0.6 },
  },
];

// ------------------------------------------------------------------ geometry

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
  atlas: pc.Texture;
  wheelX: number;
  wheelZ: [number, number];
  plateRear: { y: number; z: number };
  plateFront: { y: number; z: number };
}

export function buildCarMesh(device: pc.GraphicsDevice, spec: CarSpec): CarBuild {
  const s = spec.shape;
  const bp = BLUEPRINTS[spec.id];
  const mb = new MeshBuilder();
  buildHull(mb, bp);
  const [zr, zf] = lengthOf(bp);
  /** z where the hull surface is met when coming from the front (dir 1) or rear (dir -1). */
  const surfZ = (x: number, y: number, dir: number) => {
    for (let z = dir > 0 ? zf : zr; Math.abs(z) > 0.2; z -= dir * 0.004) {
      if (y >= bottomAt(bp, z) && y <= topAt(bp, z) && Math.abs(x) <= hwAt(bp, z) * 0.97) return z;
    }
    return dir > 0 ? zf : zr;
  };
  const chrome = [0.82, 0.83, 0.86], black = [0.07, 0.07, 0.08], grey = [0.45, 0.46, 0.48];
  const bumperCol = s.bumpers === 'chrome' ? chrome : s.bumpers === 'black' ? black : grey;

  // bumpers: main bar + wrap-around ends
  const bh = s.bumpers === 'black' ? 0.16 : 0.09;
  for (const dir of [1, -1]) {
    const z = surfZ(0, s.bumperY, dir);
    const bw = hwAt(bp, z - dir * 0.15) * 2 + 0.05;
    mb.box(0, s.bumperY, z + dir * 0.035, bw, bh, 0.09, bumperCol, TRIM);
    for (const side of [-1, 1]) mb.box(side * (bw / 2 - 0.03), s.bumperY, z - dir * 0.1, 0.06, bh, 0.26, bumperCol, TRIM);
  }

  const h = s.head, t = s.tail;
  for (const side of [-1, 1]) {
    const x = side * h.x;
    const hz = surfZ(x, h.y, 1);
    if (h.kind === 'round') {
      disc(mb, x, h.y, hz + 0.01, h.w + 0.022, 'z', 1, chrome, TRIM, 16);
      disc(mb, x, h.y, hz + 0.02, h.w, 'z', 1, [1.0, 0.97, 0.85], TRIM, 16);
      disc(mb, x, h.y, hz + 0.022, h.w * 0.35, 'z', 1, [0.75, 0.76, 0.78], TRIM, 10);
    } else {
      mb.box(x, h.y, hz, h.w + 0.03, h.h + 0.03, 0.03, black, TRIM);
      mb.box(x, h.y, hz + 0.012, h.w, h.h, 0.03, [1.0, 0.97, 0.86], TRIM);
      mb.box(x, h.y, hz + 0.03, h.w, 0.008, 0.01, [0.6, 0.6, 0.62], TRIM);
    }
    // indicators
    const ix = side * (h.x + (h.kind === 'round' ? 0.13 : h.w / 2 + 0.05));
    mb.box(ix, h.y - (h.kind === 'round' ? 0.03 : 0), surfZ(ix, h.y, 1), 0.07, 0.055, 0.04, [1.0, 0.6, 0.15], TRIM);
    // tail lamps (glow when braking via LAMP flag)
    const tz = surfZ(side * t.x, t.y, -1);
    mb.box(side * t.x, t.y, tz - 0.008, t.w + 0.02, t.h + 0.02, 0.03, black, TRIM);
    mb.box(side * t.x, t.y, tz - 0.02, t.w, t.h, 0.03, [0.85, 0.08, 0.06], LAMP);
    mb.box(side * (t.x - t.w / 2 + 0.03), t.y - t.h * 0.25, tz - 0.026, 0.05, t.h * 0.4, 0.02, [0.95, 0.95, 0.95], TRIM);
    // mirror on the door at the windscreen base
    const mz = bp.ws[1] - 0.12;
    const my = beltAt(bp, mz) + 0.09;
    const mw = hwAt(bp, mz);
    mb.box(side * (mw + 0.03), my - 0.04, mz + 0.02, 0.05, 0.03, 0.04, black, TRIM);
    mb.box(side * (mw + 0.08), my, mz, 0.11, 0.075, 0.055, bp.frame === 'chrome' ? chrome : black, TRIM);
  }

  // grille
  const gz = surfZ(0, h.y, 1);
  if (s.grille === 'slats' || s.grille === 'r4') {
    const gw = h.x * 2 - (h.kind === 'rect' ? h.w + 0.04 : 0.28);
    const gh = s.grille === 'r4' ? 0.2 : h.h + 0.02;
    mb.box(0, h.y, gz + 0.006, gw, gh, 0.03, black, TRIM);
    const slats = s.grille === 'r4' ? 6 : 3;
    for (let i = 0; i < slats; i++) mb.box(0, h.y - gh / 2 + (gh * (i + 0.5)) / slats, gz + 0.022, gw, 0.018, 0.02, s.grille === 'r4' ? grey : chrome, TRIM);
  } else if (s.grille === 'band') {
    // Golf: full-width black grille band carrying the round lamps
    mb.box(0, h.y, gz + 0.004, h.x * 2 + 0.24, 0.24, 0.02, black, TRIM);
    for (let i = 0; i < 3; i++) mb.box(0, h.y - 0.06 + i * 0.06, gz + 0.016, h.x * 2 - 0.28, 0.015, 0.02, [0.18, 0.18, 0.2], TRIM);
  }
  if (s.extras?.includes('mustache')) {
    // Fica: chrome nose "moustache" + centre crease
    const z = surfZ(0, 0.56, 1);
    mb.box(0, 0.56, z + 0.01, 0.46, 0.03, 0.04, chrome, TRIM);
    for (const side of [-1, 1]) mb.box(side * 0.26, 0.53, surfZ(0.26, 0.53, 1) + 0.01, 0.1, 0.025, 0.04, chrome, TRIM);
  }
  if (s.extras?.includes('louvres')) {
    // rear engine lid with cooling slats
    for (let i = 0; i < 6; i++) {
      const y = 0.5 + i * 0.035;
      mb.box(0, y, surfZ(0.25, y, -1) - 0.012, 0.5, 0.014, 0.03, black, TRIM);
    }
  }
  if (s.extras?.includes('spoiler')) {
    const z = bp.rg[1] - 0.02;
    mb.box(0, topAt(bp, z) + 0.01, z - 0.05, bp.roofHW * 1.75, 0.03, 0.16, [1, 1, 1], PAINT);
  }
  // rain gutters / roof rails catch the light like on the real thing
  const rz0 = bp.rg[1] + 0.03, rz1 = bp.ws[0] - 0.03;
  for (const side of [-1, 1]) {
    const y = topAt(bp, (rz0 + rz1) / 2) - 0.03;
    mb.box(side * (bp.roofHW * 0.97), y, (rz0 + rz1) / 2, 0.015, 0.015, rz1 - rz0, bp.frame === 'chrome' ? chrome : black, TRIM);
  }
  // wiper blades
  for (const side of [-1, 1]) {
    const z = bp.ws[1] - 0.05;
    mb.box(side * 0.2, beltAt(bp, z) + 0.05, z, 0.42, 0.012, 0.012, black, TRIM);
  }

  const wb = spec.wheelbase / 2;
  const wz: [number, number] = [s.axle + wb, s.axle - wb];
  const axleHW = Math.min(hwAt(bp, wz[0]), hwAt(bp, wz[1]));
  return {
    mesh: mb.build(device),
    atlas: paintAtlas(device, bp, wz, spec.wheelR, spec.id),
    wheelX: axleHW - 0.075,
    wheelZ: wz,
    plateRear: { y: s.plateY, z: surfZ(0, s.plateY, -1) - 0.02 },
    plateFront: { y: s.bumperY - (s.bumpers === 'black' ? 0.0 : 0.09), z: surfZ(0, s.bumperY, 1) + 0.09 },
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
