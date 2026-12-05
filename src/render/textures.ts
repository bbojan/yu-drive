import * as pc from 'playcanvas';
import { rng, fbm, vnoise } from '../util';

// Every texture is painted on a tiny canvas and sampled with nearest filtering:
// chunky texels up close, the way PS2 VRAM budgets forced.

type Paint = (ctx: CanvasRenderingContext2D, w: number, h: number, img: ImageData) => void;

function makeCanvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function canvasTexture(device: pc.GraphicsDevice, canvas: HTMLCanvasElement, name: string, opts: { mip?: boolean; clamp?: boolean; linear?: boolean } = {}) {
  const mip = opts.mip ?? true;
  const tex = new pc.Texture(device, {
    name,
    width: canvas.width,
    height: canvas.height,
    format: pc.PIXELFORMAT_RGBA8,
    mipmaps: mip,
    minFilter: opts.linear ? pc.FILTER_LINEAR : mip ? pc.FILTER_LINEAR_MIPMAP_NEAREST : pc.FILTER_NEAREST,
    anisotropy: 2,
    magFilter: opts.linear ? pc.FILTER_LINEAR : pc.FILTER_NEAREST,
    addressU: opts.clamp ? pc.ADDRESS_CLAMP_TO_EDGE : pc.ADDRESS_REPEAT,
    addressV: opts.clamp ? pc.ADDRESS_CLAMP_TO_EDGE : pc.ADDRESS_REPEAT,
  });
  tex.setSource(canvas);
  return tex;
}

function paintTex(device: pc.GraphicsDevice, name: string, w: number, h: number, fn: Paint, opts?: { mip?: boolean; clamp?: boolean; linear?: boolean }) {
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  fn(ctx, w, h, img);
  return canvasTexture(device, c, name, opts);
}

function px(img: ImageData, x: number, y: number, r: number, g: number, b: number, a = 255) {
  const i = (y * img.width + x) * 4;
  img.data[i] = r;
  img.data[i + 1] = g;
  img.data[i + 2] = b;
  img.data[i + 3] = a;
}

export interface Textures {
  asphalt: pc.Texture;
  gravel: pc.Texture;
  ground: pc.Texture;
  rock: pc.Texture;
  pine: pc.Texture;
  needles: pc.Texture;
  clump: pc.Texture;
  canopy: pc.Texture;
  bark: pc.Texture;
  bush: pc.Texture;
  rail: pc.Texture;
  facade: pc.Texture;
  white: pc.Texture;
  banner: pc.Texture;
  clouds: pc.Texture;
  puddle: pc.Texture;
  water: pc.Texture;
  roof: pc.Texture;
  windows: pc.Texture;
  chevron: pc.Texture;
}

export function makeTextures(device: pc.GraphicsDevice): Textures {
  const R = rng(1337);

  // Road: u spans the full carriageway (12 m), v repeats every 16 m.
  const asphalt = paintTex(device, 'asphalt', 256, 512, (ctx, w, h, img) => {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let v = 86 + fbm(x * 0.05, y * 0.05, 4) * 34 + (R() - 0.5) * 30;
        // aggregate stones
        if (R() > 0.93) v += 26;
        // tyre-polished lines are darker and smoother
        const lane = Math.min(Math.abs(x - 64), Math.abs(x - 96), Math.abs(x - 160), Math.abs(x - 192));
        v -= Math.max(0, 10 - lane) * 1.6;
        // old repairs
        const patch = vnoise(x * 0.02 + 3, y * 0.012);
        if (patch > 0.7) v = v * 0.78 + 6;
        // wear toward the edges
        const edge = Math.min(x, w - 1 - x);
        if (edge < 14) v += (14 - edge) * 1.2 * fbm(x * 0.2, y * 0.2, 2);
        px(img, x, y, v, v, v + 4);
      }
    ctx.putImageData(img, 0, 0);
    // painted lines (slightly worn)
    const line = (x0: number, x1: number, y0: number, y1: number, c: number[]) => {
      for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) {
          if (R() < 0.12) continue;
          const i = (y * w + x) * 4, d = img.data;
          d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2];
        }
    };
    line(8, 14, 0, h, [212, 212, 204]);
    line(w - 14, w - 8, 0, h, [212, 212, 204]);
    line(125, 131, 0, 280, [222, 214, 176]);
    // cracks + oil
    for (let k = 0; k < 30; k++) {
      let x = R() * w, y = R() * h;
      for (let s = 0; s < 40; s++) {
        x += (R() - 0.5) * 2.5;
        y += R() * 2;
        px(img, Math.floor(x) & (w - 1), Math.floor(y) & (h - 1), 48, 48, 52);
      }
    }
    for (let k = 0; k < 8; k++) {
      const cx = 40 + R() * 176, cy = R() * h, r = 6 + R() * 10;
      for (let y = -r; y < r; y++)
        for (let x = -r; x < r; x++) {
          if (x * x + y * y > r * r * (0.6 + R() * 0.4)) continue;
          const i = ((((cy + y) | 0) & (h - 1)) * w + (((cx + x) | 0) & (w - 1))) * 4;
          img.data[i] *= 0.7; img.data[i + 1] *= 0.7; img.data[i + 2] *= 0.72;
        }
    }
    ctx.putImageData(img, 0, 0);
  });

  const gravel = paintTex(device, 'gravel', 128, 128, (ctx, w, h, img) => {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const n = fbm(x * 0.25, y * 0.25, 2);
        const stone = vnoise(x * 0.6, y * 0.6) > 0.62;
        const v = 95 + n * 60 + R() * 30 + (stone ? 35 : 0);
        px(img, x, y, v, v * 0.92, v * 0.8);
      }
    ctx.putImageData(img, 0, 0);
  });

  const ground = paintTex(device, 'ground', 128, 128, (ctx, w, h, img) => {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const a = (x / w) * Math.PI * 2, b = (y / h) * Math.PI * 2;
        const n = fbm(Math.cos(a) * 3 + 5, Math.sin(a) * 3 + Math.cos(b) * 3, 4);
        const leaf = fbm(Math.sin(b) * 4 + 9, Math.cos(a) * 4 + Math.sin(b), 3) > 0.55;
        const g = R();
        if (leaf) px(img, x, y, 105 + g * 45, 82 + g * 30, 46 + g * 18);
        else px(img, x, y, 62 + n * 40 + g * 22, 96 + n * 50 + g * 26, 44 + g * 18);
      }
    ctx.putImageData(img, 0, 0);
  });

  const rock = paintTex(device, 'rock', 128, 128, (ctx, w, h, img) => {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const a = (x / w) * Math.PI * 2;
        const n = fbm(Math.cos(a) * 3 + 1, y * 0.06 + Math.sin(a) * 3, 5);
        const strata = Math.sin(y * 0.35 + n * 6) * 0.5 + 0.5;
        const v = 80 + n * 90 + strata * 25 + (R() - 0.5) * 18;
        px(img, x, y, v, v * 0.95, v * 0.86);
      }
    ctx.putImageData(img, 0, 0);
  });

  // Conifer silhouette card (far trees + core of near pines)
  const pine = paintTex(device, 'pine', 128, 256, (ctx, w, h, img) => {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const t = y / h;
        const cx = w / 2 + Math.sin(y * 0.05) * 1.5;
        const trunk = Math.abs(x - cx) < 3 && t > 0.84;
        const layer = (t * 9) % 1;
        const half = (0.05 + t * 0.42) * w * (0.7 + layer * 0.4) * (0.85 + vnoise(x * 0.2, y * 0.2) * 0.3);
        const inside = Math.abs(x - cx) < half && t < 0.9 && vnoise(x * 0.35, y * 0.35) > 0.18;
        if (trunk) px(img, x, y, 66, 46, 30);
        else if (inside) {
          const edge = 1 - Math.abs(x - cx) / half;
          const v = 0.55 + layer * 0.3 + (R() - 0.5) * 0.25 + (x < cx ? 0.1 : -0.06) - edge * 0.15;
          px(img, x, y, 26 * v, 66 * v + 6, 40 * v);
        } else px(img, x, y, 20, 40, 25, 0);
      }
    ctx.putImageData(img, 0, 0);
  });

  // Drooping needle tier seen from the side/below (used for 3D pine skirts)
  const needles = paintTex(device, 'needles', 128, 64, (ctx, w, h, img) => {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const u = x / w, v = y / h;
        const width = 0.15 + u * 0.85;
        const droop = Math.abs(v - 0.35 - u * 0.25) < width * 0.35;
        const frond = vnoise(x * 0.45, y * 0.9) > 0.3;
        if (droop && frond && u > 0.03) {
          const k = 0.5 + vnoise(x * 0.3, y * 0.3) * 0.5 - v * 0.2;
          px(img, x, y, 24 * k, 70 * k + 4, 42 * k);
        } else px(img, x, y, 0, 0, 0, 0);
      }
    ctx.putImageData(img, 0, 0);
  });

  // Broadleaf foliage clump: lumpy ball of leaves with lit top
  const clump = paintTex(device, 'clump', 128, 128, (ctx, w, h, img) => {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const dx = (x - 64) / 60, dy = (y - 64) / 60;
        const r = dx * dx + dy * dy + (fbm(x * 0.09, y * 0.09, 3) - 0.5) * 0.9;
        const leafHole = vnoise(x * 0.7, y * 0.7) < 0.2;
        if (r < 0.8 && !leafHole) {
          const k = 0.55 + fbm(x * 0.2 + 7, y * 0.2, 2) * 0.55 - dy * 0.22;
          px(img, x, y, 56 * k, 92 * k, 36 * k);
        } else px(img, x, y, 0, 0, 0, 0);
      }
    ctx.putImageData(img, 0, 0);
  });

  // Overhanging branch: leafy band reaching over the road (u along branch)
  const canopy = paintTex(device, 'canopy', 256, 128, (ctx, w, h, img) => {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const u = x / w, v = y / h;
        const thick = 0.45 - u * 0.25;
        const band = Math.abs(v - 0.5) < thick + (fbm(x * 0.05, y * 0.05, 3) - 0.5) * 0.35;
        const leaves = vnoise(x * 0.5, y * 0.5) > 0.22 && fbm(x * 0.03 + 4, y * 0.06, 3) > 0.32;
        const branch = Math.abs(v - 0.5 - Math.sin(u * 5) * 0.04) < 0.018 && u < 0.85;
        if (branch) px(img, x, y, 60, 48, 36);
        else if (band && leaves) {
          const k = 0.5 + vnoise(x * 0.25, y * 0.25) * 0.55;
          px(img, x, y, 52 * k, 88 * k, 34 * k);
        } else px(img, x, y, 0, 0, 0, 0);
      }
    ctx.putImageData(img, 0, 0);
  });

  const bark = paintTex(device, 'bark', 32, 64, (ctx, w, h, img) => {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const n = vnoise(x * 0.5, y * 0.08);
        const v = 55 + n * 50 + (R() - 0.5) * 14;
        px(img, x, y, v * 1.05, v * 0.92, v * 0.8);
      }
    ctx.putImageData(img, 0, 0);
  });

  const bush = paintTex(device, 'bush', 64, 32, (ctx, w, h, img) => {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const dx = (x - 32) / 32, dy = (y - 32) / 30;
        const inside = dx * dx + dy * dy + (vnoise(x * 0.3, y * 0.3) - 0.5) * 0.6 < 1 && vnoise(x * 0.8, y * 0.8) > 0.15;
        const v = 0.55 + R() * 0.35 - dy * 0.15;
        if (inside) px(img, x, y, 52 * v, 90 * v, 34 * v);
        else px(img, x, y, 0, 0, 0, 0);
      }
    ctx.putImageData(img, 0, 0);
  });

  const rail = paintTex(device, 'rail', 64, 32, (ctx, w, h, img) => {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const band = y > 7 && y < 24;
        const groove = y === 14 || y === 15 || y === 16;
        const post = x < 5 && !band;
        const rust = vnoise(x * 0.3, y * 0.3) > 0.75;
        const v = band ? (groove ? 140 : 190) + (R() - 0.5) * 16 : post ? 115 : 0;
        if (band || post) px(img, x, y, rust ? v * 0.8 : v, rust ? v * 0.65 : v, rust ? v * 0.5 : v + 6);
        else px(img, x, y, 0, 0, 0, 0);
      }
    ctx.putImageData(img, 0, 0);
  });

  // Yugoslav-modernist apartment block facade
  const facade = paintTex(device, 'facade', 32, 64, (ctx, w, h, img) => {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const wx = x % 8, wy = y % 8;
        const win = wx > 1 && wx < 6 && wy > 2 && wy < 7;
        const balcony = wy === 7;
        if (win) {
          const lit = R() > 0.85;
          px(img, x, y, lit ? 230 : 60, lit ? 200 : 75, lit ? 120 : 95);
        } else if (balcony) px(img, x, y, 150, 150, 145);
        else {
          const v = 175 + (R() - 0.5) * 18;
          px(img, x, y, v, v * 0.97, v * 0.9);
        }
      }
    ctx.putImageData(img, 0, 0);
  });

  const white = paintTex(device, 'white', 4, 4, (ctx, w, h, img) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px(img, x, y, 255, 255, 255);
    ctx.putImageData(img, 0, 0);
  });

  const banner = white;

  // Clay / slate roof tiles (tinted per style through vertex colour)
  const roof = paintTex(device, 'roof', 32, 32, (ctx, w, h, img) => {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const row = Math.floor(y / 4), col = Math.floor((x + (row % 2) * 2) / 4);
        const edge = y % 4 === 3 || (x + (row % 2) * 2) % 4 === 0;
        const v = (edge ? 120 : 200) + (vnoise(col * 1.7, row * 2.3) - 0.5) * 50 + (R() - 0.5) * 14;
        px(img, x, y, v, v, v);
      }
    ctx.putImageData(img, 0, 0);
  });

  // Lit windows overlay: matches the facade grid; dark windows are cut out
  const windows = paintTex(device, 'windows', 32, 64, (ctx, w, h, img) => {
    for (let cy = 0; cy < 8; cy++)
      for (let cx = 0; cx < 4; cx++) {
        const lit = R() < 0.42;
        const warm = R() < 0.75;
        const k = 0.7 + R() * 0.3;
        for (let y = cy * 8; y < cy * 8 + 8; y++)
          for (let x = cx * 8; x < cx * 8 + 8; x++) {
            const wx = x % 8, wy = y % 8;
            const win = wx > 1 && wx < 6 && wy > 2 && wy < 7;
            if (win && lit) px(img, x, y, (warm ? 255 : 170) * k, (warm ? 205 : 200) * k, (warm ? 120 : 255) * k, 255);
            else px(img, x, y, 0, 0, 0, 0);
          }
      }
    ctx.putImageData(img, 0, 0);
  }, { mip: false });

  // Corner warning board: white chevrons on red, pointing right (+u)
  const chevron = paintTex(device, 'chevron', 32, 16, (ctx, w, h, img) => {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const xx = (x + Math.abs(y - 7.5) * 0.9) % 11;
        const white = xx > 2 && xx < 6.5;
        const edge = y === 0 || y === h - 1;
        px(img, x, y, edge ? 40 : white ? 245 : 210, edge ? 40 : white ? 245 : 30, edge ? 40 : white ? 245 : 30);
      }
    ctx.putImageData(img, 0, 0);
  }, { mip: false });

  const clouds = paintTex(device, 'clouds', 128, 128, (ctx, w, h, img) => {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const a = (x / w) * Math.PI * 2, b = (y / h) * Math.PI * 2;
        const n = fbm(Math.cos(a) * 3 + 10, Math.sin(a) * 3 + Math.cos(b) * 3, 5) * 0.6 + fbm(Math.sin(b) * 3 + 20, Math.cos(a) * 2, 4) * 0.4;
        const v = Math.floor(n * 255);
        px(img, x, y, v, v, v);
      }
    ctx.putImageData(img, 0, 0);
  }, { linear: true });

  // R = puddle mask, G/B = ripple normals. Nearest => pixelated puddle edges.
  const puddle = paintTex(device, 'puddle', 64, 64, (ctx, w, h, img) => {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const a = (x / w) * Math.PI * 2, b = (y / h) * Math.PI * 2;
        const n = fbm(Math.cos(a) * 2 + Math.sin(b), Math.sin(a) * 2 + Math.cos(b) * 2, 4);
        const r1 = Math.sin(x * 0.9 + Math.sin(y * 0.3) * 2) * 0.5 + 0.5;
        const r2 = Math.cos(y * 0.8 + Math.sin(x * 0.4) * 2) * 0.5 + 0.5;
        px(img, x, y, n * 255, r1 * 255, r2 * 255);
      }
    ctx.putImageData(img, 0, 0);
  }, { mip: false });

  const water = paintTex(device, 'water', 32, 32, (ctx, w, h, img) => {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const v = vnoise(x * 0.3, y * 0.8);
        px(img, x, y, 60 + v * 40, 90 + v * 40, 105 + v * 40);
      }
    ctx.putImageData(img, 0, 0);
  });

  return { asphalt, gravel, ground, rock, pine, needles, clump, canopy, bark, bush, rail, facade, white, banner, clouds, puddle, water, roof, windows, chevron };
}

/** Yugoslav-style licence plate: black plate, white characters, "XX - TEXT". */
export function plateTexture(device: pc.GraphicsDevice, code: string, text: string, colors: [string, string] = ['#111111', '#eeeeee']) {
  const c = makeCanvas(96, 24);
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#e8e8e8';
  ctx.fillRect(0, 0, 96, 24);
  ctx.fillStyle = '#111';
  ctx.fillRect(1, 1, 94, 22);
  const t = (code ? `${code} - ${text}` : text).toUpperCase().slice(0, 14);
  let size = 15;
  ctx.font = `bold ${size}px "Courier New", monospace`;
  while (ctx.measureText(t).width > 88 && size > 7) {
    size--;
    ctx.font = `bold ${size}px "Courier New", monospace`;
  }
  ctx.fillStyle = '#eee';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(t, 48, 12.5);
  // hard threshold: no anti-aliasing, pure pixels in the plate's two colours
  const hex = (h: string) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
  const bg = hex(colors[0]), fg = hex(colors[1]), rim = [232, 232, 232];
  const img = ctx.getImageData(0, 0, 96, 24);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const px = (i / 4) % 96, py = Math.floor(i / 4 / 96);
    const lum = (d[i] + d[i + 1] + d[i + 2]) / 3;
    const v = px === 0 || py === 0 || px === 95 || py === 23 ? rim : lum > 110 ? fg : bg;
    d[i] = v[0]; d[i + 1] = v[1]; d[i + 2] = v[2];
    d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return canvasTexture(device, c, 'plate', { mip: false, clamp: true });
}

/** Start/finish gantry banner with the stage name. */
export function bannerTexture(device: pc.GraphicsDevice, text: string) {
  const c = makeCanvas(128, 16);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#b31b1b';
  ctx.fillRect(0, 0, 128, 16);
  ctx.fillStyle = '#ffd23a';
  ctx.font = 'bold 11px monospace';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText(text, 64, 8.5, 120);
  for (let x = 0; x < 128; x += 4) {
    ctx.fillStyle = (x / 4) % 2 ? '#111' : '#eee';
    ctx.fillRect(x, 0, 4, 2);
    ctx.fillRect(x, 14, 4, 2);
  }
  return canvasTexture(device, c, 'banner', { mip: false, clamp: true });
}

/** Nickname banner for the rear window: 64x16, drawn without smoothing. */
export function nicknameTexture(device: pc.GraphicsDevice, name: string, bg: string, fg: string) {
  // Render small and blocky: draw at 64x16 with a bitmap-ish font, then
  // threshold alpha so there's no anti-aliasing at all.
  const c = makeCanvas(64, 16);
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 64, 16);
  const text = name.toUpperCase().slice(0, 12);
  let size = 12;
  ctx.font = `bold ${size}px monospace`;
  while (ctx.measureText(text).width > 60 && size > 6) {
    size--;
    ctx.font = `bold ${size}px monospace`;
  }
  ctx.fillStyle = fg;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText(text, 32, 8.5);
  const img = ctx.getImageData(0, 0, 64, 16);
  // hard-threshold every pixel to bg or fg
  const parse = (hex: string) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
  const B = parse(bg), F = parse(fg);
  for (let i = 0; i < img.data.length; i += 4) {
    const d = img.data;
    const distF = Math.abs(d[i] - F[0]) + Math.abs(d[i + 1] - F[1]) + Math.abs(d[i + 2] - F[2]);
    const distB = Math.abs(d[i] - B[0]) + Math.abs(d[i + 1] - B[1]) + Math.abs(d[i + 2] - B[2]);
    const col = distF < distB ? F : B;
    d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return canvasTexture(device, c, 'nick', { mip: false, clamp: true });
}
