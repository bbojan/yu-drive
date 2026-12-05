import * as pc from 'playcanvas';
import { particleVS, particleFS } from './shaders';

interface P {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  life: number; max: number;
  size: number; grow: number;
  r: number; g: number; b: number; a: number;
}

/** CPU billboards: gravel dust, rain spray, tyre smoke. One dynamic mesh. */
export class Particles {
  private list: P[] = [];
  private mesh: pc.Mesh;
  private pos: Float32Array;
  private uv: Float32Array;
  private col: Float32Array;
  readonly max = 600;

  constructor(app: pc.AppBase, layer: pc.Layer) {
    const device = app.graphicsDevice;
    this.mesh = new pc.Mesh(device);
    this.pos = new Float32Array(this.max * 4 * 3);
    this.uv = new Float32Array(this.max * 4 * 2);
    this.col = new Float32Array(this.max * 4 * 4);
    const idx = new Uint16Array(this.max * 6);
    for (let i = 0; i < this.max; i++) {
      idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
      this.uv.set([0, 0, 1, 0, 1, 1, 0, 1], i * 8);
    }
    this.mesh.setPositions(this.pos);
    this.mesh.setUvs(0, this.uv);
    this.mesh.setColors(this.col);
    this.mesh.setIndices(idx);
    this.mesh.update(pc.PRIMITIVE_TRIANGLES, false);
    const mat = new pc.ShaderMaterial({
      uniqueName: 'ps2particle', vertexGLSL: particleVS, fragmentGLSL: particleFS,
      attributes: { aPosition: pc.SEMANTIC_POSITION, aUv: pc.SEMANTIC_TEXCOORD0, aColor: pc.SEMANTIC_COLOR },
    });
    mat.blendState = new pc.BlendState(true, pc.BLENDEQUATION_ADD, pc.BLENDMODE_SRC_ALPHA, pc.BLENDMODE_ONE_MINUS_SRC_ALPHA, pc.BLENDEQUATION_ADD, pc.BLENDMODE_ZERO, pc.BLENDMODE_ONE);
    mat.depthWrite = false;
    mat.cull = pc.CULLFACE_NONE;
    mat.update();
    const mi = new pc.MeshInstance(this.mesh, mat);
    mi.cull = false;
    const e = new pc.Entity('particles');
    e.addComponent('render', { meshInstances: [mi], layers: [layer.id] });
    app.root.addChild(e);
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, grow: number, c: number[]) {
    if (this.list.length >= this.max) this.list.shift();
    this.list.push({ x, y, z, vx, vy, vz, life, max: life, size, grow, r: c[0], g: c[1], b: c[2], a: c[3] });
  }

  update(dt: number, cam: pc.Entity) {
    const right = cam.right, up = cam.up;
    let n = 0;
    const alive: P[] = [];
    for (const p of this.list) {
      p.life -= dt;
      if (p.life <= 0) continue;
      p.vy -= 1.5 * dt;
      p.vx *= 1 - dt * 1.5; p.vz *= 1 - dt * 1.5; p.vy *= 1 - dt * 0.8;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.size += p.grow * dt;
      alive.push(p);
    }
    this.list = alive;
    for (const p of this.list) {
      const s = p.size;
      const rx = right.x * s, ry = right.y * s, rz = right.z * s;
      const ux = up.x * s, uy = up.y * s, uz = up.z * s;
      const o = n * 12;
      this.pos[o] = p.x - rx - ux; this.pos[o + 1] = p.y - ry - uy; this.pos[o + 2] = p.z - rz - uz;
      this.pos[o + 3] = p.x + rx - ux; this.pos[o + 4] = p.y + ry - uy; this.pos[o + 5] = p.z + rz - uz;
      this.pos[o + 6] = p.x + rx + ux; this.pos[o + 7] = p.y + ry + uy; this.pos[o + 8] = p.z + rz + uz;
      this.pos[o + 9] = p.x - rx + ux; this.pos[o + 10] = p.y - ry + uy; this.pos[o + 11] = p.z - rz + uz;
      const a = p.a * Math.min(1, p.life / p.max * 2);
      for (let k = 0; k < 4; k++) this.col.set([p.r, p.g, p.b, a], n * 16 + k * 4);
      n++;
    }
    for (let i = n; i < this.max; i++) for (let k = 0; k < 4; k++) this.col[i * 16 + k * 4 + 3] = 0;
    // collapse unused quads
    this.pos.fill(0, n * 12);
    this.mesh.setPositions(this.pos);
    this.mesh.setColors(this.col);
    this.mesh.update(pc.PRIMITIVE_TRIANGLES, false);
  }
}
