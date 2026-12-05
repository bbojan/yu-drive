import * as pc from 'playcanvas';

/**
 * Tiny geometry accumulator. Every vertex carries position, normal, uv and an
 * RGBA colour (rgb = baked light / tint, a = per-material flag such as wetness
 * or "paint" mask).
 */
export class MeshBuilder {
  pos: number[] = [];
  nrm: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  idx: number[] = [];

  get vertexCount() {
    return this.pos.length / 3;
  }

  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, w: number, r: number, g: number, b: number, a = 1) {
    this.pos.push(x, y, z);
    this.nrm.push(nx, ny, nz);
    this.uv.push(u, w);
    this.col.push(r, g, b, a);
    return this.vertexCount - 1;
  }

  tri(a: number, b: number, c: number) {
    this.idx.push(a, b, c);
  }

  quad(a: number, b: number, c: number, d: number) {
    this.idx.push(a, b, c, a, c, d);
  }

  /** Flat-shaded quad from four corners (counter-clockwise when seen from the front). */
  flatQuad(p: number[][], uvs: number[][], color: number[], alpha = 1) {
    const [a, b, c] = p;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    const base = this.vertexCount;
    for (let i = 0; i < 4; i++) {
      this.v(p[i][0], p[i][1], p[i][2], nx, ny, nz, uvs[i][0], uvs[i][1], color[0], color[1], color[2], alpha);
    }
    this.quad(base, base + 1, base + 2, base + 3);
  }

  flatTri(p: number[][], color: number[], alpha = 1) {
    const [a, b, c] = p;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    const base = this.vertexCount;
    for (let i = 0; i < 3; i++) this.v(p[i][0], p[i][1], p[i][2], nx, ny, nz, 0, 0, color[0], color[1], color[2], alpha);
    this.tri(base, base + 1, base + 2);
  }

  /** Axis-aligned box (flat shaded). */
  box(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, color: number[], alpha = 1) {
    const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
    const uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
    this.flatQuad([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], uv, color, alpha);
    this.flatQuad([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], uv, color, alpha);
    this.flatQuad([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], uv, color, alpha);
    this.flatQuad([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], uv, color, alpha);
    this.flatQuad([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], uv, color, alpha);
    this.flatQuad([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], uv, color, alpha);
  }

  build(device: pc.GraphicsDevice): pc.Mesh {
    const mesh = new pc.Mesh(device);
    mesh.setPositions(new Float32Array(this.pos));
    mesh.setNormals(new Float32Array(this.nrm));
    mesh.setUvs(0, new Float32Array(this.uv));
    mesh.setColors(new Float32Array(this.col));
    const n = this.vertexCount;
    mesh.setIndices(n > 65535 ? new Uint32Array(this.idx) : new Uint16Array(this.idx));
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    return mesh;
  }
}
