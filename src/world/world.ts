import * as pc from 'playcanvas';
import { MeshBuilder } from '../render/meshBuilder';
import { Textures, bannerTexture } from '../render/textures';
import * as M from '../render/materials';
import { Track, HALF_WIDTH, SHOULDER, WALL, sunlightAt } from './track';
import { clamp, fbm, lerp, rng, smoothstep, vnoise } from '../util';
import { stage } from './stage';
import { buildScenery } from './scenery';

/** Direction TO the sun (or moon): set from the stage when a World is made. */
export const SUN_DIR = new pc.Vec3(0.72, 0.4, 0.32).normalize();
/** Sodium street-lamp colour (night light pools). */
export const LAMP_RGB = [1.0, 0.72, 0.4];

export interface WorldLayers {
  world: pc.Layer;
  wet: pc.Layer;
  fx: pc.Layer;
}

/** Height of the natural ground before the road is cut in (stage terrain). */
export function baseHeight(x: number, z: number) {
  return stage().height(x, z);
}

export class World {
  track: Track;
  device: pc.GraphicsDevice | null = null;
  private hCache = new Map<number, number>();

  /** Street-lamp heads (x, y, z) and a 20 m hash of them for baked light pools. */
  lamps: [number, number, number][] = [];
  private lampHash = new Map<string, number[]>();
  /** Footprints taken by buildings / landmarks (4 m cells): trees stay out. */
  private taken = new Set<string>();

  constructor(track: Track) {
    this.track = track;
    const L = stage().light.sunDir;
    SUN_DIR.set(L[0], L[1], L[2]).normalize();
    this.placeLamps();
  }

  private placeLamps() {
    const sp = stage().scenery.lamps;
    if (!sp) return;
    const tr = this.track;
    const step = tr.length / tr.count;
    let k = 0;
    for (let d = 8; d < tr.length - 8; d += sp / 2, k++) {
      const s = tr.at(Math.round(d / step));
      const side = k % 2 ? 1 : -1;
      const x = s.x + s.rx * side * (WALL - 1.6), z = s.z + s.rz * side * (WALL - 1.6);
      this.lamps.push([x, s.y + 8.2, z]);
    }
    this.lamps.forEach(([x, , z], i) => {
      const key = `${Math.floor(x / 20)},${Math.floor(z / 20)}`;
      const a = this.lampHash.get(key) ?? [];
      a.push(i);
      this.lampHash.set(key, a);
    });
  }

  /** Night light from nearby street lamps at a ground point (0 by day). */
  glow(x: number, z: number) {
    const night = stage().light.night;
    if (!night || !this.lamps.length) return 0;
    let g = 0;
    const cx = Math.floor(x / 20), cz = Math.floor(z / 20);
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        const a = this.lampHash.get(`${cx + i},${cz + j}`);
        if (!a) continue;
        for (const li of a) {
          const l = this.lamps[li];
          const d = Math.hypot(x - l[0], z - l[2]);
          if (d < 17) g += (1 - d / 17) ** 2;
        }
      }
    return Math.min(g, 1.4) * 1.9 * night;
  }

  occupy(x: number, z: number, r: number) {
    for (let j = Math.floor((z - r) / 4); j <= Math.floor((z + r) / 4); j++)
      for (let i = Math.floor((x - r) / 4); i <= Math.floor((x + r) / 4); i++) this.taken.add(`${i},${j}`);
  }

  isTaken(x: number, z: number) {
    return this.taken.has(`${Math.floor(x / 4)},${Math.floor(z / 4)}`);
  }

  /** Final terrain height: natural slope blended into the road formation. */
  heightAt(x: number, z: number): number {
    const r = this.track.nearest(x, z, 2);
    const base = baseHeight(x, z);
    if (r.i < 0) return base;
    const s = this.track.samples[r.i];
    const lat = (x - s.x) * s.rx + (z - s.z) * s.rz;
    const d = Math.abs(lat);
    const roadY = this.track.surfaceY(s.y, s.bank, clamp(lat, -WALL, WALL));
    const t = smoothstep(WALL + 0.8, WALL + 24, d);
    const under = d < WALL + 0.5 ? 0.55 : 0.15;
    return lerp(roadY - under, base, t);
  }

  roadDistance(x: number, z: number) {
    const r = this.track.nearest(x, z, 3);
    if (r.i < 0) return { d: 999, i: -1 };
    const s = this.track.samples[r.i];
    return { d: Math.abs((x - s.x) * s.rx + (z - s.z) * s.rz), i: r.i };
  }

  build(app: pc.AppBase, tex: Textures, layers: WorldLayers) {
    const root = new pc.Entity('world');
    this.device = app.graphicsDevice;
    app.root.addChild(root);
    const device = app.graphicsDevice;
    const add = (mb: MeshBuilder, mat: pc.Material, layer: pc.Layer, name: string, cast = true) => {
      if (mb.vertexCount === 0) return;
      const e = new pc.Entity(name);
      const mi = new pc.MeshInstance(mb.build(device), mat);
      mi.cull = cast;
      e.addComponent('render', { meshInstances: [mi], layers: [layer.id], castShadows: false, receiveShadows: false });
      root.addChild(e);
    };

    this.buildTerrain(add, tex, layers);
    this.buildRoad(add, tex, layers);
    this.buildRails(add, tex, layers);
    if (stage().id === 'vodno') this.buildLandmarks(add, tex, layers);
    else buildScenery(this, add, tex, layers);
    this.buildGantry(add, tex, layers);
    this.buildForest(add, tex, layers);
    if (stage().scenery.shafts) this.buildShafts(add, layers);
    this.buildRain(add, layers);
    return root;
  }

  // ---------------------------------------------------------------- terrain
  private lightAt(nx: number, ny: number, nz: number, x: number, z: number) {
    const ndl = Math.max(0, nx * SUN_DIR.x + ny * SUN_DIR.y + nz * SUN_DIR.z);
    const canopy = sunlightAt(x, z);
    return 0.2 + ndl * 0.48 * (0.3 + canopy * 0.7);
  }

  private buildTerrain(add: AddFn, tex: Textures, layers: WorldLayers) {
    const groundMat = M.worldMaterial(tex.ground);
    const rockMat = M.worldMaterial(tex.rock);
    const st = stage();
    const paved = st.scenery.style === 'city' || st.scenery.style === 'old';
    // Near terrain: 4 m grid split into 64 chunks for frustum culling.
    const X0 = -800, Z0 = -704, CELL = 4, NX = 400, NZ = 400;
    const H = new Float32Array((NX + 1) * (NZ + 1));
    for (let j = 0; j <= NZ; j++)
      for (let i = 0; i <= NX; i++) H[j * (NX + 1) + i] = this.heightAt(X0 + i * CELL, Z0 + j * CELL);
    const hAt = (i: number, j: number) => H[clamp(j, 0, NZ) * (NX + 1) + clamp(i, 0, NX)];
    const CH = 50;
    for (let cj = 0; cj < NZ / CH; cj++)
      for (let ci = 0; ci < NX / CH; ci++) {
        const mb = new MeshBuilder();
        for (let j = 0; j <= CH; j++)
          for (let i = 0; i <= CH; i++) {
            const gi = ci * CH + i, gj = cj * CH + j;
            const x = X0 + gi * CELL, z = Z0 + gj * CELL, y = hAt(gi, gj);
            let nx = hAt(gi - 1, gj) - hAt(gi + 1, gj), nz = hAt(gi, gj - 1) - hAt(gi, gj + 1), ny = 2 * CELL;
            const l = Math.hypot(nx, ny, nz);
            nx /= l; ny /= l; nz /= l;
            const rd = this.roadDistance(x, z);
            const L = this.lightAt(nx, ny, nz, x, z);
            const steep = 1 - ny;
            const forest = 1 - sunlightAt(x, z);
            // tint: verge dirt near the road, dark forest floor, rocky on steep cuts
            let [r, g, b] = st.ground;
            const dirt = 1 - smoothstep(WALL, WALL + 6, rd.d);
            const dc = paved ? [0.5, 0.5, 0.5] : [0.66, 0.52, 0.42];
            r = lerp(r, dc[0], dirt); g = lerp(g, dc[1], dirt); b = lerp(b, dc[2], dirt);
            r = lerp(r, 0.4, forest * 0.5); g = lerp(g, 0.46, forest * 0.3); b = lerp(b, 0.36, forest * 0.4);
            const rock = smoothstep(0.25, 0.45, steep);
            r = lerp(r, 0.58, rock); g = lerp(g, 0.55, rock); b = lerp(b, 0.52, rock);
            const snowCap = st.snowLine ? smoothstep(st.snowLine - 30, st.snowLine + 30, y + fbm(x * 0.01, z * 0.01, 2) * 60) : 0;
            r = lerp(r, 0.92, snowCap); g = lerp(g, 0.95, snowCap); b = lerp(b, 1.0, snowCap);
            const wet = rd.i >= 0 && rd.d < 60 ? this.track.samples[rd.i].wet : this.wetGuess(x, z);
            const k = L * 2, gl = this.glow(x, z);
            mb.v(x, y, z, nx, ny, nz, x / 8, z / 8, r * k + gl * LAMP_RGB[0], g * k + gl * LAMP_RGB[1], b * k + gl * LAMP_RGB[2], wet * 0.8);
          }
        const rock = new MeshBuilder();
        for (let j = 0; j < CH; j++)
          for (let i = 0; i < CH; i++) {
            const a = j * (CH + 1) + i;
            const ids = [a, a + CH + 1, a + CH + 2, a + 1];
            let ny = 0;
            for (const id of ids) ny += mb.nrm[id * 3 + 1];
            if (ny / 4 < 0.78) {
              // cliff / cutting face: own vertices, vertically mapped rock
              const base = rock.vertexCount;
              for (const id of ids) {
                const X = mb.pos[id * 3], Y = mb.pos[id * 3 + 1], Z = mb.pos[id * 3 + 2];
                const c = mb.col.slice(id * 4, id * 4 + 4);
                const k = 1.05;
                rock.v(X, Y, Z, 0, 1, 0, (X + Z) / 7, -Y / 7, c[0] * k, c[1] * k, c[2] * k, c[3]);
              }
              rock.quad(base, base + 1, base + 2, base + 3);
            } else mb.quad(ids[0], ids[1], ids[2], ids[3]);
          }
        add(mb, groundMat, layers.world, 'terrain');
        add(rock, rockMat, layers.world, 'cliffs');
      }

    // Far terrain: 32 m grid out to the horizon, skipping the near area.
    const far = new MeshBuilder();
    const F0 = -4000, FC = 64, FN = 125;
    const idx: number[] = [];
    for (let j = 0; j <= FN; j++)
      for (let i = 0; i <= FN; i++) {
        const x = F0 + i * FC, z = F0 + j * FC;
        const inside = x > X0 && x < X0 + NX * CELL && z > Z0 && z < Z0 + NZ * CELL;
        let y = inside ? this.heightAt(x, z) - 3 : baseHeight(x, z);
        const valley = st.id === 'vodno' && y < -140;
        const L = 0.34 + 0.18 * fbm(x * 0.002, z * 0.002, 2);
        let c = valley ? [0.62, 0.6, 0.5] : st.farGround;
        if (st.snowLine) {
          const sc = smoothstep(st.snowLine - 40, st.snowLine + 40, y + fbm(x * 0.004, z * 0.004, 2) * 120);
          c = c.map((v, i) => lerp(v, [0.94, 0.96, 1.0][i] * 1.25, sc));
        }
        if (valley) y = -152;
        idx.push(far.v(x, y, z, 0, 1, 0, x / 32, z / 32, c[0] * L * 2, c[1] * L * 2, c[2] * L * 2, 0));
      }
    for (let j = 0; j < FN; j++)
      for (let i = 0; i < FN; i++) {
        const x = F0 + i * FC, z = F0 + j * FC;
        if (x >= X0 && x + FC <= X0 + NX * CELL && z >= Z0 && z + FC <= Z0 + NZ * CELL) continue;
        const a = j * (FN + 1) + i;
        far.quad(a, a + FN + 1, a + FN + 2, a + 1);
      }
    add(far, groundMat, layers.world, 'farTerrain', false);
  }

  private wetGuess(x: number, z: number) {
    const r = this.track.nearest(x, z, 8);
    return r.i >= 0 ? this.track.samples[r.i].wet : 0;
  }

  // ------------------------------------------------------------------- road
  private buildRoad(add: AddFn, tex: Textures, layers: WorldLayers) {
    const tr = this.track;
    const n = tr.count;
    const road = new MeshBuilder();
    const verge = new MeshBuilder();
    // lateral stations: [lat, u]
    const lats = [-HALF_WIDTH, -3, 0, 3, HALF_WIDTH];
    for (let i = 0; i <= n; i++) {
      const s = tr.at(i);
      const v = (i * (tr.length / n)) / 16;
      for (const lat of lats) {
        const x = s.x + s.rx * lat, z = s.z + s.rz * lat;
        const y = tr.surfaceY(s.y, s.bank, lat) + 0.02;
        const L = this.lightAt(0, 1, 0, x, z) * 2, gl = this.glow(x, z);
        road.v(x, y, z, 0, 1, 0, (lat + HALF_WIDTH) / (2 * HALF_WIDTH), v, L * 0.5 + 0.12 + gl * LAMP_RGB[0], L * 0.5 + 0.12 + gl * LAMP_RGB[1], L * 0.5 + 0.13 + gl * LAMP_RGB[2], s.wet);
      }
      for (const side of [-1, 1]) {
        for (const lat of [HALF_WIDTH, WALL + 0.6]) {
          const l = lat * side;
          const x = s.x + s.rx * l, z = s.z + s.rz * l;
          const y = tr.surfaceY(s.y, s.bank, l) + 0.01;
          const L = this.lightAt(0, 1, 0, x, z) * 2, gl = this.glow(x, z);
          verge.v(x, y, z, 0, 1, 0, l / 4, v * 4, L * 0.55 + gl * LAMP_RGB[0], L * 0.52 + gl * LAMP_RGB[1], L * 0.48 + gl * LAMP_RGB[2], s.wet * 0.8);
        }
      }
    }
    const L = lats.length;
    for (let i = 0; i < n; i++)
      for (let k = 0; k < L - 1; k++) {
        const a = i * L + k, b = (i + 1) * L + k;
        road.quad(a, a + 1, b + 1, b);
      }
    for (let i = 0; i < n; i++) {
      const a = i * 4, b = (i + 1) * 4;
      // left verge (lat negative, inner edge at index 0)
      verge.quad(a + 1, a, b, b + 1);
      verge.quad(a + 2, a + 3, b + 3, b + 2);
    }
    const roadMat = M.roadMaterial(tex.asphalt);
    const vergeMat = M.roadMaterial(tex.gravel);
    roadMat.setParameter('u_puddleTex', tex.puddle);
    vergeMat.setParameter('u_puddleTex', tex.puddle);
    add(road, roadMat, layers.wet, 'road');
    add(verge, vergeMat, layers.wet, 'verge');

    // start / finish checker stripe
    const chk = new MeshBuilder();
    const s0 = tr.at(0);
    for (let c = 0; c < 12; c++)
      for (let r = 0; r < 2; r++) {
        if ((c + r) % 2) continue;
        const l0 = -HALF_WIDTH + c, l1 = l0 + 1, a0 = r * 1, a1 = a0 + 1;
        const p = (l: number, a: number) => [s0.x + s0.rx * l + s0.tx * a, tr.surfaceY(s0.y, s0.bank, l) + 0.05, s0.z + s0.rz * l + s0.tz * a];
        chk.flatQuad([p(l0, a0), p(l0, a1), p(l1, a1), p(l1, a0)], [[0, 0], [0, 1], [1, 1], [1, 0]], [0.95, 0.95, 0.95]);
      }
    add(chk, M.worldMaterial(tex.white, 0, true), layers.world, 'startline');
  }

  // ---------------------------------------------------------------- barriers
  private buildRails(add: AddFn, tex: Textures, layers: WorldLayers) {
    const tr = this.track;
    const n = tr.count;
    const rail = new MeshBuilder();
    const bank = new MeshBuilder();
    for (const side of [-1, 1]) {
      for (let i = 0; i < n; i += 2) {
        const s = tr.at(i), s2 = tr.at(i + 2);
        const l = (WALL + 0.25) * side;
        // Guardrail where the hillside falls away; on the cut side a low stone wall.
        const outX = s.x + s.rx * (l + 8 * side), outZ = s.z + s.rz * (l + 8 * side);
        const drop = s.y - this.heightAt(outX, outZ);
        const p = (ss: typeof s, h: number) => [ss.x + ss.rx * l, tr.surfaceY(ss.y, ss.bank, l) + h, ss.z + ss.rz * l];
        const u0 = (i * 2) / 8, u1 = ((i + 2) * 2) / 8;
        const L = this.lightAt(0, 1, 0, s.x, s.z) * 2 + this.glow(s.x + s.rx * l, s.z + s.rz * l) * 0.8;
        if (drop > 1.2) {
          const q = side > 0 ? [p(s, 0.15), p(s2, 0.15), p(s2, 0.95), p(s, 0.95)] : [p(s2, 0.15), p(s, 0.15), p(s, 0.95), p(s2, 0.95)];
          rail.flatQuad(q, side > 0 ? [[u0, 1], [u1, 1], [u1, 0], [u0, 0]] : [[u1, 1], [u0, 1], [u0, 0], [u1, 0]], [L * 0.5, L * 0.5, L * 0.52], s.wet);
        } else {
          const q = side > 0 ? [p(s, -0.3), p(s2, -0.3), p(s2, 0.7), p(s, 0.7)] : [p(s2, -0.3), p(s, -0.3), p(s, 0.7), p(s2, 0.7)];
          bank.flatQuad(q, [[u0, 0], [u1, 0], [u1, 0.5], [u0, 0.5]], [L * 0.45, L * 0.44, L * 0.42], s.wet);
          const top = side > 0 ? [p(s, 0.7), p(s2, 0.7), [s2.x + s2.rx * (l + 0.6 * side), tr.surfaceY(s2.y, s2.bank, l) + 0.7, s2.z + s2.rz * (l + 0.6 * side)], [s.x + s.rx * (l + 0.6 * side), tr.surfaceY(s.y, s.bank, l) + 0.7, s.z + s.rz * (l + 0.6 * side)]]
            : [p(s2, 0.7), p(s, 0.7), [s.x + s.rx * (l + 0.6 * side), tr.surfaceY(s.y, s.bank, l) + 0.7, s.z + s.rz * (l + 0.6 * side)], [s2.x + s2.rx * (l + 0.6 * side), tr.surfaceY(s2.y, s2.bank, l) + 0.7, s2.z + s2.rz * (l + 0.6 * side)]];
          bank.flatQuad(top, [[0, 0], [1, 0], [1, 0.2], [0, 0.2]], [L * 0.5, L * 0.5, L * 0.48], s.wet);
        }
      }
    }
    add(rail, M.worldMaterial(tex.rail, 0.5, true), layers.world, 'rails');
    add(bank, M.worldMaterial(tex.rock, 0, true), layers.world, 'walls');
  }

  // ----------------------------------------------------------------- forest
  private buildForest(add: AddFn, tex: Textures, layers: WorldLayers) {
    const R = rng(77);
    const CH = 160;
    const st = stage(), sc = st.scenery, vodno = st.id === 'vodno';
    type Chunk = { pine: MeshBuilder; needles: MeshBuilder; clump: MeshBuilder; bark: MeshBuilder; bush: MeshBuilder; canopy: MeshBuilder; rock: MeshBuilder };
    const chunks = new Map<string, Chunk>();
    const get = (x: number, z: number): Chunk => {
      const k = `${Math.floor(x / CH)},${Math.floor(z / CH)}`;
      let c = chunks.get(k);
      if (!c) chunks.set(k, (c = { pine: new MeshBuilder(), needles: new MeshBuilder(), clump: new MeshBuilder(), bark: new MeshBuilder(), bush: new MeshBuilder(), canopy: new MeshBuilder(), rock: new MeshBuilder() }));
      return c;
    };
    // vertical card (u across, v down)
    const card = (mb: MeshBuilder, x: number, y: number, z: number, w: number, h: number, rot: number, lo: number, hi: number, wet: number) => {
      const dx = Math.cos(rot) * w * 0.5, dz = Math.sin(rot) * w * 0.5;
      const b = mb.vertexCount;
      mb.v(x - dx, y, z - dz, 0, 1, 0, 0, 1, lo, lo, lo, wet);
      mb.v(x + dx, y, z + dz, 0, 1, 0, 1, 1, lo, lo, lo, wet);
      mb.v(x + dx, y + h, z + dz, 0, 1, 0, 1, 0, hi, hi, hi * 0.95, wet);
      mb.v(x - dx, y + h, z - dz, 0, 1, 0, 0, 0, hi, hi, hi * 0.95, wet);
      mb.quad(b, b + 1, b + 2, b + 3);
    };
    const trunk = (mb: MeshBuilder, x: number, y: number, z: number, r0: number, r1: number, h: number, light: number, wet: number, sides = 6) => {
      for (let k = 0; k < sides; k++) {
        const a0 = (k / sides) * Math.PI * 2, a1 = ((k + 1) / sides) * Math.PI * 2;
        const sh0 = light * (0.7 + 0.3 * Math.max(0, Math.cos(a0 - 0.4)));
        const b = mb.vertexCount;
        mb.v(x + Math.cos(a0) * r0, y - 0.4, z + Math.sin(a0) * r0, 0, 1, 0, k / sides, h / 4, sh0 * 0.7, sh0 * 0.7, sh0 * 0.7, wet);
        mb.v(x + Math.cos(a1) * r0, y - 0.4, z + Math.sin(a1) * r0, 0, 1, 0, (k + 1) / sides, h / 4, sh0 * 0.7, sh0 * 0.7, sh0 * 0.7, wet);
        mb.v(x + Math.cos(a1) * r1, y + h, z + Math.sin(a1) * r1, 0, 1, 0, (k + 1) / sides, 0, sh0, sh0, sh0, wet);
        mb.v(x + Math.cos(a0) * r1, y + h, z + Math.sin(a0) * r1, 0, 1, 0, k / sides, 0, sh0, sh0, sh0, wet);
        mb.quad(b, b + 3, b + 2, b + 1);
      }
    };
    // a leafy clump: three intersecting planes (two vertical + one flat)
    const clump = (mb: MeshBuilder, x: number, y: number, z: number, size: number, rot: number, lo: number, hi: number, wet: number) => {
      card(mb, x, y - size / 2, z, size, size, rot, lo, hi, wet);
      card(mb, x, y - size / 2, z, size, size, rot + Math.PI / 2, lo, hi, wet);
      const b = mb.vertexCount, hs = size / 2, c = Math.cos(rot) * hs, sn = Math.sin(rot) * hs;
      const m = (lo + hi) / 2;
      mb.v(x - c + sn, y, z - sn - c, 0, 1, 0, 0, 0, m, m, m, wet);
      mb.v(x + c + sn, y, z + sn - c, 0, 1, 0, 1, 0, m, m, m, wet);
      mb.v(x + c - sn, y, z + sn + c, 0, 1, 0, 1, 1, m, m, m, wet);
      mb.v(x - c - sn, y, z - sn + c, 0, 1, 0, 0, 1, m, m, m, wet);
      mb.quad(b, b + 1, b + 2, b + 3);
    };
    const pine3D = (c: Chunk, x: number, y: number, z: number, H: number, W: number, L: number, wet: number) => {
      trunk(c.bark, x, y, z, 0.32 * (H / 18), 0.08, H * 0.92, L * 0.9, wet);
      const rot = R() * Math.PI;
      for (let p = 0; p < 3; p++) card(c.pine, x, y + H * 0.08, z, W * 0.75, H * 0.95, rot + (p * Math.PI) / 3, L * 0.6, L * 1.05, wet);
      const tiers = 4;
      for (let t = 0; t < tiers; t++) {
        const f = (t + 0.5) / tiers; // 0 low .. 1 top
        const hy = y + H * (0.22 + f * 0.66);
        const len = (1 - f) * W * 0.62 + 0.9;
        const n = 5;
        const off = R() * Math.PI;
        const tl = L * (0.55 + f * 0.55);
        for (let k = 0; k < n; k++) {
          const a = off + (k / n) * Math.PI * 2;
          const ca = Math.cos(a), sa = Math.sin(a);
          const tx = -sa, tz = ca; // tangent
          const ww = len * 0.75;
          const ox = x + ca * len, oz = z + sa * len, oy = hy - len * 0.45;
          const b = c.needles.vertexCount;
          c.needles.v(x + tx * 0.25, hy + 0.3, z + tz * 0.25, 0, 1, 0, 0, 0.15, tl, tl, tl, wet);
          c.needles.v(x - tx * 0.25, hy + 0.3, z - tz * 0.25, 0, 1, 0, 0, 0.85, tl, tl, tl, wet);
          c.needles.v(ox - tx * ww, oy, oz - tz * ww, 0, 1, 0, 1, 1, tl * 0.8, tl * 0.8, tl * 0.8, wet);
          c.needles.v(ox + tx * ww, oy, oz + tz * ww, 0, 1, 0, 1, 0, tl * 0.8, tl * 0.8, tl * 0.8, wet);
          c.needles.quad(b, b + 1, b + 2, b + 3);
        }
      }
    };
    const beech3D = (c: Chunk, x: number, y: number, z: number, H: number, W: number, L: number, wet: number) => {
      trunk(c.bark, x, y, z, 0.38 * (H / 15), 0.16, H * 0.72, L * 1.1, wet);
      const n = 5 + Math.floor(R() * 3);
      for (let k = 0; k < n; k++) {
        const a = R() * Math.PI * 2, r = R() * W * 0.32;
        const hy = y + H * (0.55 + R() * 0.38);
        const sz = W * (0.42 + R() * 0.25);
        const up = (hy - y) / H;
        clump(c.clump, x + Math.cos(a) * r, hy, z + Math.sin(a) * r, sz, R() * Math.PI, L * (0.5 + up * 0.3), L * (0.8 + up * 0.45), wet);
      }
    };

    const SP = 6.2;
    for (let z = -700; z < 900; z += SP)
      for (let x = -800; x < 800; x += SP) {
        const px = x + (R() - 0.5) * SP * 0.9, pz = z + (R() - 0.5) * SP * 0.9;
        const rd = this.roadDistance(px, pz);
        if (rd.d < WALL + 2.5 || this.isTaken(px, pz)) continue;
        let density: number;
        if (vodno) {
          const open = smoothstep(-330, -420, pz); // ridge meadow
          density = 0.85 - open * 0.75 - smoothstep(0.62, 0.75, vnoise(px * 0.01, pz * 0.01)) * 0.55;
        } else density = sc.trees * (0.35 + 1.1 * vnoise(px * 0.012 + 5, pz * 0.012));
        if (rd.d < WALL + 6) density *= 0.75;
        if (R() > density) continue;
        const y = this.heightAt(px, pz);
        if (vodno ? y < -120 : y < (st.waterY ?? -99) + 0.6) continue;
        if (st.snowLine && y > st.snowLine + 120) continue;
        const wet = rd.i >= 0 && rd.d < 70 ? this.track.samples[rd.i].wet : this.wetGuess(px, pz);
        const L = 0.3 + sunlightAt(px, pz) * 0.32;
        const c = get(px, pz);
        const pineBias = vodno ? smoothstep(0, 400, pz) * 0.55 + 0.3 : sc.pine;
        const near = rd.d < 48;
        if (R() < sc.cypress) {
          // Mediterranean cypress: a tall dark spindle
          const H = 9 + R() * 7, W = 1.8 + R() * 0.9;
          trunk(c.bark, px, y, pz, 0.18, 0.08, H * 0.3, L, wet, 4);
          for (let p = 0; p < 3; p++) card(c.pine, px, y + 0.6, pz, W, H, (p * Math.PI) / 3 + R(), L * 0.45, L * 0.8, wet);
        } else if (R() < pineBias) {
          const H = 13 + R() * 11, W = 5 + R() * 3;
          if (near) pine3D(c, px, y, pz, H, W, L, wet);
          else for (let p = 0; p < 3; p++) card(c.pine, px, y - 0.3, pz, W, H, (p * Math.PI) / 3 + R(), L * 0.6, L * 1.05, wet);
        } else {
          const H = 11 + R() * 8, W = 8 + R() * 5;
          if (near) beech3D(c, px, y, pz, H, W, L, wet);
          else {
            trunk(c.bark, px, y, pz, 0.3, 0.15, H * 0.6, L, wet, 3);
            for (let k = 0; k < 3; k++) clump(c.clump, px + (R() - 0.5) * 3, y + H * (0.6 + R() * 0.25), pz + (R() - 0.5) * 3, W * 0.7, R() * Math.PI, L * 0.6, L * 1.05, wet);
          }
        }
        if (rd.d < WALL + 16 && R() < 0.55) {
          const bx = px + (R() - 0.5) * 4, bz = pz + (R() - 0.5) * 4;
          if (this.roadDistance(bx, bz).d > WALL + 1.5) {
            const by = this.heightAt(bx, bz), r = R() * Math.PI;
            card(c.bush, bx, by - 0.2, bz, 2.5 + R() * 2, 1.3 + R(), r, L * 0.7, L * 1.1, wet);
            card(c.bush, bx, by - 0.2, bz, 2.5 + R() * 2, 1.3 + R(), r + 1.6, L * 0.7, L * 1.1, wet);
          }
        }
      }

    // --- canopy arching over the road (the Deep Forest "tunnel" feel)
    const tr = this.track;
    for (let i = 0; sc.canopy && i < tr.count; i += 3) {
      const s = tr.at(i);
      const light = sunlightAt(s.x, s.z);
      if (s.z < -330 || light > 0.8) continue; // open ridge stays open
      for (const side of [-1, 1]) {
        if (R() > 0.42) continue;
        const rootLat = side * (WALL + 3 + R() * 3);
        const tx = s.x + s.rx * rootLat, tz = s.z + s.rz * rootLat;
        if (this.roadDistance(tx, tz).d < WALL + 2) continue;
        const ty = this.heightAt(tx, tz);
        const c = get(tx, tz);
        const L = 0.28 + light * 0.3;
        // the tree that owns the branch
        const H = 15 + R() * 6;
        beech3D(c, tx, ty, tz, H, 9 + R() * 3, L, s.wet);
        // two leafy branches reaching across, one higher
        for (let b = 0; b < 2; b++) {
          const reach = side * (-(2.5 + R() * 5));
          const h0 = ty + H * (0.55 + b * 0.15), h1 = s.y + 9 + b * 2.5 + R() * 2;
          const ex = s.x + s.rx * reach, ez = s.z + s.rz * reach;
          const halfW = 3 + R() * 2.5;
          const along = (R() - 0.5) * 4;
          const ax = s.tx * halfW, az = s.tz * halfW;
          const bx = tx + s.tx * along, bz = tz + s.tz * along;
          const v0 = c.canopy.vertexCount;
          const lo = L * 0.75, hi = L * 1.0;
          c.canopy.v(bx - ax * 0.4, h0, bz - az * 0.4, 0, 1, 0, 0, 0, hi, hi, hi, s.wet);
          c.canopy.v(bx + ax * 0.4, h0, bz + az * 0.4, 0, 1, 0, 0, 1, hi, hi, hi, s.wet);
          c.canopy.v(ex + ax, h1, ez + az, 0, 1, 0, 1, 1, lo, lo, lo, s.wet);
          c.canopy.v(ex - ax, h1, ez - az, 0, 1, 0, 1, 0, lo, lo, lo, s.wet);
          c.canopy.quad(v0, v0 + 1, v0 + 2, v0 + 3);
          // hanging foliage clump at the tip
          clump(c.clump, ex, h1 - 0.8, ez, 3.5 + R() * 2, R() * Math.PI, lo, hi, s.wet);
        }
      }
    }

    // --- boulders where the road is cut into the hillside
    for (let i = 0; i < tr.count; i += 5) {
      if (R() > 0.35 || sc.style === 'city' || sc.style === 'old') continue;
      const s = tr.at(i);
      const side = R() < 0.5 ? -1 : 1;
      const lat = side * (WALL + 1.5 + R() * 6);
      const bx = s.x + s.rx * lat, bz = s.z + s.rz * lat;
      const by = this.heightAt(bx, bz);
      if (by < s.y + 0.8) continue; // only on the uphill (cut) side
      this.boulder(get(bx, bz).rock, bx, by, bz, 0.6 + R() * 1.6, R, s.wet);
    }

    const pineMat = M.worldMaterial(tex.pine, 0.5, true);
    const needleMat = M.worldMaterial(tex.needles, 0.5, true);
    const clumpMat = M.worldMaterial(tex.clump, 0.5, true);
    const barkMat = M.worldMaterial(tex.bark, 0, true);
    const bushMat = M.worldMaterial(tex.bush, 0.5, true);
    const canopyMat = M.worldMaterial(tex.canopy, 0.5, true);
    const rockMat = M.worldMaterial(tex.rock);
    for (const c of chunks.values()) {
      add(c.bark, barkMat, layers.world, 'trunks');
      add(c.pine, pineMat, layers.world, 'pines');
      add(c.needles, needleMat, layers.world, 'pineTiers');
      add(c.clump, clumpMat, layers.world, 'leaves');
      add(c.canopy, canopyMat, layers.world, 'canopy');
      add(c.bush, bushMat, layers.world, 'bushes');
      add(c.rock, rockMat, layers.world, 'boulders');
    }
  }

  /** Lumpy low-poly rock: a noisy subdivided octahedron, flat shaded. */
  private boulder(mb: MeshBuilder, x: number, y: number, z: number, r: number, R: () => number, wet: number) {
    let tris: number[][][] = [];
    const V = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    const F = [[0, 2, 4], [4, 2, 1], [1, 2, 5], [5, 2, 0], [4, 3, 0], [1, 3, 4], [5, 3, 1], [0, 3, 5]];
    tris = F.map((f) => f.map((k) => V[k]));
    const norm = (p: number[]) => { const l = Math.hypot(p[0], p[1], p[2]); return p.map((v) => v / l); };
    const sub: number[][][] = [];
    for (const [a, b, c] of tris) {
      const ab = norm(a.map((v, i) => (v + b[i]) / 2)), bc = norm(b.map((v, i) => (v + c[i]) / 2)), ca = norm(c.map((v, i) => (v + a[i]) / 2));
      sub.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]);
    }
    const seed = R() * 100;
    const disp = (p: number[]) => {
      const k = 0.75 + vnoise(p[0] * 2 + seed, p[2] * 2 + p[1] * 1.3) * 0.5;
      return [x + p[0] * r * k * 1.2, y + Math.max(p[1], -0.3) * r * k * 0.8, z + p[2] * r * k];
    };
    for (const t of sub) {
      const pts = t.map(disp);
      const ny = ((pts[1][2] - pts[0][2]) * (pts[2][0] - pts[0][0]) - (pts[1][0] - pts[0][0]) * (pts[2][2] - pts[0][2]));
      const L = 0.45 + clamp(ny, -1, 1) * 0.05 + R() * 0.1;
      const base = mb.vertexCount;
      for (let k = 0; k < 3; k++) mb.v(pts[k][0], pts[k][1], pts[k][2], 0, 1, 0, (pts[k][0] + pts[k][2]) / 3, pts[k][1] / 3, L, L, L * 0.95, wet);
      mb.tri(base, base + 1, base + 2);
    }
  }

  // -------------------------------------------------------------- landmarks
  private buildLandmarks(add: AddFn, tex: Textures, layers: WorldLayers) {
    const R = rng(4242);
    // Skopje: blocks on the valley floor, Vardar running east-west.
    const city = new MeshBuilder();
    const blockAt = (x: number, z: number, w: number, d: number, h: number, shade: number) => {
      const y0 = -152, y1 = y0 + h;
      const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
      const vw = h / 20;
      const c = [shade, shade * 0.98, shade * 0.95];
      city.flatQuad([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [[0, vw], [w / 20, vw], [w / 20, 0], [0, 0]], c);
      city.flatQuad([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [[0, vw], [w / 20, vw], [w / 20, 0], [0, 0]], c.map((v) => v * 0.8));
      city.flatQuad([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [[0, vw], [d / 20, vw], [d / 20, 0], [0, 0]], c.map((v) => v * 0.9));
      city.flatQuad([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [[0, vw], [d / 20, vw], [d / 20, 0], [0, 0]], c.map((v) => v * 0.7));
      city.flatQuad([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [[0, 0], [0.01, 0], [0.01, 0.01], [0, 0.01]], c.map((v) => v * 0.6));
    };
    for (let k = 0; k < 900; k++) {
      const x = (R() - 0.5) * 5200;
      const z = -1150 - R() * 1900;
      if (Math.abs(z - (-1650 + Math.sin(x * 0.0015) * 120)) < 70) continue; // river
      const centre = Math.exp(-((x - 200) ** 2) / (1500 * 1500));
      const tall = R() < 0.18 + centre * 0.3;
      blockAt(x, z, 20 + R() * 40, 14 + R() * 24, tall ? 30 + R() * 45 : 8 + R() * 14, 0.8 + R() * 0.4);
    }
    add(city, M.worldMaterial(tex.facade), layers.world, 'skopje', false);

    const river = new MeshBuilder();
    for (let i = 0; i <= 80; i++) {
      const x = -2600 + i * 65, z = -1650 + Math.sin(x * 0.0015) * 120;
      river.v(x, -151.5, z - 35, 0, 1, 0, x / 30, 0, 0.6, 0.65, 0.7, 0);
      river.v(x, -151.5, z + 35, 0, 1, 0, x / 30, 2, 0.6, 0.65, 0.7, 0);
      if (i > 0) river.quad((i - 1) * 2, (i - 1) * 2 + 1, i * 2 + 1, i * 2);
    }
    add(river, M.worldMaterial(tex.water), layers.world, 'vardar', false);

    // Millennium Cross on the summit: a 66 m steel lattice cross.
    const cross = new MeshBuilder();
    const cx = 60, cz = 780, cy = baseHeight(cx, cz) - 2;
    const c = [0.85, 0.85, 0.88];
    cross.box(cx, cy + 33, cz, 6, 66, 6, c);
    cross.box(cx, cy + 46, cz, 40, 6, 6, c);
    cross.box(cx, cy + 4, cz, 14, 8, 14, [0.6, 0.6, 0.6]);
    add(cross, M.worldMaterial(tex.rail, 0.5, true), layers.world, 'millenniumCross', false);

    // a mountain hut (Sredno Vodno)
    const tr = this.track;
    const hut = new MeshBuilder();
    const s1 = tr.at(Math.floor(tr.count * 0.03));
    const hx = s1.x + s1.rx * (WALL + 22), hz = s1.z + s1.rz * (WALL + 22), hy = this.heightAt(hx, hz);
    hut.box(hx, hy + 2, hz, 14, 4, 9, [0.75, 0.62, 0.45]);
    hut.flatQuad([[hx - 7.5, hy + 4, hz + 5], [hx + 7.5, hy + 4, hz + 5], [hx + 7.5, hy + 7, hz], [hx - 7.5, hy + 7, hz]], [[0, 0], [1, 0], [1, 1], [0, 1]], [0.55, 0.25, 0.2]);
    hut.flatQuad([[hx + 7.5, hy + 4, hz - 5], [hx - 7.5, hy + 4, hz - 5], [hx - 7.5, hy + 7, hz], [hx + 7.5, hy + 7, hz]], [[0, 0], [1, 0], [1, 1], [0, 1]], [0.45, 0.2, 0.16]);
    add(hut, M.worldMaterial(tex.white), layers.world, 'hut');
  }

  // ------------------------------------------------------------------ gantry
  private buildGantry(add: AddFn, tex: Textures, layers: WorldLayers) {
    const tr = this.track;
    const s0 = tr.at(-1);
    const gantry = new MeshBuilder();
    const banner = new MeshBuilder();
    const gy = s0.y;
    for (const side of [-1, 1]) {
      const l = (WALL + 0.8) * side;
      gantry.box(s0.x + s0.rx * l, gy + 4, s0.z + s0.rz * l, 0.6, 8, 0.6, [0.55, 0.55, 0.58]);
    }
    const bl = -(WALL + 0.8), br = WALL + 0.8;
    const P = (l: number, h: number) => [s0.x + s0.rx * l, gy + h, s0.z + s0.rz * l];
    banner.flatQuad([P(bl, 6.2), P(br, 6.2), P(br, 7.8), P(bl, 7.8)], [[0, 1], [1, 1], [1, 0], [0, 0]], [0.6, 0.6, 0.6]);
    banner.flatQuad([P(br, 6.2), P(bl, 6.2), P(bl, 7.8), P(br, 7.8)], [[0, 1], [1, 1], [1, 0], [0, 0]], [0.5, 0.5, 0.5]);
    add(gantry, M.worldMaterial(tex.white), layers.world, 'gantry');
    add(banner, M.worldMaterial(bannerTexture(this.device!, stage().banner)), layers.world, 'banner');

  }

  // ------------------------------------------------------------------ shafts
  private buildShafts(add: AddFn, layers: WorldLayers) {
    const R = rng(99);
    const tr = this.track;
    const mb = new MeshBuilder();
    for (let i = 0; i < tr.count; i += 6) {
      const s = tr.at(i);
      if (s.wet > 0.05) continue;
      const light = sunlightAt(s.x, s.z);
      if (light > 0.85 || R() > 0.55) continue;
      const count = 1 + Math.floor(R() * 3);
      for (let k = 0; k < count; k++) {
        const lat = (R() - 0.5) * 2 * (WALL + 10);
        const along = (R() - 0.5) * 10;
        const top = 16 + R() * 10;
        const x = s.x + s.rx * lat + s.tx * along + SUN_DIR.x * top * 0.9;
        const z = s.z + s.rz * lat + s.tz * along + SUN_DIR.z * top * 0.9;
        const y = s.y + top;
        const len = top / SUN_DIR.y + 4;
        const width = 2 + R() * 4.5;
        const phase = R() * 10;
        const b = mb.vertexCount;
        for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) mb.v(x, y, z, len, width, phase, u, v, 1, 1, 1, 1);
        mb.quad(b, b + 1, b + 2, b + 3);
      }
    }
    add(mb, M.shaftMaterial(), layers.fx, 'sunShafts', false);
  }

  // -------------------------------------------------------------------- rain
  private buildRain(add: AddFn, layers: WorldLayers) {
    const R = rng(5);
    const mb = new MeshBuilder();
    for (let i = 0; i < 3500; i++) {
      const x = R(), y = R(), z = R();
      const b = mb.vertexCount;
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) mb.v(x, y, z, 0, 1, 0, u, v, 1, 1, 1, 1);
      mb.quad(b, b + 1, b + 2, b + 3);
    }
    add(mb, M.rainMaterial(), layers.fx, 'rain', false);
  }
}

export type AddFn = (mb: MeshBuilder, mat: pc.Material, layer: pc.Layer, name: string, cull?: boolean) => void;
