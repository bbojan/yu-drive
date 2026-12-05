import * as pc from 'playcanvas';
import { MeshBuilder } from '../render/meshBuilder';

// Blueprint-driven car bodies + painted texture atlas, the way PS2-era car
// models were made: one smooth hull from side/plan profiles, with windows,
// shut lines, trims and arches painted into a per-car texture.

type ZY = [number, number];

export interface Blueprint {
  top: ZY[];            // silhouette top (rear -> front)
  bottom: ZY[];         // underside / sill line
  belt: ZY[];           // shoulder line where the greenhouse starts
  hw: ZY[];             // body half-width in plan
  roofHW: number;       // roof half-width
  round: number;        // edge roundness multiplier
  ws: [number, number]; // windscreen z range (top, base)
  rg: [number, number]; // rear glass z range (base, top)
  windows: ZY[][];      // side daylight openings (z, y)
  shuts: ZY[][];        // door / panel shut lines
  strip?: { y0: number; y1: number; col: 'chrome' | 'black' };
  frame: 'chrome' | 'black';
  extraSide?: ('fuel' | 'vents' | 'repeater')[];
}

export const BLUEPRINTS: Record<string, Blueprint> = {
  fica: {
    top: [[-1.605, 0.5], [-1.58, 0.66], [-1.5, 0.8], [-1.35, 0.88], [-1.12, 0.93], [-0.95, 1.1], [-0.8, 1.28], [-0.6, 1.37], [-0.2, 1.4], [0.15, 1.38], [0.3, 1.3], [0.45, 1.12], [0.62, 0.92], [0.9, 0.88], [1.2, 0.84], [1.42, 0.76], [1.55, 0.64], [1.605, 0.5]],
    bottom: [[-1.605, 0.36], [-1.45, 0.27], [-1.0, 0.24], [1.0, 0.24], [1.45, 0.27], [1.605, 0.36]],
    belt: [[-1.605, 0.62], [-1.3, 0.86], [-1.12, 0.92], [0.62, 0.9], [1.2, 0.84], [1.605, 0.6]],
    hw: [[-1.605, 0.5], [-1.45, 0.64], [-1.1, 0.69], [0.9, 0.69], [1.35, 0.66], [1.55, 0.56], [1.605, 0.48]],
    roofHW: 0.54, round: 2.4, ws: [0.22, 0.6], rg: [-1.05, -0.72],
    windows: [
      [[-0.3, 0.95], [0.52, 0.94], [0.3, 1.27], [0.14, 1.34], [-0.3, 1.35]],
      [[-0.42, 0.95], [-0.42, 1.35], [-0.62, 1.34], [-0.84, 1.22], [-0.98, 1.04], [-1.0, 0.95]],
    ],
    shuts: [[[0.6, 0.3], [0.6, 0.9]], [[-0.36, 0.3], [-0.36, 0.94]], [[-0.36, 0.3], [0.6, 0.3]]],
    strip: { y0: 0.6, y1: 0.615, col: 'chrome' }, frame: 'chrome', extraSide: ['vents'],
  },
  yugo45: {
    top: [[-1.745, 0.93], [-1.69, 0.97], [-1.6, 1.05], [-1.5, 1.33], [-1.38, 1.385], [0.05, 1.39], [0.45, 1.12], [0.85, 0.87], [1.3, 0.82], [1.68, 0.77], [1.745, 0.73]],
    bottom: [[-1.745, 0.33], [-1.6, 0.27], [1.6, 0.27], [1.745, 0.33]],
    belt: [[-1.745, 0.93], [-1.6, 0.97], [-1.2, 0.96], [0.85, 0.87], [1.745, 0.73]],
    hw: [[-1.745, 0.74], [-1.6, 0.77], [1.55, 0.774], [1.745, 0.74]],
    roofHW: 0.63, round: 1.0, ws: [0.08, 0.82], rg: [-1.62, -1.42],
    windows: [
      [[-0.28, 0.95], [0.76, 0.9], [0.12, 1.33], [-0.28, 1.34]],
      [[-0.42, 0.96], [-1.22, 0.97], [-1.4, 1.3], [-1.34, 1.34], [-0.42, 1.34]],
    ],
    shuts: [[[0.86, 0.3], [0.86, 0.86]], [[-0.35, 0.3], [-0.35, 0.95]], [[-0.35, 0.3], [0.86, 0.3]]],
    strip: { y0: 0.5, y1: 0.53, col: 'black' }, frame: 'black', extraSide: ['fuel', 'repeater'],
  },
  koral: {
    top: [[-1.745, 0.93], [-1.69, 0.97], [-1.6, 1.05], [-1.5, 1.32], [-1.38, 1.375], [0.05, 1.38], [0.45, 1.11], [0.85, 0.86], [1.3, 0.8], [1.68, 0.75], [1.745, 0.71]],
    bottom: [[-1.745, 0.3], [-1.6, 0.24], [1.6, 0.24], [1.745, 0.3]],
    belt: [[-1.745, 0.93], [-1.6, 0.97], [-1.2, 0.96], [0.85, 0.86], [1.745, 0.71]],
    hw: [[-1.745, 0.745], [-1.6, 0.775], [1.55, 0.78], [1.745, 0.745]],
    roofHW: 0.63, round: 1.0, ws: [0.08, 0.82], rg: [-1.62, -1.42],
    windows: [
      [[-0.28, 0.95], [0.76, 0.89], [0.12, 1.32], [-0.28, 1.33]],
      [[-0.42, 0.96], [-1.22, 0.97], [-1.4, 1.29], [-1.34, 1.33], [-0.42, 1.33]],
    ],
    shuts: [[[0.86, 0.28], [0.86, 0.85]], [[-0.35, 0.28], [-0.35, 0.95]], [[-0.35, 0.28], [0.86, 0.28]]],
    strip: { y0: 0.44, y1: 0.54, col: 'black' }, frame: 'black', extraSide: ['fuel', 'repeater'],
  },
  stojadin: {
    top: [[-1.915, 0.86], [-1.85, 0.9], [-1.7, 0.93], [-1.35, 1.13], [-0.8, 1.36], [-0.6, 1.38], [0.1, 1.38], [0.3, 1.33], [0.95, 0.87], [1.5, 0.82], [1.85, 0.78], [1.915, 0.74]],
    bottom: [[-1.915, 0.34], [-1.75, 0.28], [1.75, 0.28], [1.915, 0.34]],
    belt: [[-1.915, 0.86], [-1.7, 0.92], [0.95, 0.87], [1.915, 0.74]],
    hw: [[-1.915, 0.76], [-1.8, 0.785], [1.7, 0.795], [1.915, 0.75]],
    roofHW: 0.655, round: 1.3, ws: [0.32, 0.92], rg: [-1.65, -0.8],
    windows: [
      [[-0.06, 0.93], [0.86, 0.89], [0.3, 1.32], [-0.06, 1.33]],
      [[-0.84, 0.93], [-0.16, 0.93], [-0.16, 1.33], [-0.62, 1.34], [-0.94, 1.2], [-0.98, 0.93]],
    ],
    shuts: [[[0.95, 0.3], [0.95, 0.87]], [[-0.11, 0.3], [-0.11, 0.93]], [[-0.88, 0.62], [-0.88, 0.93]], [[-0.88, 0.62], [-0.11, 0.3]]],
    strip: { y0: 0.6, y1: 0.615, col: 'chrome' }, frame: 'chrome', extraSide: ['repeater'],
  },
  osmica: {
    top: [[-1.93, 0.9], [-1.6, 0.93], [-1.1, 0.94], [-0.8, 1.3], [-0.6, 1.38], [0.12, 1.38], [0.3, 1.33], [0.95, 0.87], [1.5, 0.82], [1.85, 0.78], [1.93, 0.74]],
    bottom: [[-1.93, 0.36], [-1.75, 0.28], [1.75, 0.28], [1.93, 0.34]],
    belt: [[-1.93, 0.9], [-1.1, 0.94], [0.95, 0.87], [1.93, 0.74]],
    hw: [[-1.93, 0.76], [-1.8, 0.785], [1.7, 0.795], [1.93, 0.75]],
    roofHW: 0.655, round: 1.2, ws: [0.32, 0.92], rg: [-1.05, -0.62],
    windows: [
      [[-0.05, 0.95], [0.86, 0.89], [0.3, 1.32], [-0.05, 1.33]],
      [[-0.85, 0.95], [-0.15, 0.95], [-0.15, 1.33], [-0.62, 1.34], [-0.86, 1.12]],
    ],
    shuts: [[[0.95, 0.3], [0.95, 0.87]], [[-0.1, 0.3], [-0.1, 0.95]], [[-0.9, 0.62], [-0.9, 0.95]], [[-0.9, 0.62], [-0.1, 0.3]]],
    strip: { y0: 0.6, y1: 0.615, col: 'chrome' }, frame: 'chrome', extraSide: ['repeater'],
  },
  golf: {
    top: [[-1.85, 0.92], [-1.8, 0.95], [-1.7, 1.02], [-1.55, 1.34], [-1.42, 1.39], [0.08, 1.39], [0.28, 1.35], [0.82, 0.9], [1.4, 0.87], [1.8, 0.84], [1.85, 0.8]],
    bottom: [[-1.85, 0.32], [-1.7, 0.27], [1.7, 0.27], [1.85, 0.32]],
    belt: [[-1.85, 0.92], [-1.6, 0.94], [0.82, 0.9], [1.85, 0.8]],
    hw: [[-1.85, 0.77], [-1.75, 0.8], [1.7, 0.805], [1.85, 0.775]],
    roofHW: 0.66, round: 0.8, ws: [0.3, 0.8], rg: [-1.68, -1.47],
    windows: [
      [[-0.28, 0.95], [0.74, 0.92], [0.26, 1.34], [-0.28, 1.35]],
      [[-0.4, 0.95], [-0.95, 0.95], [-1.06, 1.1], [-1.06, 1.35], [-0.4, 1.35]],
    ],
    shuts: [[[0.84, 0.3], [0.84, 0.9]], [[-0.34, 0.3], [-0.34, 0.95]], [[-0.34, 0.3], [0.84, 0.3]]],
    strip: { y0: 0.5, y1: 0.56, col: 'black' }, frame: 'black', extraSide: ['fuel'],
  },
  katrca: {
    top: [[-1.83, 0.98], [-1.8, 1.05], [-1.76, 1.5], [-1.7, 1.54], [0.3, 1.55], [0.45, 1.5], [0.8, 0.98], [1.2, 0.93], [1.62, 0.86], [1.78, 0.82], [1.83, 0.76]],
    bottom: [[-1.83, 0.36], [-1.7, 0.31], [1.7, 0.31], [1.83, 0.38]],
    belt: [[-1.83, 0.98], [-1.75, 1.0], [0.8, 0.97], [1.83, 0.76]],
    hw: [[-1.83, 0.71], [-1.75, 0.735], [1.5, 0.745], [1.75, 0.7], [1.83, 0.64]],
    roofHW: 0.64, round: 1.0, ws: [0.46, 0.78], rg: [-1.79, -1.72],
    windows: [
      [[0.0, 1.0], [0.72, 1.0], [0.42, 1.48], [0.0, 1.49]],
      [[-0.85, 1.0], [-0.08, 1.0], [-0.08, 1.49], [-0.85, 1.49]],
      [[-1.65, 1.01], [-0.95, 1.0], [-0.95, 1.49], [-1.62, 1.49]],
    ],
    shuts: [[[0.8, 0.33], [0.8, 0.97]], [[-0.04, 0.33], [-0.04, 1.0]], [[-0.9, 0.33], [-0.9, 1.0]], [[-0.9, 0.33], [0.8, 0.33]]],
    strip: { y0: 0.66, y1: 0.675, col: 'chrome' }, frame: 'black', extraSide: ['fuel'],
  },
  florida: {
    top: [[-2.09, 0.94], [-2.03, 0.98], [-1.92, 1.02], [-1.45, 1.37], [-1.25, 1.42], [0.25, 1.42], [0.42, 1.38], [1.05, 0.86], [1.6, 0.8], [1.98, 0.75], [2.09, 0.72]],
    bottom: [[-2.09, 0.34], [-1.9, 0.29], [1.9, 0.29], [2.09, 0.34]],
    belt: [[-2.09, 0.94], [-1.85, 0.98], [1.05, 0.86], [2.09, 0.72]],
    hw: [[-2.09, 0.8], [-1.95, 0.83], [1.9, 0.845], [2.09, 0.8]],
    roofHW: 0.69, round: 1.1, ws: [0.44, 1.02], rg: [-1.88, -1.3],
    windows: [
      [[0.05, 0.92], [0.98, 0.88], [0.42, 1.36], [0.05, 1.38]],
      [[-0.92, 0.95], [-0.05, 0.93], [-0.05, 1.38], [-0.8, 1.39]],
      [[-1.05, 0.95], [-1.68, 0.97], [-1.32, 1.32], [-1.05, 1.36]],
    ],
    shuts: [[[1.05, 0.32], [1.05, 0.86]], [[0.0, 0.32], [0.0, 0.93]], [[-0.98, 0.32], [-0.98, 0.95]], [[-0.98, 0.32], [1.05, 0.32]]],
    strip: { y0: 0.48, y1: 0.58, col: 'black' }, frame: 'black', extraSide: ['fuel', 'repeater'],
  },
};

const curve = (pts: ZY[], z: number) => {
  if (z <= pts[0][0]) return pts[0][1];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    if (z <= b[0]) {
      const t = (z - a[0]) / (b[0] - a[0] || 1);
      // smoothstep between control points for soft curvature
      const s = t * t * (3 - 2 * t);
      return a[1] + (b[1] - a[1]) * (0.35 * t + 0.65 * s);
    }
  }
  return pts[pts.length - 1][1];
};

export const topAt = (bp: Blueprint, z: number) => curve(bp.top, z);
export const bottomAt = (bp: Blueprint, z: number) => curve(bp.bottom, z);
export const beltAt = (bp: Blueprint, z: number) => Math.min(curve(bp.belt, z), topAt(bp, z));
export const hwAt = (bp: Blueprint, z: number) => curve(bp.hw, z);
export const lengthOf = (bp: Blueprint) => [bp.top[0][0], bp.top[bp.top.length - 1][0]];

/** Cross-section points (right side, bottom centre -> roof centre). */
function section(bp: Blueprint, z: number): [number, number][] {
  const yb = bottomAt(bp, z), yt = topAt(bp, z), yB = beltAt(bp, z), hw = hwAt(bp, z);
  const r = bp.round;
  const cab = Math.max(0, yt - yB);
  const hr = Math.min(bp.roofHW, hw * 0.94);
  const bev = Math.min(0.06 * r, (yB - yb) * 0.3);
  const pts: [number, number][] = [
    [0, yb],
    [hw * 0.72, yb],
    [hw - bev * 0.35, yb + bev * 0.3],
    [hw, yb + bev],
    [hw, yb + (yB - yb) * 0.5],
    [hw * (1 - 0.005 * r), yB - Math.min(0.1, (yB - yb) * 0.25) * r * 0.6],
    [hw * (1 - 0.02 * r), yB],
  ];
  const sx = hw * (1 - 0.035 * r);
  for (const t of [0.22, 0.55, 0.85]) pts.push([sx + (hr - sx) * Math.pow(t, 0.85), yB + cab * t]);
  pts.push([hr * (1 - 0.06 * r), yt - Math.min(0.012 * r, cab * 0.1 + 0.005)]);
  pts.push([hr * 0.55, yt]);
  pts.push([0, yt]);
  return pts;
}

/** Smooth hull with flat end caps. Vertex alpha 0.8 = "use the atlas". */
export function buildHull(mb: MeshBuilder, bp: Blueprint) {
  const TEX = 0.8;
  const [z0, z1] = lengthOf(bp);
  const N = 64;
  const rings: number[][][] = [];
  for (let i = 0; i <= N; i++) {
    // denser rings near the ends where the shape turns quickly
    const u = i / N;
    const z = z0 + (z1 - z0) * (0.5 - 0.5 * Math.cos(u * Math.PI)) * 0.3 + (z1 - z0) * u * 0.7;
    const half = section(bp, z);
    const ring: number[][] = [];
    for (const [x, y] of half) ring.push([x, y, z]);
    for (let k = half.length - 2; k >= 1; k--) ring.push([-half[k][0], half[k][1], z]);
    rings.push(ring);
  }
  const K = rings[0].length;
  const R = rings.length;
  const nrm = rings.map((r) => r.map(() => [0, 0, 0]));
  for (let r = 0; r < R - 1; r++)
    for (let k = 0; k < K; k++) {
      const a = rings[r][k], b = rings[r][(k + 1) % K], c = rings[r + 1][(k + 1) % K], d = rings[r + 1][k];
      for (const [p, q, s, ids] of [[a, b, c, [[r, k], [r, (k + 1) % K], [r + 1, (k + 1) % K]]], [a, c, d, [[r, k], [r + 1, (k + 1) % K], [r + 1, k]]]] as const) {
        const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], v = [s[0] - p[0], s[1] - p[1], s[2] - p[2]];
        const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        for (const [ri, kk] of ids) { const t = nrm[ri][kk]; t[0] += n[0]; t[1] += n[1]; t[2] += n[2]; }
      }
    }
  const base = mb.vertexCount;
  for (let r = 0; r < R; r++)
    for (let k = 0; k < K; k++) {
      const p = rings[r][k];
      const n = nrm[r][k];
      const l = Math.hypot(n[0], n[1], n[2]) || 1;
      mb.v(p[0], p[1], p[2], n[0] / l, n[1] / l, n[2] / l, 0, 0, 1, 1, 1, TEX);
    }
  const first = mb.idx.length;
  for (let r = 0; r < R - 1; r++)
    for (let k = 0; k < K; k++) {
      const a = base + r * K + k, b = base + r * K + ((k + 1) % K);
      const c = base + (r + 1) * K + ((k + 1) % K), d = base + (r + 1) * K + k;
      mb.tri(a, b, c);
      mb.tri(a, c, d);
    }
  // end caps
  for (const [ri, dir] of [[0, -1], [R - 1, 1]] as const) {
    const ring = rings[ri];
    const cy = ring.reduce((s, p) => s + p[1], 0) / K;
    const cb = mb.vertexCount;
    mb.v(0, cy, ring[0][2], 0, 0, dir, 0, 0, 1, 1, 1, TEX);
    for (const p of ring) mb.v(p[0], p[1], p[2], 0, 0, dir, 0, 0, 1, 1, 1, TEX);
    for (let k = 0; k < K; k++) mb.tri(cb, cb + 1 + k, cb + 1 + ((k + 1) % K));
  }
  // guarantee outward winding relative to the car's long axis
  mb.orientOutward((x, y, z) => [0, (bottomAt(bp, z) + topAt(bp, z)) * 0.5, Math.max(z0 + 0.4, Math.min(z1 - 0.4, z))], first);
}

// ------------------------------------------------------------------ atlas
// 512x512, rows from the bottom (v = row / 512):
//   side   rows   0..191  z in [-2.15, 2.15] x y in [0, 1.65]
//   front  rows 192..383 cols   0..255  x in [-0.9, 0.9] x y in [0, 1.65]
//   rear   rows 192..383 cols 256..511
//   top    rows 384..511  z x x
export const ATLAS = { zMin: -2.15, zMax: 2.15, xMin: -0.9, xMax: 0.9, yMax: 1.65 };

const PAINT = 255, GLASS = 170, TRIM = 85;

function inPoly(poly: ZY[], z: number, y: number) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [zi, yi] = poly[i], [zj, yj] = poly[j];
    if (yi > y !== yj > y && z < ((zj - zi) * (y - yi)) / (yj - yi) + zi) inside = !inside;
  }
  return inside;
}

function distSeg(z: number, y: number, a: ZY, b: ZY) {
  const dz = b[0] - a[0], dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((z - a[0]) * dz + (y - a[1]) * dy) / (dz * dz + dy * dy || 1)));
  return Math.hypot(z - a[0] - dz * t, y - a[1] - dy * t);
}

function distPoly(poly: ZY[], z: number, y: number) {
  let d = Infinity;
  for (let i = 0; i < poly.length; i++) d = Math.min(d, distSeg(z, y, poly[i], poly[(i + 1) % poly.length]));
  return d;
}

type Px = [number, number, number, number];

function glassCol(u: number, v: number): Px {
  // dark tinted glass with a diagonal sky reflection streak
  const streak = Math.abs(((u * 1.4 + v) % 1) - 0.5) < 0.07 ? 0.12 : 0;
  const g = 0.1 + v * 0.1 + streak;
  return [g * 0.9, g * 1.0, g * 1.15, GLASS];
}

export function paintAtlas(device: pc.GraphicsDevice, bp: Blueprint, wheelZ: [number, number], wheelR: number, name: string) {
  const W = 512, H = 512;
  const data = new Uint8Array(W * H * 4);
  const put = (c: number, r: number, p: Px) => {
    const i = (r * W + c) * 4;
    data[i] = Math.round(Math.min(1, p[0]) * 255);
    data[i + 1] = Math.round(Math.min(1, p[1]) * 255);
    data[i + 2] = Math.round(Math.min(1, p[2]) * 255);
    data[i + 3] = p[3];
  };
  const chrome: Px = [0.85, 0.86, 0.9, TRIM];
  const black: Px = [0.06, 0.06, 0.07, TRIM];
  const paint = (k = 1): Px => [k, k, k, PAINT];
  const frameCol = bp.frame === 'chrome' ? chrome : black;

  // ---- side
  for (let r = 0; r < 192; r++)
    for (let c = 0; c < W; c++) {
      const z = ATLAS.zMin + ((c + 0.5) / W) * (ATLAS.zMax - ATLAS.zMin);
      const y = ((r + 0.5) / 192) * ATLAS.yMax;
      let p: Px = paint();
      // subtle sill shading
      if (y < bottomAt(bp, z) + 0.08) p = paint(0.7);
      if (bp.strip && y >= bp.strip.y0 && y <= bp.strip.y1) p = bp.strip.col === 'chrome' ? chrome : black;
      for (const s of bp.shuts) for (let i = 0; i < s.length - 1; i++) if (distSeg(z, y, s[i], s[i + 1]) < 0.006) p = paint(0.25);
      // door handle under the window, behind the door's front edge
      const doorRear = bp.shuts[1]?.[0][0] ?? 0;
      if (Math.abs(z - (doorRear + 0.12)) < 0.06 && Math.abs(y - (bp.windows[0][0][1] - 0.09)) < 0.016) p = chrome;
      for (const w of bp.windows) {
        const d = distPoly(w, z, y);
        if (inPoly(w, z, y)) p = d < 0.018 ? frameCol : glassCol((z - w[0][0]) * 0.8, (y - w[0][1]) * 1.5);
        else if (d < 0.012) p = frameCol;
      }
      // pillars between glass get a black B-pillar look on most cars
      if (bp.extraSide?.includes('vents') && z > -1.32 && z < -1.12 && y > 0.7 && y < 0.86 && Math.round(y * 60) % 2 === 0) p = black;
      if (bp.extraSide?.includes('fuel') && Math.hypot(z - (wheelZ[1] + 0.1), y - 0.82) < 0.045) p = paint(0.55);
      if (bp.extraSide?.includes('repeater') && Math.abs(z - (wheelZ[0] + wheelR + 0.22)) < 0.03 && Math.abs(y - 0.66) < 0.015) p = [1, 0.55, 0.1, TRIM];
      // wheel arches: black well with a thin lip
      for (const wz of wheelZ) {
        const d = Math.hypot(z - wz, y - wheelR);
        if (d < wheelR + 0.07 && y > 0.02) p = d > wheelR + 0.055 ? paint(0.45) : black;
      }
      put(c, r, p);
    }

  // ---- front & rear (x, y)
  for (const rear of [false, true]) {
    const [zBase, zTop] = rear ? [bp.rg[0], bp.rg[1]] : [bp.ws[1], bp.ws[0]];
    const y0 = beltAt(bp, zBase) + 0.03, y1 = topAt(bp, zTop) - 0.035;
    const hb = hwAt(bp, zBase) * 0.9, ht = bp.roofHW * 0.9;
    for (let r = 192; r < 384; r++)
      for (let cc = 0; cc < 256; cc++) {
        const x = ATLAS.xMin + ((cc + 0.5) / 256) * (ATLAS.xMax - ATLAS.xMin);
        const y = ((r - 192 + 0.5) / 192) * ATLAS.yMax;
        let p: Px = paint();
        const t = (y - y0) / (y1 - y0 || 1);
        const lim = hb + (ht - hb) * t;
        if (t >= 0 && t <= 1 && Math.abs(x) < lim) {
          const edge = Math.min(lim - Math.abs(x), (y - y0), (y1 - y));
          p = edge < 0.025 ? (rear ? black : frameCol) : glassCol(x * 0.6 + 0.5, t);
        }
        if (!rear && y < y0 - 0.06 && y > y0 - 0.075 && Math.abs(x) < hb * 0.8) p = paint(0.3); // bonnet shut line
        if (rear && y < y0 - 0.05 && y > y0 - 0.062 && Math.abs(x) < hb * 0.85) p = paint(0.3); // hatch / boot line
        put(cc + (rear ? 256 : 0), r, p);
      }
  }

  // ---- top (z, x)
  for (let r = 384; r < 512; r++)
    for (let c = 0; c < W; c++) {
      const z = ATLAS.zMin + ((c + 0.5) / W) * (ATLAS.zMax - ATLAS.zMin);
      const x = ATLAS.xMin + ((r - 384 + 0.5) / 128) * (ATLAS.xMax - ATLAS.xMin);
      let p: Px = paint();
      const inWs = z > bp.ws[0] && z < bp.ws[1];
      const inRg = z > bp.rg[0] && z < bp.rg[1];
      if ((inWs || inRg) && Math.abs(x) < bp.roofHW * 0.9) {
        const e = Math.min(bp.roofHW * 0.9 - Math.abs(x), inWs ? Math.min(z - bp.ws[0], bp.ws[1] - z) : Math.min(z - bp.rg[0], bp.rg[1] - z));
        p = e < 0.025 ? black : glassCol(z * 0.5, x + 0.5);
      }
      // bonnet shut lines seen from above
      if (Math.abs(Math.abs(x) - hwAt(bp, z) * 0.82) < 0.006 && z > bp.ws[1] + 0.05) p = paint(0.3);
      put(c, r, p);
    }

  const tex = new pc.Texture(device, {
    name: `atlas-${name}`, width: W, height: H, format: pc.PIXELFORMAT_RGBA8, mipmaps: true,
    minFilter: pc.FILTER_NEAREST_MIPMAP_NEAREST, magFilter: pc.FILTER_NEAREST,
    addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE,
  });
  const pixels = tex.lock() as Uint8Array;
  pixels.set(data);
  tex.unlock();
  return tex;
}
