import { MeshBuilder } from '../render/meshBuilder';
import { Textures } from '../render/textures';
import * as M from '../render/materials';
import { rng, smoothstep } from '../util';
import { stage, BuildStyle } from './stage';
import { WALL } from './track';
import type { World, WorldLayers, AddFn } from './world';
import { SUN_DIR, LAMP_RGB, baseHeight } from './world';

// Town scenery for the city / lake / coast stages: roadside buildings, street
// lamps, open water and each stage's landmarks. Everything is baked low-poly
// geometry with vertex-colour lighting, like the rest of the world.

type P3 = number[];
type Col = number[];

interface Style { walls: Col[]; roof: Col[]; roofKind: 'flat' | 'gable' | 'hip'; h: [number, number]; w: [number, number]; d: [number, number]; setback: number; pitch: number }

const STYLES: Record<Exclude<BuildStyle, 'none'>, Style> = {
  city: { walls: [[0.8, 0.78, 0.74], [0.7, 0.7, 0.72], [0.86, 0.8, 0.7], [0.62, 0.64, 0.68], [0.9, 0.88, 0.84]], roof: [[0.42, 0.42, 0.44]], roofKind: 'flat', h: [12, 30], w: [14, 30], d: [10, 16], setback: 4.5, pitch: 0 },
  old: { walls: [[1.0, 0.84, 0.55], [0.98, 0.92, 0.76], [0.96, 0.74, 0.6], [0.84, 0.88, 0.8], [1.0, 0.95, 0.88], [0.9, 0.8, 0.86]], roof: [[0.86, 0.38, 0.26], [0.78, 0.34, 0.24]], roofKind: 'gable', h: [9, 16], w: [12, 22], d: [9, 13], setback: 4, pitch: 0.42 },
  stone: { walls: [[0.92, 0.88, 0.78], [0.84, 0.8, 0.72], [0.96, 0.94, 0.9]], roof: [[0.55, 0.55, 0.58], [0.5, 0.5, 0.52]], roofKind: 'hip', h: [5, 9], w: [8, 13], d: [7, 10], setback: 5, pitch: 0.5 },
  chalet: { walls: [[0.96, 0.95, 0.9], [0.9, 0.86, 0.78]], roof: [[0.42, 0.3, 0.24], [0.36, 0.28, 0.24]], roofKind: 'gable', h: [6, 8], w: [9, 13], d: [8, 10], setback: 10, pitch: 0.65 },
  coast: { walls: [[0.93, 0.89, 0.8], [0.96, 0.92, 0.84], [0.88, 0.84, 0.74]], roof: [[0.84, 0.42, 0.3], [0.78, 0.38, 0.28]], roofKind: 'gable', h: [6, 12], w: [8, 14], d: [8, 11], setback: 4, pitch: 0.45 },
};

const WATER: Record<string, Col> = {
  beograd: [0.2, 0.23, 0.26], mostar: [0.1, 0.42, 0.36], bled: [0.14, 0.36, 0.38], kotor: [0.08, 0.2, 0.38],
};

interface Chunk { walls: MeshBuilder; roofs: MeshBuilder; lit: MeshBuilder; stone: MeshBuilder; plain: MeshBuilder }

export function buildScenery(w: World, add: AddFn, tex: Textures, layers: WorldLayers) {
  const st = stage();
  const night = st.light.night;
  const R = rng(2024);
  const chunks = new Map<string, Chunk>();
  const get = (x: number, z: number): Chunk => {
    const k = `${Math.floor(x / 220)},${Math.floor(z / 220)}`;
    let c = chunks.get(k);
    if (!c) chunks.set(k, (c = { walls: new MeshBuilder(), roofs: new MeshBuilder(), lit: new MeshBuilder(), stone: new MeshBuilder(), plain: new MeshBuilder() }));
    return c;
  };
  const pick = <T,>(a: T[]) => a[Math.floor(R() * a.length)];
  const rand = (r: [number, number]) => r[0] + R() * (r[1] - r[0]);
  const ground = (x: number, z: number) => w.heightAt(x, z);
  const faceLight = (nx: number, nz: number) => 0.34 + 0.3 * Math.max(0, nx * SUN_DIR.x + nz * SUN_DIR.z) + 0.04;

  /** Quad with per-vertex colours (pts counter-clockwise from the front). */
  const quad = (mb: MeshBuilder, p: P3[], uv: number[][], cols: Col[]) => {
    const b = mb.vertexCount;
    for (let i = 0; i < 4; i++) mb.v(p[i][0], p[i][1], p[i][2], 0, 1, 0, uv[i][0], uv[i][1], cols[i][0], cols[i][1], cols[i][2], 0);
    mb.quad(b, b + 1, b + 2, b + 3);
  };
  const tri = (mb: MeshBuilder, p: P3[], col: Col) => {
    const b = mb.vertexCount;
    for (let i = 0; i < 3; i++) mb.v(p[i][0], p[i][1], p[i][2], 0, 1, 0, p[i][0] / 4, p[i][1] / 4, col[0], col[1], col[2], 0);
    mb.tri(b, b + 1, b + 2);
  };
  const scale = (c: Col, k: number) => c.map((v) => v * k);
  const lampAdd = (c: Col, g: number) => [c[0] + g * LAMP_RGB[0], c[1] + g * LAMP_RGB[1], c[2] + g * LAMP_RGB[2]];

  /**
   * Oriented box building: walls (facade texture, optional lit windows at
   * night) and a flat, gable or hip roof. Ridge runs along the width axis.
   */
  const building = (cx: number, cz: number, ang: number, W: number, D: number, H: number, wall: Col, roof: Col,
    kind: 'flat' | 'gable' | 'hip', pitch: number, opts: { lit?: boolean; y0?: number; mb?: 'walls' | 'stone' | 'plain'; chunk?: Chunk } = {}) => {
    const ax = Math.cos(ang), az = Math.sin(ang), bx = -az, bz = ax;
    const P = (u: number, v: number, y: number): P3 => [cx + ax * u + bx * v, y, cz + az * u + bz * v];
    let gmin = Infinity;
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]]) gmin = Math.min(gmin, ground(cx + ax * u * W / 2 + bx * v * D / 2, cz + az * u * W / 2 + bz * v * D / 2));
    const yb = opts.y0 ?? gmin - 1.2, yt = (opts.y0 ?? gmin) + H;
    const c = opts.chunk ?? get(cx, cz);
    const mb = c[opts.mb ?? 'walls'];
    const hw = W / 2, hd = D / 2;
    const faces: [number, number, number, number, number][] = [
      [-hw, -hd, hw, -hd, W], [hw, -hd, hw, hd, D], [hw, hd, -hw, hd, W], [-hw, hd, -hw, -hd, D],
    ];
    const vt = (yt - yb) / 24;
    for (const [u0, v0, u1, v1, len] of faces) {
      // outward normal of this face
      const tu = u1 - u0, tv = v1 - v0;
      const nu = tv / len, nv = -tu / len;
      const nx = ax * nu + bx * nv, nz = az * nu + bz * nv;
      const k = faceLight(nx, nz);
      const pa = P(u0, v0, yb), pb = P(u1, v1, yb);
      const ga = w.glow(pa[0], pa[2]) * 0.6, gb = w.glow(pb[0], pb[2]) * 0.6;
      const top = scale(wall, k);
      quad(mb, [pa, pb, P(u1, v1, yt), P(u0, v0, yt)], [[0, vt], [len / 12, vt], [len / 12, 0], [0, 0]],
        [lampAdd(top, ga), lampAdd(top, gb), lampAdd(top, gb * 0.15), lampAdd(top, ga * 0.15)]);
      if (opts.lit && night > 0 && H >= 6) {
        const o = 0.07;
        const off = (p: P3) => [p[0] + nx * o, p[1], p[2] + nz * o];
        quad(c.lit, [off(pa), off(pb), off(P(u1, v1, yt)), off(P(u0, v0, yt))], [[0, vt], [len / 12, vt], [len / 12, 0], [0, 0]],
          [[0.5, 0.5, 0.5], [0.5, 0.5, 0.5], [0.5, 0.5, 0.5], [0.5, 0.5, 0.5]]);
      }
    }
    const rk = 0.42 + 0.18 * Math.max(0, SUN_DIR.y);
    const rc = scale(roof, rk);
    if (kind === 'flat') {
      quad(c.roofs, [P(-hw, -hd, yt), P(hw, -hd, yt), P(hw, hd, yt), P(-hw, hd, yt)], [[0, 0], [W / 3, 0], [W / 3, D / 3], [0, D / 3]], [rc, rc, rc, rc]);
      // parapet line
      return yt;
    }
    const hr = D * pitch, o = 0.5;
    const ridge = yt + hr;
    const wc = scale(wall, faceLight(ax, az));
    if (kind === 'gable') {
      const fl = scale(roof, rk * (0.85 + 0.3 * Math.max(0, -(bx * SUN_DIR.x + bz * SUN_DIR.z))));
      const bl = scale(roof, rk * (0.85 + 0.3 * Math.max(0, bx * SUN_DIR.x + bz * SUN_DIR.z)));
      const sl = Math.hypot(hd + o, hr) / 2;
      quad(c.roofs, [P(-hw - o, -hd - o, yt - o * pitch), P(hw + o, -hd - o, yt - o * pitch), P(hw + o, 0, ridge), P(-hw - o, 0, ridge)], [[0, sl], [W / 2, sl], [W / 2, 0], [0, 0]], [fl, fl, fl, fl]);
      quad(c.roofs, [P(hw + o, hd + o, yt - o * pitch), P(-hw - o, hd + o, yt - o * pitch), P(-hw - o, 0, ridge), P(hw + o, 0, ridge)], [[0, sl], [W / 2, sl], [W / 2, 0], [0, 0]], [bl, bl, bl, bl]);
      tri(mb, [P(hw, -hd, yt), P(hw, hd, yt), P(hw, 0, ridge)], wc);
      tri(mb, [P(-hw, hd, yt), P(-hw, -hd, yt), P(-hw, 0, ridge)], wc);
    } else {
      // hip: ridge shortened by the depth so all four faces slope
      const ru = Math.max(0, hw - hd);
      const sl = Math.hypot(hd + o, hr) / 2;
      quad(c.roofs, [P(-hw - o, -hd - o, yt - 0.3), P(hw + o, -hd - o, yt - 0.3), P(ru, 0, ridge), P(-ru, 0, ridge)], [[0, sl], [W / 2, sl], [W / 2, 0], [0, 0]], [rc, rc, rc, rc]);
      quad(c.roofs, [P(hw + o, hd + o, yt - 0.3), P(-hw - o, hd + o, yt - 0.3), P(-ru, 0, ridge), P(ru, 0, ridge)], [[0, sl], [W / 2, sl], [W / 2, 0], [0, 0]], [rc, rc, rc, rc]);
      tri(c.roofs, [P(hw + o, -hd - o, yt - 0.3), P(hw + o, hd + o, yt - 0.3), P(ru, 0, ridge)], scale(rc, 0.9));
      tri(c.roofs, [P(-hw - o, hd + o, yt - 0.3), P(-hw - o, -hd - o, yt - 0.3), P(-ru, 0, ridge)], scale(rc, 0.9));
    }
    return ridge;
  };

  /** Footprint is clear of every road, other buildings and the water. */
  const fits = (cx: number, cz: number, ang: number, W: number, D: number, clear = WALL + 1.8) => {
    const ax = Math.cos(ang), az = Math.sin(ang), bx = -az, bz = ax;
    let lo = Infinity, hi = -Infinity;
    for (const u of [-0.5, 0, 0.5])
      for (const v of [-0.5, 0, 0.5]) {
        const x = cx + ax * u * W + bx * v * D, z = cz + az * u * W + bz * v * D;
        const rd = w.roadDistance(x, z);
        if (rd.d < clear || w.isTaken(x, z)) return false;
        if (st.clearing && rd.i >= 0 && st.clearing(x, z, tr.samples[rd.i].x, tr.samples[rd.i].z)) return false;
        const g = ground(x, z);
        if (st.waterY !== undefined && g < st.waterY + 0.4) return false;
        lo = Math.min(lo, g); hi = Math.max(hi, g);
      }
    return hi - lo < 7;
  };
  const claim = (cx: number, cz: number, ang: number, W: number, D: number) => {
    const ax = Math.cos(ang), az = Math.sin(ang), bx = -az, bz = ax;
    for (let u = -W / 2; u <= W / 2 + 0.1; u += 3)
      for (let v = -D / 2; v <= D / 2 + 0.1; v += 3) w.occupy(cx + ax * u + bx * v, cz + az * u + bz * v, 2.5);
  };
  /** Nearest spot to (x, z) at least `clear` metres from the road. */
  const spot = (x: number, z: number, clear: number): [number, number] => {
    for (let r = 0; r < 400; r += 6)
      for (let a = 0; a < 12; a++) {
        const px = x + Math.cos(a * 0.52) * r, pz = z + Math.sin(a * 0.52) * r;
        if (w.roadDistance(px, pz).d > clear && !w.isTaken(px, pz)) return [px, pz];
        if (r === 0) break;
      }
    return [x, z];
  };

  // ---------------------------------------------------------- generic parts
  /** Frustum / cone / prism (sides >= 3) standing on y0. */
  const prism = (mb: MeshBuilder, x: number, y0: number, z: number, r0: number, r1: number, h: number, sides: number, col: Col, rot = 0) => {
    for (let k = 0; k < sides; k++) {
      const a0 = rot + (k / sides) * Math.PI * 2, a1 = rot + ((k + 1) / sides) * Math.PI * 2;
      const am = (a0 + a1) / 2;
      const L = faceLight(Math.cos(am), Math.sin(am));
      const cc = scale(col, L);
      quad(mb, [[x + Math.cos(a1) * r0, y0, z + Math.sin(a1) * r0], [x + Math.cos(a0) * r0, y0, z + Math.sin(a0) * r0],
        [x + Math.cos(a0) * r1, y0 + h, z + Math.sin(a0) * r1], [x + Math.cos(a1) * r1, y0 + h, z + Math.sin(a1) * r1]],
        [[0, h / 4], [1, h / 4], [1, 0], [0, 0]], [cc, cc, cc, cc]);
    }
  };
  /** Low-poly dome. */
  const dome = (mb: MeshBuilder, x: number, y0: number, z: number, r: number, col: Col, rings = 4, sides = 12) => {
    for (let j = 0; j < rings; j++) {
      const p0 = (j / rings) * Math.PI / 2, p1 = ((j + 1) / rings) * Math.PI / 2;
      prism(mb, x, y0 + Math.sin(p0) * r, z, Math.cos(p0) * r, Math.cos(p1) * r, (Math.sin(p1) - Math.sin(p0)) * r, sides, scale(col, 0.95 + j * 0.06));
    }
  };
  /** Oriented solid box (no roof styling), for walls, hulls, decks. */
  const obox = (mb: MeshBuilder, cx: number, cz: number, ang: number, W: number, D: number, y0: number, y1: number, col: Col) => {
    const ax = Math.cos(ang), az = Math.sin(ang), bx = -az, bz = ax;
    const P = (u: number, v: number, y: number): P3 => [cx + ax * u + bx * v, y, cz + az * u + bz * v];
    const hw = W / 2, hd = D / 2;
    const faces: [number, number, number, number][] = [[-hw, -hd, hw, -hd], [hw, -hd, hw, hd], [hw, hd, -hw, hd], [-hw, hd, -hw, -hd]];
    for (const [u0, v0, u1, v1] of faces) {
      const len = Math.hypot(u1 - u0, v1 - v0);
      const nu = (v1 - v0) / len, nv = -(u1 - u0) / len;
      const cc = scale(col, faceLight(ax * nu + bx * nv, az * nu + bz * nv));
      quad(mb, [P(u0, v0, y0), P(u1, v1, y0), P(u1, v1, y1), P(u0, v0, y1)], [[0, (y1 - y0) / 4], [len / 4, (y1 - y0) / 4], [len / 4, 0], [0, 0]], [cc, cc, cc, cc]);
    }
    const tc = scale(col, 0.5);
    quad(mb, [P(-hw, -hd, y1), P(hw, -hd, y1), P(hw, hd, y1), P(-hw, hd, y1)], [[0, 0], [W / 4, 0], [W / 4, D / 4], [0, D / 4]], [tc, tc, tc, tc]);
  };
  const glows: MeshBuilder = new MeshBuilder();
  /** Night halo: three crossed additive cards. */
  const halo = (x: number, y: number, z: number, size: number, col: Col) => {
    const h = size / 2;
    const cards: P3[][] = [
      [[x - h, y - h, z], [x + h, y - h, z], [x + h, y + h, z], [x - h, y + h, z]],
      [[x, y - h, z - h], [x, y - h, z + h], [x, y + h, z + h], [x, y + h, z - h]],
      [[x - h, y, z - h], [x + h, y, z - h], [x + h, y, z + h], [x - h, y, z + h]],
    ];
    for (const p of cards) quad(glows, p, [[0, 0], [1, 0], [1, 1], [0, 1]], [col, col, col, col]);
  };

  // -------------------------------------------------------------- landmarks
  const tr = w.track;
  if (st.id === 'vodno') vodno();
  if (st.id === 'beograd') beograd();
  if (st.id === 'zagreb') zagreb();
  if (st.id === 'mostar') mostar();
  if (st.id === 'bled') bled();
  if (st.id === 'kotor') kotor();

  // ------------------------------------------------------ roadside buildings
  const sc = st.scenery;
  if (sc.style !== 'none') {
    const S = STYLES[sc.style];
    const step = tr.length / tr.count;
    const weight = (x: number, z: number) => {
      if (st.id === 'kotor') return z < -30 && x > -420 && x < 260 ? 2.4 : 0.35;
      if (st.id === 'mostar') return z > -380 && z < 260 ? 2 : 0.6;
      return 1;
    };
    for (const side of [-1, 1]) {
      let d = 26;
      while (d < tr.length - 26) {
        const W = rand(S.w);
        const s = tr.at(Math.round(d / step));
        if (R() < sc.houses * weight(s.x, s.z)) {
          const D = rand(S.d), H = rand(S.h);
          const set = S.setback + (sc.style === 'chalet' ? R() * 25 : R() * 1.2);
          const lat = side * (WALL + set + D / 2);
          const cx = s.x + s.rx * lat, cz = s.z + s.rz * lat;
          const ang = Math.atan2(s.tz, s.tx);
          if (fits(cx, cz, ang, W, D)) {
            claim(cx, cz, ang, W, D);
            building(cx, cz, ang, W, D, H, pick(S.walls), pick(S.roof), S.roofKind, S.pitch, { lit: true });
            // a second row behind makes a street rather than a fence
            if ((sc.style === 'city' || sc.style === 'old' || sc.style === 'coast') && R() < 0.8) {
              const D2 = rand(S.d), H2 = rand(S.h) * (sc.style === 'city' ? 1.6 : 1.1);
              const lat2 = lat + side * (D / 2 + 5 + D2 / 2);
              const x2 = s.x + s.rx * lat2, z2 = s.z + s.rz * lat2;
              if (fits(x2, z2, ang, W, D2, WALL + 6)) {
                claim(x2, z2, ang, W, D2);
                building(x2, z2, ang, W, D2, H2, pick(S.walls), pick(S.roof), S.roofKind, S.pitch, { lit: true });
              }
            }
          }
        }
        d += W + 1.5 + R() * 3;
      }
    }
    // fill the blocks between the roads
    if (sc.style === 'city' || sc.style === 'old') {
      for (let k = 0; k < 2600; k++) {
        const x = -780 + R() * 1560, z = -690 + R() * 1570;
        const rd = w.roadDistance(x, z);
        if (rd.d < WALL + 16) continue;
        const s = rd.i >= 0 ? tr.samples[rd.i] : null;
        const ang = s ? Math.atan2(s.tz, s.tx) : 0;
        const W = rand(S.w) * 1.2, D = rand(S.d) * 1.3, H = rand(S.h) * (sc.style === 'city' ? 1.4 + R() * 0.8 : 1);
        if (!fits(x, z, ang, W, D, WALL + 12)) continue;
        claim(x, z, ang, W, D);
        building(x, z, ang, W, D, H, pick(S.walls), pick(S.roof), S.roofKind, S.pitch, { lit: true });
      }
      // the rest of the city out to the horizon
      for (let k = 0; k < 700; k++) {
        const a = R() * Math.PI * 2, r = 950 + R() * 1700;
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (st.id === 'zagreb' && z < -1250) continue;
        if (st.id === 'beograd' && z < -380) continue; // river + New Belgrade handled below
        const g = baseHeight(x, z);
        const H = rand(S.h) * (sc.style === 'city' ? 1.3 + R() : 1);
        building(x, z, R() * Math.PI, rand(S.w) * 1.5, rand(S.d) * 1.5, H, pick(S.walls), pick(S.roof), S.roofKind, S.pitch, { lit: true, y0: g });
      }
    }
  }

  // ---------------------------------------------------------- street lamps
  if (w.lamps.length) {
    const poles = new MeshBuilder(), heads = new MeshBuilder();
    for (const [hx, hy, hz] of w.lamps) {
      const nearest = w.roadDistance(hx, hz);
      const s = tr.samples[Math.max(0, nearest.i)];
      const side = (hx - s.x) * s.rx + (hz - s.z) * s.rz > 0 ? 1 : -1;
      const px = hx + s.rx * side * 2.6, pz = hz + s.rz * side * 2.6;
      const gy = ground(px, pz);
      poles.box(px, (gy + hy) / 2, pz, 0.2, hy - gy + 0.2, 0.2, [0.32, 0.33, 0.35]);
      // arm reaching over the kerb
      obox(poles, (px + hx) / 2, (pz + hz) / 2, Math.atan2(hz - pz, hx - px), 2.8, 0.14, hy - 0.05, hy + 0.12, [0.32, 0.33, 0.35]);
      heads.box(hx, hy - 0.12, hz, 0.8, 0.22, 0.45, night ? [0.5, 0.42, 0.3] : [0.55, 0.55, 0.55]);
      if (night) halo(hx, hy - 0.4, hz, 7, scale(LAMP_RGB, 0.55));
    }
    add(poles, M.worldMaterial(tex.white), layers.world, 'lampPoles');
    add(heads, M.worldMaterial(tex.white, 0, false, night ? 1 : 0), layers.world, 'lampHeads');
  }

  // ------------------------------------------------------------------ water
  if (st.waterY !== undefined) {
    const water = new MeshBuilder();
    const col = WATER[st.id] ?? [0.2, 0.3, 0.35];
    const E = 4200, N = 12;
    for (let j = 0; j <= N; j++)
      for (let i = 0; i <= N; i++) water.v(-E + (i / N) * 2 * E, st.waterY, -E + (j / N) * 2 * E, 0, 1, 0, 0, 0, col[0], col[1], col[2], 0);
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const a = j * (N + 1) + i;
        water.quad(a, a + N + 1, a + N + 2, a + 1);
      }
    add(water, M.waterMaterial(tex.puddle), layers.world, 'water', false);
  }

  // ------------------------------------------- corner chevrons (open roads)
  if (sc.style !== 'city' && sc.style !== 'old') {
    const chev = new MeshBuilder();
    let last = -99;
    for (let i = 0; i < tr.count; i++) {
      const s = tr.samples[i];
      if (Math.abs(s.k) < 1 / 70 || i - last < 5) continue;
      last = i;
      const side = s.k > 0 ? -1 : 1; // outside of the bend
      const lat = side * (WALL + 0.9);
      const x = s.x + s.rx * lat, z = s.z + s.rz * lat;
      if (w.roadDistance(x, z).d < WALL) continue;
      const y = ground(x, z);
      const pw = 2.4, ph = 1.0, y0 = Math.max(y, s.y) + 1.0;
      // board faces drivers approaching the bend; arrows point into it
      const sa = tr.at(i - 14);
      const ex = sa.rx * pw / 2, ez = sa.rz * pw / 2;
      const u0 = s.k > 0 ? 0 : 1, u1 = 1 - u0;
      const g = w.glow(x, z) * 0.5;
      const cc = [0.55 + g, 0.55 + g, 0.55 + g];
      quad(chev, [[x - ex, y0, z - ez], [x + ex, y0, z + ez], [x + ex, y0 + ph, z + ez], [x - ex, y0 + ph, z - ez]], [[u0, 1], [u1, 1], [u1, 0], [u0, 0]], [cc, cc, cc, cc]);
      for (const o of [-0.8, 0.8]) get(x, z).plain.box(x + ex * o * 0.8, (y + y0) / 2, z + ez * o * 0.8, 0.1, y0 - y + 0.3, 0.1, [0.4, 0.4, 0.42]);
    }
    add(chev, M.worldMaterial(tex.chevron, 0, true), layers.world, 'chevrons');
  }

  const facade = M.worldMaterial(tex.facade, 0, true);
  const roofMat = M.worldMaterial(tex.roof, 0, true);
  const litMat = M.worldMaterial(tex.windows, 0.5, true, 1);
  const stoneMat = M.worldMaterial(tex.rock, 0, true);
  const plainMat = M.worldMaterial(tex.white, 0, true);
  for (const c of chunks.values()) {
    add(c.walls, facade, layers.world, 'buildings');
    add(c.roofs, roofMat, layers.world, 'roofs');
    add(c.lit, litMat, layers.world, 'litWindows');
    add(c.stone, stoneMat, layers.world, 'stonework');
    add(c.plain, plainMat, layers.world, 'painted');
  }
  if (glows.vertexCount) add(glows, M.glowMaterial(), layers.world, 'halos', false);

  // ======================================================== per-stage pieces
  function vodno() {
    const far: Chunk = { walls: new MeshBuilder(), roofs: new MeshBuilder(), lit: new MeshBuilder(), stone: new MeshBuilder(), plain: new MeshBuilder() };
    chunks.set('far', far);
    const VY = -152;
    const riverZ = (x: number) => -1650 + Math.sin(x * 0.0015) * 120;
    // Skopje on the valley floor: socialist slabs in the centre, red-roofed
    // houses towards the edges
    for (let k = 0; k < 2200; k++) {
      // denser towards the centre on both banks of the Vardar
      const x = (R() - 0.5) * (R() < 0.6 ? 3000 : 5600), z = -1150 - (R() < 0.6 ? 300 + R() * 900 : R() * 2000);
      if (Math.abs(z - riverZ(x)) < 60) continue;
      if (Math.hypot(x + 120, z + 1790) < 110) continue; // Kale
      const centre = Math.exp(-((x - 100) ** 2) / (1400 * 1400)) * Math.exp(-((z + 1700) ** 2) / (700 * 700));
      const slab = R() < 0.15 + centre * 0.55;
      const ang = Math.floor(R() * 4) * (Math.PI / 2) + (R() - 0.5) * 0.3;
      if (slab) building(x, z, ang, 24 + R() * 46, 12 + R() * 6, 18 + R() * 40 * (0.4 + centre), pick(STYLES.city.walls), [0.42, 0.42, 0.44], 'flat', 0, { y0: VY, chunk: far });
      else building(x, z, ang, 9 + R() * 8, 8 + R() * 4, 6 + R() * 5, pick(STYLES.old.walls), pick(STYLES.old.roof), 'gable', 0.45, { y0: VY, chunk: far });
    }
    // the Vardar, reflecting the sky
    const river = new MeshBuilder();
    for (let i = 0; i <= 90; i++) {
      const x = -2900 + i * 65, z = riverZ(x);
      river.v(x, VY + 0.6, z - 32, 0, 1, 0, 0, 0, 0.22, 0.32, 0.3, 0);
      river.v(x, VY + 0.6, z + 32, 0, 1, 0, 0, 0, 0.22, 0.32, 0.3, 0);
      if (i > 0) river.quad((i - 1) * 2, (i - 1) * 2 + 1, i * 2 + 1, i * 2);
    }
    add(river, M.waterMaterial(tex.puddle), layers.world, 'vardar', false);
    // the Stone Bridge
    const sbx = -60, sbz = riverZ(sbx);
    obox(far.stone, sbx, sbz, Math.PI / 2, 92, 7, VY + 4, VY + 6, [0.82, 0.78, 0.7]);
    for (let p = -2; p <= 2; p++) obox(far.stone, sbx, sbz + p * 16, 0, 9, 5, VY - 1, VY + 4, [0.78, 0.74, 0.66]);
    // Kale fortress on its low hill north of the river
    const kx = -120, kz = -1790;
    const kc = [0.84, 0.78, 0.66];
    for (let k = 0; k < 12; k++) {
      const a0 = (k / 12) * Math.PI * 2, a1 = ((k + 1) / 12) * Math.PI * 2;
      const x0 = kx + Math.cos(a0) * 90, z0 = kz + Math.sin(a0) * 55, x1 = kx + Math.cos(a1) * 90, z1 = kz + Math.sin(a1) * 55;
      obox(far.stone, (x0 + x1) / 2, (z0 + z1) / 2, Math.atan2(z1 - z0, x1 - x0), Math.hypot(x1 - x0, z1 - z0), 3, VY, VY + 14, kc);
      obox(far.stone, x0, z0, a0, 9, 9, VY, VY + 20, kc);
    }
    obox(far.plain, kx, kz, 0, 170, 100, VY - 2, VY + 6, [0.5, 0.56, 0.36]);

    // Millennium Cross on Krstovar: a 66 m steel lattice
    const cx = 60, cz = 780, cy = baseHeight(cx, cz) - 2;
    const steel = [0.86, 0.86, 0.9];
    const lattice = (x0: number, z0: number, y0: number, sx: number, sy: number, sz: number) => {
      // four corner members + ties every 5 m
      const hx = sx / 2, hz = sz / 2, m = 0.7;
      for (const [ox, oz] of [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]]) far.plain.box(x0 + ox, y0 + sy / 2, z0 + oz, m, sy, m, steel);
      for (let y = 0; y <= sy; y += 5) {
        far.plain.box(x0, y0 + y, z0 - hz, sx, 0.4, 0.4, steel);
        far.plain.box(x0, y0 + y, z0 + hz, sx, 0.4, 0.4, steel);
        far.plain.box(x0 - hx, y0 + y, z0, 0.4, 0.4, sz, steel);
        far.plain.box(x0 + hx, y0 + y, z0, 0.4, 0.4, sz, steel);
      }
    };
    lattice(cx, cz, cy, 6, 66, 6);
    const arm = (sx: number) => {
      const hx = sx / 2, m = 0.7;
      for (const oy of [43, 49]) for (const oz of [-3, 3]) far.plain.box(cx, cy + oy, cz + oz, sx, m, m, steel);
      for (let x = -hx; x <= hx; x += 5) {
        far.plain.box(cx + x, cy + 46, cz - 3, 0.4, 6, 0.4, steel);
        far.plain.box(cx + x, cy + 46, cz + 3, 0.4, 6, 0.4, steel);
      }
    };
    arm(40);
    building(cx, cz + 18, 0, 22, 12, 5, [0.92, 0.92, 0.9], [0.4, 0.4, 0.42], 'flat', 0, { y0: cy, mb: 'plain', chunk: far });

    // Sredno Vodno mountain hut
    const s1 = tr.at(Math.floor(tr.count * 0.03));
    const hx = s1.x + s1.rx * (WALL + 24), hz = s1.z + s1.rz * (WALL + 24);
    const hang = Math.atan2(s1.tz, s1.tx);
    w.occupy(hx, hz, 12);
    building(hx, hz, hang, 16, 10, 5, [0.86, 0.74, 0.56], [0.55, 0.26, 0.2], 'gable', 0.5, { mb: 'plain' });
    const hy = ground(hx, hz);
    obox(get(hx, hz).plain, hx - s1.rx * 8, hz - s1.rz * 8, hang, 14, 5, hy - 0.5, hy + 0.3, [0.5, 0.38, 0.26]); // terrace

    // cable car from Sredno Vodno up to the cross
    const A: [number, number] = [hx + s1.tx * 20, hz + s1.tz * 20], B: [number, number] = [cx - 14, cz - 30];
    const L = Math.hypot(B[0] - A[0], B[1] - A[1]);
    const dx = (B[0] - A[0]) / L, dz = (B[1] - A[1]) / L, px = -dz, pz = dx;
    const nP = 6;
    const pyl: P3[] = [];
    for (let p = 0; p <= nP; p++) {
      let x = A[0] + dx * (L * p) / nP, z = A[1] + dz * (L * p) / nP;
      for (let k = 0; k < 20 && w.roadDistance(x, z).d < WALL + 5; k++) { x += px * 4; z += pz * 4; }
      pyl.push([x, ground(x, z), z]);
    }
    // stations are low; the towers in between grow until the rope clears the slope
    const top = pyl.map((p, i) => p[1] + (i === 0 || i === nP ? 9 : 22));
    for (let pass = 0; pass < 4; pass++)
      for (let p = 0; p < nP; p++) {
        let need = 0;
        for (let t = 0.1; t < 1; t += 0.1) {
          const x = pyl[p][0] + (pyl[p + 1][0] - pyl[p][0]) * t, z = pyl[p][2] + (pyl[p + 1][2] - pyl[p][2]) * t;
          need = Math.max(need, ground(x, z) + 10 - (top[p] + (top[p + 1] - top[p]) * t - 4 * Math.sin(t * Math.PI)));
        }
        if (need <= 0) continue;
        const a = p > 0, b = p + 1 < nP;
        if (a && b) { top[p] += need; top[p + 1] += need; } else if (a) top[p] += need * 2; else if (b) top[p + 1] += need * 2;
      }
    for (let i = 1; i < nP; i++) top[i] = Math.min(top[i], pyl[i][1] + 45);
    const pc = [0.72, 0.72, 0.74];
    const rope = get(cx, cz).plain;
    pyl.forEach((p, i) => {
      const end = i === 0 || i === nP;
      if (end) building(p[0], p[2], Math.atan2(dz, dx), 14, 9, top[i] - p[1] - 1, [0.86, 0.84, 0.8], [0.42, 0.42, 0.44], 'flat', 0, { mb: 'plain' });
      else prism(get(p[0], p[2]).plain, p[0], p[1], p[2], 1.6, 0.7, top[i] - p[1], 4, pc, Math.PI / 4);
      obox(get(p[0], p[2]).plain, p[0], p[2], Math.atan2(pz, px), 8, 1, top[i] - 0.6, top[i] + 0.4, pc);
      w.occupy(p[0], p[2], 4);
    });
    for (const off of [-3.5, 3.5]) {
      for (let p = 0; p < nP; p++)
        for (let k = 0; k < 8; k++) {
          const t0 = k / 8, t1 = (k + 1) / 8;
          const P = (t: number): P3 => [pyl[p][0] + (pyl[p + 1][0] - pyl[p][0]) * t + px * off, top[p] + (top[p + 1] - top[p]) * t - 4 * Math.sin(t * Math.PI), pyl[p][2] + (pyl[p + 1][2] - pyl[p][2]) * t + pz * off];
          const a = P(t0), b = P(t1), c = [0.2, 0.2, 0.22];
          quad(rope, [[a[0], a[1] - 0.08, a[2]], [b[0], b[1] - 0.08, b[2]], [b[0], b[1] + 0.08, b[2]], [a[0], a[1] + 0.08, a[2]]], [[0, 0], [1, 0], [1, 1], [0, 1]], [c, c, c, c]);
        }
    }
    // red cabins, up on one rope and down on the other
    for (let k = 0; k < 8; k++) {
      const p = Math.floor(R() * nP), t = 0.2 + R() * 0.6, off = k % 2 ? 3.5 : -3.5;
      const x = pyl[p][0] + (pyl[p + 1][0] - pyl[p][0]) * t + px * off, z = pyl[p][2] + (pyl[p + 1][2] - pyl[p][2]) * t + pz * off;
      const y = top[p] + (top[p + 1] - top[p]) * t - 4 * Math.sin(t * Math.PI);
      const cab = get(x, z).plain;
      cab.box(x, y - 1.5, z, 0.12, 3, 0.12, [0.3, 0.3, 0.3]);
      obox(cab, x, z, Math.atan2(dz, dx), 2.2, 2, y - 5.2, y - 3, [0.86, 0.14, 0.12]);
      obox(cab, x, z, Math.atan2(dz, dx), 2.3, 2.1, y - 4.3, y - 3.6, [0.2, 0.24, 0.3]);
    }

    // wildflower meadow on the open ridge by the start
    const meadow = new MeshBuilder();
    for (let k = 0; k < 2600; k++) {
      const x = -750 + R() * 1500, z = -520 + R() * 260;
      const d = w.roadDistance(x, z).d;
      if (d < WALL + 0.8 || d > WALL + 70 || w.isTaken(x, z)) continue;
      const y = ground(x, z), sz = 0.7 + R() * 0.9, a = R() * Math.PI;
      const flower = R() < 0.3;
      const col = flower ? pick([[1.0, 0.9, 0.35], [1.0, 1.0, 1.0], [0.85, 0.5, 0.9], [1.0, 0.45, 0.35]]) : [0.75, 0.82, 0.45];
      for (const r of [a, a + Math.PI / 2]) {
        const ex = Math.cos(r) * sz / 2, ez = Math.sin(r) * sz / 2;
        quad(meadow, [[x - ex, y - 0.05, z - ez], [x + ex, y - 0.05, z + ez], [x + ex, y + sz * 0.6, z + ez], [x - ex, y + sz * 0.6, z - ez]], [[0, 1], [1, 1], [1, 0], [0, 0]],
          [scale(col, 0.32), scale(col, 0.32), scale(col, 0.5), scale(col, 0.5)]);
      }
    }
    add(meadow, M.worldMaterial(tex.bush, 0.5, true), layers.world, 'meadow');
  }

  function beograd() {
    // New Belgrade across the Sava: long socialist slabs, windows lit at night
    for (let k = 0; k < 170; k++) {
      const x = -1700 + R() * 3400, z = -640 - R() * 1100;
      const W = 40 + R() * 40, D = 12 + R() * 5, H = 22 + R() * 40;
      building(x, z, R() < 0.5 ? 0 : Math.PI / 2, W, D, H, pick(STYLES.city.walls), [0.4, 0.4, 0.42], 'flat', 0, { lit: true, y0: baseHeight(x, z) });
    }
    // Western City Gate: two towers joined by a bridge, round restaurant on top
    const gx = -260, gz = -980, gy = baseHeight(gx, gz);
    const grey = [0.66, 0.64, 0.62];
    building(gx - 22, gz, 0.3, 20, 22, 115, grey, grey, 'flat', 0, { lit: true, y0: gy });
    building(gx + 24, gz + 8, 0.3, 18, 20, 92, grey, grey, 'flat', 0, { lit: true, y0: gy });
    obox(get(gx, gz).plain, gx + 1, gz + 4, 0.3, 30, 9, gy + 82, gy + 92, [0.5, 0.48, 0.46]);
    prism(get(gx, gz).plain, gx - 22, gy + 115, gz, 9, 10, 7, 10, [0.55, 0.5, 0.45]);
    if (night) halo(gx - 22, gy + 125, gz, 6, [0.9, 0.1, 0.1]);
    // Avala TV tower on its hill to the south
    const ax = 400, az = 3200, ay = baseHeight(ax, az);
    prism(get(ax, az).plain, ax, ay, az, 7, 3.2, 120, 3, [0.78, 0.78, 0.8]);
    prism(get(ax, az).plain, ax, ay + 118, az, 6.5, 6.5, 10, 8, [0.55, 0.56, 0.6]);
    prism(get(ax, az).plain, ax, ay + 128, az, 1.2, 0.4, 70, 4, [0.9, 0.3, 0.25]);
    if (night) halo(ax, ay + 200, az, 14, [0.9, 0.12, 0.1]);
    // a bridge over the Sava from the quay
    const bxp = 140;
    const deck = get(bxp, -500).plain;
    obox(deck, bxp, -495, Math.PI / 2, 320, 18, 6.2, 7.4, [0.6, 0.6, 0.62]);
    for (let z = -380; z > -640; z -= 60) obox(deck, bxp, z, 0, 6, 10, -8, 6.2, [0.55, 0.55, 0.56]);
    obox(deck, bxp, -470, 0, 3, 3, 7.4, 120, [0.85, 0.85, 0.88]); // pylon
    for (let z = -345; z > -650; z -= 22) {
      for (const sd of [-1, 1]) {
        const lx = bxp + sd * 8;
        deck.box(lx, 11, z, 0.2, 8, 0.2, [0.35, 0.35, 0.36]);
        if (night) halo(lx, 15, z, 6, scale(LAMP_RGB, 0.55));
      }
    }
    // Temple of Saint Sava: a white cube under a great dome
    const [tx, tz] = spot(-430, 560, 75);
    const ty = ground(tx, tz);
    w.occupy(tx, tz, 46);
    const marble = [0.95, 0.94, 0.9];
    building(tx, tz, 0, 62, 62, 34, marble, marble, 'flat', 0, { y0: ty, mb: 'plain' });
    prism(get(tx, tz).plain, tx, ty + 34, tz, 20, 20, 14, 16, marble);
    dome(get(tx, tz).plain, tx, ty + 48, tz, 20, [0.62, 0.7, 0.66]);
    prism(get(tx, tz).plain, tx, ty + 68, tz, 2.5, 0.2, 10, 6, [0.95, 0.8, 0.3]);
    for (const [ox, oz] of [[-31, 0], [31, 0], [0, -31], [0, 31]]) dome(get(tx, tz).plain, tx + ox, ty + 28, tz + oz, 10, [0.62, 0.7, 0.66], 3, 10);
  }

  function zagreb() {
    // Cathedral on Kaptol: long nave and two needle spires
    const [cx, cz] = spot(-60, 430, 48);
    const cy = ground(cx, cz);
    w.occupy(cx, cz, 36);
    const stone = [0.92, 0.88, 0.8];
    building(cx, cz + 10, Math.PI / 2, 60, 22, 24, stone, [0.5, 0.52, 0.48], 'gable', 0.55, { y0: cy, mb: 'stone' });
    for (const sd of [-1, 1]) {
      const sx = cx + sd * 6;
      obox(get(cx, cz).stone, sx, cz - 24, 0, 8, 8, cy, cy + 62, stone);
      prism(get(cx, cz).stone, sx, cy + 62, cz - 24, 5.4, 0.3, 46, 8, stone, Math.PI / 8);
    }
    // Sljeme TV tower on Medvednica
    const sx = 260, sz = -2900, sy = baseHeight(sx, sz);
    prism(get(sx, sz).plain, sx, sy, sz, 4, 2, 150, 6, [0.85, 0.85, 0.86]);
    prism(get(sx, sz).plain, sx, sy + 110, sz, 6, 6, 8, 8, [0.85, 0.3, 0.25]);
    // two blue trams waiting beside the start straight
    for (let k = 0; k < 2; k++) {
      const s = tr.at(40 + k * 14);
      const lat = WALL + 2.6;
      const x = s.x + s.rx * lat, z = s.z + s.rz * lat;
      const ang = Math.atan2(s.tz, s.tx);
      w.occupy(x, z, 8);
      const y = ground(x, z);
      obox(get(x, z).plain, x, z, ang, 15, 2.4, y + 0.4, y + 3.2, [0.14, 0.34, 0.78]);
      obox(get(x, z).plain, x, z, ang, 15.2, 2.5, y + 1.6, y + 2.6, [0.08, 0.1, 0.16]);
      obox(get(x, z).plain, x, z, ang, 14, 2.2, y + 3.2, y + 3.5, [0.9, 0.9, 0.92]);
    }
  }

  function mostar() {
    // Stari Most: a single humped stone arch high over the emerald Neretva
    const rx = -15, zb = -60, xr = 44, hw = 2.3;
    const mb = get(rx, zb).stone;
    const N = 28;
    const yd = (t: number) => 3 + 9 * (1 - t * t);
    const yi = (t: number) => -7 + 17 * Math.sqrt(Math.max(0, 1 - (t * 1.04) ** 2));
    const stoneC = [0.95, 0.9, 0.8];
    for (let i = 0; i < N; i++) {
      const t0 = -1 + (2 * i) / N, t1 = -1 + (2 * (i + 1)) / N;
      const x0 = rx + t0 * xr, x1 = rx + t1 * xr;
      const k = faceLight(0, -1), k2 = faceLight(0, 1);
      quad(mb, [[x0, yi(t0), zb - hw], [x1, yi(t1), zb - hw], [x1, yd(t1) + 1, zb - hw], [x0, yd(t0) + 1, zb - hw]], [[0, 2], [1, 2], [1, 0], [0, 0]], [scale(stoneC, k), scale(stoneC, k), scale(stoneC, k), scale(stoneC, k)]);
      quad(mb, [[x1, yi(t1), zb + hw], [x0, yi(t0), zb + hw], [x0, yd(t0) + 1, zb + hw], [x1, yd(t1) + 1, zb + hw]], [[0, 2], [1, 2], [1, 0], [0, 0]], [scale(stoneC, k2), scale(stoneC, k2), scale(stoneC, k2), scale(stoneC, k2)]);
      const top = scale(stoneC, 0.55), under = scale(stoneC, 0.3);
      quad(mb, [[x0, yd(t0), zb - hw + 0.4], [x1, yd(t1), zb - hw + 0.4], [x1, yd(t1), zb + hw - 0.4], [x0, yd(t0), zb + hw - 0.4]], [[0, 0], [1, 0], [1, 1], [0, 1]], [top, top, top, top]);
      quad(mb, [[x1, yi(t1), zb - hw], [x0, yi(t0), zb - hw], [x0, yi(t0), zb + hw], [x1, yi(t1), zb + hw]], [[0, 0], [1, 0], [1, 1], [0, 1]], [under, under, under, under]);
    }
    // Halebija and Tara towers guarding both ends
    for (const sd of [-1, 1]) {
      const tx = rx + sd * (xr + 5), ty = ground(tx, zb);
      w.occupy(tx, zb, 7);
      building(tx, zb, 0, 8, 8, 15, stoneC, [0.5, 0.5, 0.52], 'hip', 0.6, { y0: ty, mb: 'stone' });
    }
    // mosques: dome + slender minaret with a pencil cap
    for (const [mx0, mz0] of [[-150, -40], [-190, 170], [-130, -280], [-260, 40]]) {
      const [mx, mz] = spot(mx0, mz0, WALL + 14);
      const my = ground(mx, mz);
      w.occupy(mx, mz, 12);
      const white = [0.95, 0.93, 0.88];
      building(mx, mz, 0, 14, 14, 8, white, white, 'flat', 0, { y0: my, mb: 'plain' });
      dome(get(mx, mz).plain, mx, my + 8, mz, 6.5, [0.55, 0.57, 0.6], 3, 10);
      const nx = mx + 9, nz = mz - 6;
      prism(get(mx, mz).plain, nx, my, nz, 1.5, 1.2, 28, 8, white);
      prism(get(mx, mz).plain, nx, my + 20, nz, 2.0, 2.0, 1.2, 8, [0.8, 0.78, 0.74]);
      prism(get(mx, mz).plain, nx, my + 28, nz, 1.3, 0.05, 6, 8, [0.45, 0.47, 0.5]);
    }
  }

  function bled() {
    // the island church of the Assumption: white nave, tall bell tower
    const ix = -90, iz = 40, iy = ground(ix, iz);
    w.occupy(ix, iz, 14);
    const white = [0.97, 0.96, 0.92];
    building(ix + 3, iz, 0, 16, 8, 8, white, [0.52, 0.3, 0.24], 'gable', 0.6, { y0: iy, mb: 'plain' });
    obox(get(ix, iz).plain, ix - 8, iz, 0, 5, 5, iy, iy + 22, white);
    prism(get(ix, iz).plain, ix - 8, iy + 22, iz, 3.6, 0.2, 13, 4, [0.4, 0.28, 0.22], Math.PI / 4);
    // Bled castle on its cliff: ring wall, keep and red roofs
    const kx = 60, kz = -420, ky = ground(kx, kz);
    w.occupy(kx, kz, 30);
    const wallC = [0.9, 0.87, 0.8];
    for (let k = 0; k < 10; k++) {
      const a0 = (k / 10) * Math.PI * 2, a1 = ((k + 1) / 10) * Math.PI * 2;
      const x0 = kx + Math.cos(a0) * 22, z0 = kz + Math.sin(a0) * 16, x1 = kx + Math.cos(a1) * 22, z1 = kz + Math.sin(a1) * 16;
      const y = Math.min(ground(x0, z0), ground(x1, z1));
      obox(get(kx, kz).stone, (x0 + x1) / 2, (z0 + z1) / 2, Math.atan2(z1 - z0, x1 - x0), Math.hypot(x1 - x0, z1 - z0) + 1, 1.6, y - 4, ky + 6, wallC);
    }
    building(kx - 6, kz - 4, 0.2, 18, 9, 9, white, [0.8, 0.36, 0.26], 'gable', 0.55, { y0: ky, mb: 'plain' });
    building(kx + 10, kz + 5, 0.2, 7, 7, 17, wallC, [0.8, 0.36, 0.26], 'hip', 0.8, { y0: ky, mb: 'stone' });
  }

  function kotor() {
    // Cathedral of Saint Tryphon: two towers and a rose-window front
    const [cx, cz] = spot(-40, -55, WALL + 12);
    const cy = ground(cx, cz);
    w.occupy(cx, cz, 18);
    const stoneC = [0.93, 0.88, 0.78];
    building(cx, cz + 10, Math.PI / 2, 22, 12, 13, stoneC, [0.82, 0.42, 0.3], 'gable', 0.45, { y0: cy, mb: 'stone' });
    for (const sd of [-1, 1]) {
      obox(get(cx, cz).stone, cx + sd * 7, cz - 2, 0, 5.5, 5.5, cy, cy + 26, stoneC);
      prism(get(cx, cz).stone, cx + sd * 7, cy + 26, cz - 2, 3.9, 0.3, 6, 4, [0.8, 0.4, 0.3], Math.PI / 4);
    }
    // town walls zig-zagging up the mountain to the fortress of San Giovanni
    const path: [number, number][] = [[-110, -95], [-60, -40], [-110, 40], [-30, 90], [-90, 150], [-10, 200], [-60, 250]];
    const wallC = [0.86, 0.82, 0.72];
    for (let p = 0; p < path.length - 1; p++) {
      const [x0, z0] = path[p], [x1, z1] = path[p + 1];
      const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 6);
      for (let k = 0; k < n; k++) {
        const ax0 = x0 + ((x1 - x0) * k) / n, az0 = z0 + ((z1 - z0) * k) / n;
        const ax1 = x0 + ((x1 - x0) * (k + 1)) / n, az1 = z0 + ((z1 - z0) * (k + 1)) / n;
        const mx = (ax0 + ax1) / 2, mz = (az0 + az1) / 2;
        if (w.roadDistance(mx, mz).d < WALL + 2) continue;
        const y = ground(mx, mz);
        w.occupy(mx, mz, 3);
        obox(get(mx, mz).stone, mx, mz, Math.atan2(az1 - az0, ax1 - ax0), 6.4, 1.8, y - 2, y + 4.5, wallC);
      }
    }
    const [fx, fz] = path[path.length - 1];
    const fy = ground(fx, fz);
    w.occupy(fx, fz, 14);
    obox(get(fx, fz).stone, fx, fz, 0.4, 22, 14, fy - 3, fy + 8, wallC);
    obox(get(fx, fz).stone, fx + 8, fz - 2, 0.4, 6, 6, fy, fy + 14, wallC);
    // boats in the bay
    for (let k = 0; k < 10; k++) {
      const bx = -500 + R() * 900, bz = -200 - R() * 400;
      if (ground(bx, bz) > -3) continue;
      const a = R() * Math.PI;
      const hull = get(bx, bz).plain;
      obox(hull, bx, bz, a, 7 + R() * 4, 2.4, -1.2, 0.5, [0.95, 0.95, 0.95]);
      obox(hull, bx, bz, a, 2.6, 1.6, 0.5, 1.8, [0.3, 0.45, 0.7]);
    }
  }
}
