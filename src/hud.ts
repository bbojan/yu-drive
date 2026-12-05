import { CARS, CarSpec } from './car/cars';
import { Track } from './world/track';
import { clamp } from './util';
import { T, TS, lang, localName, LANGS, langIndex, LANG_FLAG } from './i18n';
import { Stage, stage, stageName, stageCountry, STAGES } from './world/stage';
import { PT, PLATES, PLATE_COLORS, SpecialPlate, currentPlate, nextLocked, unlockedPlates, plateLabel } from './plates';

export interface RaceRow {
  name: string;
  car: string;
  isPlayer: boolean;
  time: number | null;
  best: number | null;
  color: number[];
}

export const fmt = (t: number | null) => {
  if (t == null || !isFinite(t)) return '--:--.--';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`;
};

const rgb = (c: number[], k = 1) => `rgb(${Math.round(c[0] * 255 * k)},${Math.round(c[1] * 255 * k)},${Math.round(c[2] * 255 * k)})`;

/** Low-res 2D overlay (title, menus, race HUD), upscaled with nearest filtering. */
export class Hud {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  w = 640;
  h = 448;
  private mapPts: [number, number][] = [];
  private mapBox = { x0: 0, z0: 0, s: 1 };

  constructor(canvas: HTMLCanvasElement, track: Track) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.setTrack(track);
  }

  /** Minimap outline for the live stage. */
  setTrack(track: Track) {
    this.mapPts = [];
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const s of track.samples) {
      x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x); z0 = Math.min(z0, s.z); z1 = Math.max(z1, s.z);
    }
    const sc = 96 / Math.max(x1 - x0, z1 - z0);
    this.mapBox = { x0, z0, s: sc };
    for (let i = 0; i < track.count; i += 6) {
      const s = track.samples[i];
      this.mapPts.push(this.mapXY(s.x, s.z));
    }
  }

  private mapXY(x: number, z: number): [number, number] {
    // north (city) at the bottom of the map so "up" points to the summit
    return [(x - this.mapBox.x0) * this.mapBox.s, 96 - (z - this.mapBox.z0) * this.mapBox.s];
  }

  resize(w: number, h: number) {
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.w = w;
    this.h = h;
  }

  /** Clickable / tappable regions of the last drawn menu (later = on top). */
  hits: { x: number; y: number; w: number; h: number; id: string }[] = [];
  touchLayout = false;
  /** HUD units per CSS pixel (to keep clear of the DOM touch controls). */
  cssScale = 1;

  clear() {
    this.ctx.clearRect(0, 0, this.w, this.h);
    this.hits = [];
  }

  hit(x: number, y: number, w: number, h: number, id: string) {
    this.hits.push({ x, y, w, h, id });
  }

  hitAt(x: number, y: number) {
    for (let i = this.hits.length - 1; i >= 0; i--) {
      const r = this.hits[i];
      if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return r.id;
    }
    return null;
  }

  text(t: string, x: number, y: number, size: number, color = '#fff', align: CanvasTextAlign = 'left', shadow = true) {
    const c = this.ctx;
    c.font = `bold ${size}px "Courier New", monospace`;
    c.textAlign = align;
    c.textBaseline = 'top';
    if (shadow) {
      c.fillStyle = 'rgba(0,0,0,0.85)';
      c.fillText(t, x + 2, y + 2);
    }
    c.fillStyle = color;
    c.fillText(t, x, y);
  }

  /** PS2-era italic gradient logo text. */
  logo(t: string, x: number, y: number, size: number) {
    const c = this.ctx;
    c.save();
    c.translate(x, y);
    c.transform(1, 0, -0.22, 1, 0, 0);
    c.font = `900 ${size}px Impact, "Arial Black", sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'top';
    c.fillStyle = '#000';
    c.fillText(t, 4, 4);
    const g = c.createLinearGradient(0, 0, 0, size);
    g.addColorStop(0, '#fff6c8');
    g.addColorStop(0.45, '#ffc21a');
    g.addColorStop(0.55, '#d1400f');
    g.addColorStop(1, '#7a1405');
    c.fillStyle = g;
    c.fillText(t, 0, 0);
    c.lineWidth = 1;
    c.strokeStyle = '#2a0a00';
    c.strokeText(t, 0, 0);
    c.restore();
  }

  /** "YU DRIVE" title: red-blue-white Yugo-era stripes behind a chrome italic wordmark. */
  yuLogo(cx: number, y: number, k: number) {
    const c = this.ctx;
    c.save();
    c.translate(cx, y);
    c.scale(k, k);
    // tricolour speed stripes
    const cols = ['#1f3fa8', '#f2f2f2', '#c81e1e'];
    cols.forEach((col, i) => {
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(-190 + i * 10, 96 + i * 10);
      c.lineTo(190 + i * 10, 96 + i * 10);
      c.lineTo(178 + i * 10, 104 + i * 10);
      c.lineTo(-202 + i * 10, 104 + i * 10);
      c.fill();
    });
    c.transform(1, 0, -0.25, 1, 0, 0);
    c.textAlign = 'center';
    c.textBaseline = 'top';
    // red star
    c.fillStyle = '#c81e1e';
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 7 : 16;
      c.lineTo(-152 + Math.cos(a) * r, 22 + Math.sin(a) * r);
    }
    c.fill();
    c.font = '900 92px Impact, "Arial Black", sans-serif';
    c.fillStyle = '#000';
    c.fillText('YU', -78 + 5, 5);
    const g1 = c.createLinearGradient(0, 0, 0, 92);
    g1.addColorStop(0, '#ffffff');
    g1.addColorStop(0.48, '#9fb8ff');
    g1.addColorStop(0.52, '#1f3fa8');
    g1.addColorStop(1, '#0a1850');
    c.fillStyle = g1;
    c.fillText('YU', -78, 0);
    c.font = '900 70px Impact, "Arial Black", sans-serif';
    c.fillStyle = '#000';
    c.fillText('DRIVE', 62 + 5, 22 + 5);
    const g2 = c.createLinearGradient(0, 22, 0, 92);
    g2.addColorStop(0, '#fff6c8');
    g2.addColorStop(0.45, '#ffc21a');
    g2.addColorStop(0.55, '#d1400f');
    g2.addColorStop(1, '#7a1405');
    c.fillStyle = g2;
    c.fillText('DRIVE', 62, 22);
    c.restore();
  }

  panel(x: number, y: number, w: number, h: number, alpha = 0.6) {
    const c = this.ctx;
    c.fillStyle = `rgba(8,14,30,${alpha})`;
    c.fillRect(x, y, w, h);
    c.fillStyle = 'rgba(120,170,255,0.8)';
    c.fillRect(x, y, w, 1);
    c.fillRect(x, y + h - 1, w, 1);
  }

  /** Simplified national flag (no fine heraldry: PS2-sized pixels). */
  flag(code: string, x: number, y: number, w: number, h: number) {
    const c = this.ctx;
    c.save();
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
    const bands = (cols: string[], vertical = false) => cols.forEach((col, i) => {
      c.fillStyle = col;
      if (vertical) c.fillRect(x + (w * i) / cols.length, y, w / cols.length + 0.5, h);
      else c.fillRect(x, y + (h * i) / cols.length, w, h / cols.length + 0.5);
    });
    const star = (sx: number, sy: number, r: number) => {
      c.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r;
        c.lineTo(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr);
      }
      c.fill();
    };
    switch (code) {
      case 'MK': {
        c.fillStyle = '#d20000';
        c.fillRect(x, y, w, h);
        const cx = x + w / 2, cy = y + h / 2, R = w + h;
        c.fillStyle = '#ffe600';
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4 + (i % 2 ? 0 : 0), sp = i % 2 ? 0.16 : 0.2;
          // rays to the corners are diagonal, others axial
          const ang = i % 2 ? Math.atan2(h, w) * (i === 1 || i === 5 ? 1 : -1) + (i >= 4 ? Math.PI : 0) : a;
          c.beginPath();
          c.moveTo(cx, cy);
          c.lineTo(cx + Math.cos(ang - sp) * R, cy + Math.sin(ang - sp) * R);
          c.lineTo(cx + Math.cos(ang + sp) * R, cy + Math.sin(ang + sp) * R);
          c.fill();
        }
        c.fillStyle = '#d20000';
        c.beginPath(); c.arc(cx, cy, h * 0.22, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#ffe600';
        c.beginPath(); c.arc(cx, cy, h * 0.17, 0, Math.PI * 2); c.fill();
        break;
      }
      case 'SI': {
        bands(['#ffffff', '#0052b4', '#d80027']);
        const sx = x + w * 0.2, sy = y + h * 0.18, sw = h * 0.36, sh = h * 0.44;
        c.fillStyle = '#0052b4';
        c.fillRect(sx, sy, sw, sh * 0.7);
        c.beginPath(); c.moveTo(sx, sy + sh * 0.7); c.lineTo(sx + sw, sy + sh * 0.7); c.lineTo(sx + sw / 2, sy + sh); c.fill();
        c.fillStyle = '#fff';
        c.beginPath(); c.moveTo(sx + sw * 0.15, sy + sh * 0.7); c.lineTo(sx + sw / 2, sy + sh * 0.25); c.lineTo(sx + sw * 0.85, sy + sh * 0.7); c.fill();
        c.strokeStyle = '#d80027'; c.lineWidth = Math.max(1, h * 0.03); c.strokeRect(sx, sy, sw, sh * 0.7);
        break;
      }
      case 'HR': {
        bands(['#ff0000', '#ffffff', '#171796']);
        const n = 5, q = (h * 0.42) / n, sx = x + w / 2 - (q * n) / 2, sy = y + h * 0.3;
        for (let j = 0; j < n; j++)
          for (let i = 0; i < n; i++) { c.fillStyle = (i + j) % 2 ? '#fff' : '#ff0000'; c.fillRect(sx + i * q, sy + j * q, q + 0.3, q + 0.3); }
        c.fillStyle = '#171796';
        c.fillRect(sx, sy - q * 1.1, q * n, q);
        break;
      }
      case 'BA': {
        c.fillStyle = '#002395';
        c.fillRect(x, y, w, h);
        c.fillStyle = '#fecb00';
        c.beginPath(); c.moveTo(x + w * 0.29, y); c.lineTo(x + w * 0.74, y); c.lineTo(x + w * 0.74, y + h); c.fill();
        c.fillStyle = '#fff';
        for (let i = 0; i < 9; i++) {
          const f = (i - 0.5) / 7.5;
          star(x + w * (0.2 + f * 0.47), y + h * f, Math.max(1.2, h * 0.06));
        }
        break;
      }
      case 'RS': bands(['#c6363c', '#0c4076', '#ffffff']); break;
      case 'CG': {
        c.fillStyle = '#d4af37';
        c.fillRect(x, y, w, h);
        const b = Math.max(1, h * 0.07);
        c.fillStyle = '#c40308';
        c.fillRect(x + b, y + b, w - 2 * b, h - 2 * b);
        // golden double-headed eagle, crowned (silhouette)
        c.fillStyle = '#d4af37';
        const cx = x + w / 2, cy = y + h / 2, u = h / 20;
        c.beginPath();
        c.moveTo(cx, cy - 4 * u);
        for (const sd of [1, -1]) {
          // wing: raised feathers outward, then down to the tail
          c.lineTo(cx + sd * 2 * u, cy - 3 * u);
          c.lineTo(cx + sd * 6.5 * u, cy - 6.5 * u);
          c.lineTo(cx + sd * 6 * u, cy - 1 * u);
          c.lineTo(cx + sd * 4.5 * u, cy + 2.5 * u);
          c.lineTo(cx + sd * 2 * u, cy + 2 * u);
          c.lineTo(cx + sd * 2.5 * u, cy + 6 * u);
          c.lineTo(cx, cy + 4.5 * u);
          if (sd === 1) c.lineTo(cx - 2.5 * u, cy + 6 * u);
        }
        c.closePath();
        c.fill();
        // two heads and the crown
        c.fillRect(cx - 3.2 * u, cy - 6.4 * u, 1.8 * u, 2.6 * u);
        c.fillRect(cx + 1.4 * u, cy - 6.4 * u, 1.8 * u, 2.6 * u);
        c.fillRect(cx - 1.3 * u, cy - 8.4 * u, 2.6 * u, 2 * u);
        c.fillStyle = '#c40308';
        c.fillRect(cx - 1.2 * u, cy - 1 * u, 2.4 * u, 3 * u);
        break;
      }
      case 'IT': bands(['#009246', '#ffffff', '#ce2b37'], true); break;
      case 'GB': {
        c.fillStyle = '#012169';
        c.fillRect(x, y, w, h);
        c.lineCap = 'butt';
        const line = (col: string, lw: number, x0: number, y0: number, x1: number, y1: number) => {
          c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
        };
        line('#fff', h * 0.2, x, y, x + w, y + h); line('#fff', h * 0.2, x + w, y, x, y + h);
        line('#c8102e', h * 0.07, x, y, x + w, y + h); line('#c8102e', h * 0.07, x + w, y, x, y + h);
        line('#fff', h * 0.33, x + w / 2, y, x + w / 2, y + h); line('#fff', h * 0.33, x, y + h / 2, x + w, y + h / 2);
        line('#c8102e', h * 0.2, x + w / 2, y, x + w / 2, y + h); line('#c8102e', h * 0.2, x, y + h / 2, x + w, y + h / 2);
        break;
      }
    }
    c.restore();
    c.strokeStyle = 'rgba(0,0,0,0.6)';
    c.lineWidth = 1;
    c.strokeRect(x - 0.5, y - 0.5, w + 1, h + 1);
  }

  /** A licence plate as drawn on the HUD (special plates in their colours). */
  drawPlate(text: string, x: number, y: number, w: number, h: number, colors: [string, string] = ['#111111', '#eeeeee']) {
    const c = this.ctx;
    c.fillStyle = '#e8e8e8';
    c.fillRect(x - 1, y - 1, w + 2, h + 2);
    c.fillStyle = colors[0];
    c.fillRect(x, y, w, h);
    c.font = `bold ${Math.round(h * 0.7)}px "Courier New", monospace`;
    const size = Math.max(7, Math.min(Math.round(h * 0.7), Math.floor((h * 0.7 * (w - 8)) / Math.max(1, c.measureText(text).width))));
    this.text(text, x + w / 2, y + (h - size) / 2 + 1, size, colors[1], 'center', false);
  }

  /** Prominent language chooser: a row of flags with plates, the chosen one lit. */
  langBar(cx: number, y: number, t: number) {
    const c = this.ctx, L = LANGS, cur = langIndex();
    const w = 34, gap = 6, total = L.length * w + (L.length - 1) * gap;
    this.panel(cx - total / 2 - 14, y - 6, total + 28, 88, 0.7);
    this.text(`${T().language}  < L >`, cx, y, 11, '#9cf', 'center', false);
    L.forEach((l, i) => {
      const x = cx - total / 2 + i * (w + gap), yy = y + 16;
      const sel = i === cur;
      this.hit(x - 3, yy - 4, w + 6, 46, `lang:${i}`);
      c.fillStyle = sel ? (Math.floor(t * 4) % 2 ? '#ffd23a' : '#ffe27a') : '#1a2440';
      c.fillRect(x - 2, yy - 2, w + 4, 42);
      this.flag(LANG_FLAG[l.id], x, yy, w, 20);
      c.fillStyle = sel ? '#fff' : '#0c1020';
      c.fillRect(x, yy + 23, w, 15);
      this.text(l.id === 'en' ? 'EN' : l.plate, x + w / 2, yy + 25, 11, sel ? '#111' : '#9ab', 'center', false);
    });
    this.text(`< ${lang().name} >`, cx, y + 62, 14, '#ffd23a', 'center');
  }

  /** Single line shrunk to fit the canvas width (long control hints, narrow screens). */
  fitText(t: string, x: number, y: number, size: number, color: string) {
    this.ctx.font = `bold ${size}px "Courier New", monospace`;
    const w = this.ctx.measureText(t).width;
    this.text(t, x, y, Math.max(6, Math.min(size, Math.floor((size * (this.w - 12)) / w))), color, 'center');
  }

  get portrait() {
    return this.h > this.w;
  }

  /**
   * Stage chooser: big flag, town, country, conditions, lap length and the
   * circuit outline. Arrows / swipe-free taps on < > and a START button.
   */
  stageSelect(idx: number, preview: Track, t: number) {
    const W = this.w, H = this.h, c = this.ctx;
    const st: Stage = STAGES[idx];
    const ts = TS();
    this.logo(ts.title, W / 2, 14, 30);
    this.panel(W - 70, 44, 56, 20, 0.7);
    this.text('◀ ESC', W - 64, 48, 11, '#cfe0ff', 'left', false);
    this.hit(W - 76, 38, 68, 32, 'back');
    const narrow = W < 470;
    const cw = Math.min(W - 24, narrow ? 360 : 520), chH = narrow ? 420 : 270;
    const cx0 = Math.round(W / 2 - cw / 2), cy0 = narrow ? Math.max(76, Math.round(H / 2 - chH / 2)) : 70;
    this.panel(cx0, cy0, cw, chH, 0.78);
    // flag + names
    const fw = narrow ? 150 : 132, fh = Math.round(fw * 0.6);
    const fx = narrow ? Math.round(W / 2 - fw / 2) : cx0 + 40, fy = cy0 + 18;
    this.flag(st.flag, fx, fy, fw, fh);
    const tx = narrow ? W / 2 : fx + fw + 22, align: CanvasTextAlign = narrow ? 'center' : 'left';
    let ty = narrow ? fy + fh + 14 : fy + 4;
    const name = stageName(st), country = stageCountry(st);
    const maxW = narrow ? cw - 60 : cx0 + cw - tx - 40;
    c.font = 'bold 28px "Courier New", monospace';
    const nSize = Math.max(14, Math.min(28, Math.floor((28 * maxW) / Math.max(1, c.measureText(name).width))));
    this.text(name, tx, ty, nSize, '#ffd23a', align);
    ty += nSize + 6;
    c.font = 'bold 13px "Courier New", monospace';
    const cSize = Math.max(9, Math.min(13, Math.floor((13 * maxW) / Math.max(1, c.measureText(country).width))));
    this.text(country, tx, ty, cSize, '#cfe0ff', align);
    ty += 22;
    const colors: Record<string, string> = { night: '#9aa8ff', golden: '#ffb347', sunrise: '#ff9a8a', sunny: '#ffe066', day: '#cfe8ff', halfRain: '#7cc8ff', halfSnow: '#ffffff' };
    for (const k of st.cond) {
      this.text(ts.cond[k], tx, ty, 12, colors[k], align);
      ty += 16;
    }
    this.text(`${ts.lap} ${(preview.length / 1000).toFixed(2)} km`, tx, ty + 2, 11, '#9ab', align);
    // circuit outline
    const mapS = narrow ? 120 : 112;
    const mx0 = narrow ? W / 2 - mapS / 2 : cx0 + cw - mapS - 40, my0 = narrow ? ty + 22 : cy0 + chH - mapS - 46;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const p of preview.samples) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
    const k = mapS / Math.max(x1 - x0, z1 - z0);
    const ox = mx0 + (mapS - (x1 - x0) * k) / 2, oz = my0 + (mapS - (z1 - z0) * k) / 2;
    const P = (x: number, z: number): [number, number] => [ox + (x - x0) * k, oz + mapS - (z - z0) * k - (mapS - (z1 - z0) * k)];
    c.lineJoin = 'round';
    for (const [lw, col] of [[6, 'rgba(0,0,0,0.7)'], [3, '#e8eefc']] as const) {
      c.strokeStyle = col; c.lineWidth = lw;
      c.beginPath();
      preview.samples.forEach((p, i) => { if (i % 4) return; const [a, b] = P(p.x, p.z); if (i) c.lineTo(a, b); else c.moveTo(a, b); });
      c.closePath(); c.stroke();
    }
    // weather part of the lap in its colour
    c.strokeStyle = st.weather === 'snow' ? '#9fe4ff' : '#4fb3ff'; c.lineWidth = 3;
    c.beginPath();
    let on = false;
    preview.samples.forEach((p, i) => {
      if (i % 2) return;
      const [a, b] = P(p.x, p.z);
      if (p.wet > 0.5) { if (on) c.lineTo(a, b); else c.moveTo(a, b); on = true; } else on = false;
    });
    if (st.weather !== 'none') c.stroke();
    const [sx, sy] = P(preview.samples[0].x, preview.samples[0].z);
    c.fillStyle = '#ffd23a'; c.fillRect(sx - 3, sy - 3, 6, 6);
    // arrows at the card edges
    const ay = narrow ? fy + fh / 2 - 14 : cy0 + chH / 2 - 30;
    for (const [dir, bx] of [[-1, cx0 + 6], [1, cx0 + cw - 30]] as const) {
      c.fillStyle = '#ffd23a';
      c.fillRect(bx, ay, 24, 28);
      this.text(dir < 0 ? '<' : '>', bx + 12, ay + 5, 18, '#111', 'center', false);
      this.hit(bx - 8, ay - 10, 40, 48, `stage:${dir}`);
    }
    // page dots
    STAGES.forEach((_, i) => {
      c.fillStyle = i === idx ? '#ffd23a' : '#3a4a70';
      c.fillRect(W / 2 - STAGES.length * 7 + i * 14 + 3, cy0 + chH - 32, 8, 8);
    });
    // START
    const pulse = 0.75 + 0.25 * Math.sin(t * 5);
    const bw = 170, bx = W / 2 - bw / 2, by = cy0 + chH + 12;
    c.fillStyle = `rgba(70,200,110,${pulse})`;
    c.fillRect(bx, by, bw, 30);
    this.text(`▶ ${T().go}`, W / 2, by + 7, 16, '#111', 'center', false);
    this.hit(bx - 6, by - 6, bw + 12, 42, 'stagego');
  }

  /** Simplified state emblem of Yugoslavia (1963-1992): red star over six torches
   *  joined in one flame, a wreath of wheat and the blue ribbon dated 29 XI 1943. */
  emblem(cx: number, cy: number, s: number) {
    const c = this.ctx, k = s / 100;
    c.save();
    c.translate(cx, cy);
    c.scale(k, k);
    // wheat wreath: grains along two arcs, mirrored
    for (const side of [-1, 1]) {
      for (let i = 0; i < 11; i++) {
        const a = Math.PI / 2 + side * (0.25 + i * 0.24);
        const x = Math.cos(a) * 38, y = Math.sin(a) * 40 - 2;
        c.save();
        c.translate(x, y);
        c.rotate(a + (side * Math.PI) / 2);
        c.fillStyle = i % 2 ? '#e2b02a' : '#c8901c';
        c.beginPath();
        c.ellipse(0, 0, 4.2, 8, 0, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
    }
    // six torches fanned from the bottom
    for (let i = 0; i < 6; i++) {
      const a = (i - 2.5) * 0.2;
      c.save();
      c.translate(0, 34);
      c.rotate(a);
      c.fillStyle = i % 2 ? '#c4c4c4' : '#e6e6e6';
      c.fillRect(-2.8, -46, 5.6, 44);
      c.fillStyle = '#5a4630';
      c.fillRect(-3.6, -50, 7.2, 6);
      c.restore();
    }
    // one flame over all torches
    const flame = (w: number, h: number, col: string) => {
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(0, -14 - h);
      c.bezierCurveTo(w * 0.6, -14 - h * 0.6, w, -16, w * 0.55, -6);
      c.quadraticCurveTo(0, 0, -w * 0.55, -6);
      c.bezierCurveTo(-w, -16, -w * 0.6, -14 - h * 0.6, 0, -14 - h);
      c.fill();
    };
    c.save();
    c.translate(0, -6);
    flame(24, 24, '#d8261c');
    flame(15, 15, '#ff8a1c');
    flame(7, 8, '#ffd84a');
    c.restore();
    // red star with a gold rim
    const star = (r: number, col: string) => {
      c.fillStyle = col;
      c.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.42 : r;
        c.lineTo(Math.cos(a) * rr, -48 + Math.sin(a) * rr);
      }
      c.closePath();
      c.fill();
    };
    star(13, '#ffd23a');
    star(10, '#d8261c');
    // blue ribbon with the date
    c.fillStyle = '#1f3fa8';
    c.fillRect(-30, 33, 60, 12);
    c.beginPath();
    c.moveTo(-30, 33); c.lineTo(-38, 39); c.lineTo(-30, 45); c.fill();
    c.beginPath();
    c.moveTo(30, 33); c.lineTo(38, 39); c.lineTo(30, 45); c.fill();
    c.fillStyle = '#fff';
    c.font = 'bold 9px "Courier New", monospace';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('29.XI.1943', 0, 39.5);
    c.restore();
  }

  /** Top-right title button that plays the anthem ("Hej, Slaveni"). */
  anthemButton(t: number, playing: boolean) {
    const s = 58, x = this.w - s - 18, y = 10;
    const c = this.ctx;
    c.fillStyle = 'rgba(8,14,30,0.45)';
    c.fillRect(x, y, s + 8, s + 24);
    const pulse = playing ? 0.55 + 0.45 * Math.abs(Math.sin(t * 3)) : 0.45;
    c.strokeStyle = `rgba(255,210,58,${pulse})`;
    c.lineWidth = 2;
    c.strokeRect(x + 1, y + 1, s + 6, s + 22);
    this.emblem(x + 4 + s / 2, y + 4 + s * 0.58, s);
    const label = { mk: 'ХИМНА', sr: 'ХИМНА', it: 'INNO', en: 'ANTHEM' }[lang().id] ?? 'HIMNA';
    this.text(`${playing ? '■' : '♪'} ${label}`, x + 4 + s / 2, y + s + 8, 9, playing ? '#ffd23a' : '#cfe0ff', 'center', false);
    this.hit(x, y, s + 8, s + 24, 'anthem');
  }

  title(t: number, padHint: boolean, touch = false, anthem = false) {
    const cx = this.w / 2;
    this.ctx.fillStyle = 'rgba(0,0,0,0.25)';
    this.ctx.fillRect(0, 0, this.w, this.h);
    // portrait: move the block down towards the middle of the tall screen
    const oy = this.portrait ? Math.round((this.h - 448) * 0.3) : 0;
    this.yuLogo(cx, 56 + oy, 1);
    const d = T();
    this.hit(0, 0, this.w, this.h, 'title');
    const st = stage();
    const head = `${d.stage}: ${stageName()}`;
    this.ctx.font = 'bold 13px "Courier New", monospace';
    const tw = this.ctx.measureText(head).width;
    // the stage line is a button: tap / click opens stage select
    const bw = Math.max(tw, 120) + 80, bx = cx - bw / 2;
    this.panel(bx, 186 + oy, bw, 37, 0.65);
    this.flag(st.flag, cx - tw / 2 - 30, 190 + oy, 24, 15);
    this.text(head, cx, 191 + oy, 13, '#cfe0ff', 'center');
    this.text(`${stageCountry()}  ▶`, cx, 207 + oy, 11, '#ffd23a', 'center');
    this.hit(bx, 186 + oy, bw, 37, 'stagebtn');
    this.text(`${d.credit} BOJAN BOZINOVSKI - BUSH`, cx, this.h - 62, 11, '#ffd23a', 'center');
    // start prompt drawn as a see-through button; the frame pulses, the text stays readable
    const label = padHint ? d.pressPad : touch ? d.pressEnter.replace(/ENTER|INVIO/, 'OK') : d.pressEnter;
    this.ctx.font = 'bold 18px "Courier New", monospace';
    const lw = this.ctx.measureText(label).width + 48, lx = cx - lw / 2, ly = 326 + oy;
    const c = this.ctx, pulse = 0.55 + 0.45 * Math.abs(Math.sin(t * 3));
    c.fillStyle = 'rgba(8,14,30,0.45)';
    c.fillRect(lx, ly, lw, 34);
    c.strokeStyle = `rgba(255,210,58,${pulse})`;
    c.lineWidth = 2;
    c.strokeRect(lx + 1, ly + 1, lw - 2, 32);
    this.text(label, cx, ly + 8, 18, '#fff', 'center');
    this.hit(lx, ly, lw, 34, 'startbtn');
    this.langBar(cx, 232 + oy, t);
    this.anthemButton(t, anthem);
    if (!touch) {
      this.fitText(d.keys, cx, this.h - 40, 9, '#9ab');
      this.fitText(d.pad, cx, this.h - 26, 9, '#9ab');
    }
  }

  select(carIdx: number, colorIdx: number, row: number, laps: number, nick: string, editingNick: boolean, t: number, defaultNick = '') {
    const spec: CarSpec = CARS[carIdx];
    const W = this.w;
    const d = T();
    this.logo(d.carSelect, W / 2, 14, 30);
    // back button top-right (the radio head unit owns the top-left corner)
    this.panel(W - 70, 44, 56, 20, 0.7);
    this.text('◀ ESC', W - 64, 48, 11, '#cfe0ff', 'left', false);
    this.hit(W - 76, 38, 68, 32, 'back');
    // left panel: stats (portrait: both panels stacked under the car)
    const narrow = W < 470;
    // portrait: info on top, options at the bottom, the car stays visible in between
    const px = narrow ? Math.round(W / 2 - 105) : 16, py = 72;
    this.panel(px, py, 210, 236);
    this.text(localName(spec.name), px + 10, py + 8, 18, '#ffd23a');
    this.text(`${localName(spec.origin)}  ${spec.drive}`, px + 10, py + 30, 11, '#9cf');
    const wrap = (s: string, y: number) => {
      const words = s.split(' ');
      let line = '';
      let yy = y;
      for (const w of words) {
        if ((line + w).length > 30) { this.text(line, px + 10, yy, 10, '#dde'); line = ''; yy += 12; }
        line += w + ' ';
      }
      this.text(line, px + 10, yy, 10, '#dde');
    };
    wrap(d.blurbs[spec.id] ?? spec.blurb, py + 46);
    const bar = (label: string, v: number, y: number) => {
      this.text(label, px + 10, y, 10, '#bcd', 'left', false);
      this.ctx.fillStyle = '#1a2440';
      this.ctx.fillRect(px + 80, y + 1, 112, 8);
      const segs = Math.round(clamp(v, 0, 1) * 14);
      for (let i = 0; i < segs; i++) {
        this.ctx.fillStyle = i < 9 ? '#4fc3ff' : i < 12 ? '#ffd23a' : '#ff5a3a';
        this.ctx.fillRect(px + 81 + i * 8, y + 2, 6, 6);
      }
    };
    bar(d.stats[0], spec.power / 80, py + 92);
    bar(d.stats[1], spec.power / spec.mass / 0.095, py + 108);
    bar(d.stats[2], (spec.grip - 0.9) / 0.16, py + 124);
    bar(d.stats[3], Math.cbrt((spec.power * 1000) / spec.drag) / 56, py + 140);
    bar(d.stats[4], spec.roll / 2.3, py + 156);
    this.text(`${spec.power} kW  ${spec.mass} kg  ${spec.gears.length} ${d.gears}`, px + 10, py + 176, 10, '#9ab');
    this.text(`${carIdx + 1} / ${CARS.length}`, px + 10, py + 214, 10, '#789');

    // right panel: options
    const ox = narrow ? px : W - 226, oy = narrow ? this.h - 298 : 64;
    this.panel(ox, oy, 210, 288);
    const rows = [...d.rows.slice(0, 4), PT().row, ...d.rows.slice(4)];
    rows.forEach((r, i) => {
      const y = oy + 10 + i * 36;
      const sel = row === i;
      // whole row selects; the drawn arrow buttons at the panel edges step
      const arrows = i === 0 || i === 2 || i === 4 || i === 5;
      this.hit(ox + 4, y - 4, 202, 36, `row:${i}:0`);
      if (sel) {
        this.ctx.fillStyle = `rgba(255,210,58,${0.18 + 0.1 * Math.sin(t * 6)})`;
        this.ctx.fillRect(ox + 4, y - 4, 202, 36);
      }
      this.text(r, ox + 12, y, 11, sel ? '#ffd23a' : '#9cf', 'left', false);
      let val = '';
      if (i === 0) val = localName(spec.name);
      if (i === 2) val = `${laps}`;
      if (i === 3) val = editingNick ? `${nick}${Math.floor(t * 3) % 2 ? '_' : ' '}` : nick || localName(defaultNick);
      if (i === 5) val = lang().name;

      if (i === 1) {
        spec.colors.forEach((c, k) => {
          this.ctx.fillStyle = k === colorIdx ? '#fff' : '#223';
          this.ctx.fillRect(ox + 12 + k * 30, y + 14, 24, 14);
          this.hit(ox + 10 + k * 30, y + 4, 28, 28, `color:${k}`);
          this.ctx.fillStyle = rgb(c);
          this.ctx.fillRect(ox + 14 + k * 30, y + 16, 20, 10);
        });
      } else if (arrows) {
        // ◀ value ▶ : arrow boxes exactly where they are hit-tested
        for (const [dir, bx] of [[-1, ox + 8], [1, ox + 178]] as const) {
          this.ctx.fillStyle = sel ? '#ffd23a' : 'rgba(120,170,255,0.35)';
          this.ctx.fillRect(bx, y + 12, 24, 18);
          this.text(dir < 0 ? '<' : '>', bx + 12, y + 13, 14, sel ? '#111' : '#fff', 'center', false);
          this.hit(bx - 6, y - 4, 36, 36, `row:${i}:${dir}`);
        }
        if (i === 4) {
          const sp = currentPlate();
          this.drawPlate(sp ? plateLabel(sp) : `${lang().plate} - ${localName(nick || defaultNick)}`.toUpperCase().slice(0, 14), ox + 40, y + 12, 130, 18, sp ? PLATE_COLORS[sp.style] : undefined);
        } else this.text(val, ox + 105, y + 14, val.length > 14 ? 11 : 14, '#fff', 'center', false);
      } else if (i === 6) {
        // always-visible START button: tap / click starts the race
        const pulse = 0.75 + 0.25 * Math.sin(t * 5);
        this.ctx.fillStyle = sel ? `rgba(255,210,58,${pulse})` : 'rgba(70,200,110,0.85)';
        this.ctx.fillRect(ox + 60, y + 10, 140, 22);
        this.text(`▶ ${d.go}`, ox + 130, y + 13, 14, '#111', 'center', false);
      } else this.text(val, ox + 12, y + 14, 14, '#fff', 'left', false);
    });
    // hint line: typing help, or what unlocks the next plate
    const nl = nextLocked();
    const hint = editingNick ? d.typeName : row === 4 ? (nl ? `🔒 ${plateLabel(nl)}: ${PT().hint[nl.id]}` : `${unlockedPlates().length}/${PLATES.length}`) : d.editHint;
    this.text(hint, ox + 12, oy + 272, 9, row === 4 ? '#ffd23a' : '#789', 'left', false);
  }

  race(o: {
    pos: number; total: number; lap: number; laps: number; time: number; lapTime: number; best: number | null; last: number | null;
    turbo: number; boosting: boolean; trip?: number;
    kmh: number; rpm: number; redline: number; gear: number; reversing: boolean;
    cars: { x: number; z: number; color: number[]; player: boolean }[];
    wrongWay: boolean; wet: number; snow?: boolean; message: string | null; messageT: number; camName: string | null;
  }) {
    const c = this.ctx, W = this.w, H = this.h;
    // position
    // left edge is reserved for the radio head unit
    const px0 = 64;
    this.text(`${o.pos}`, px0, 12, 44, '#ffd23a');
    this.text(`/${o.total}`, px0 + (o.pos > 9 ? 52 : 28), 34, 16, '#fff');
    const d = T();
    this.text(d.pos, px0 + 2, 58, 10, '#9cf');
    // lap & times
    const tx = W - 170;
    this.panel(tx, 10, 160, 66, 0.45);
    const pad = (s: string) => s.padEnd(Math.max(d.time.length, d.lap.length, d.best.length) + 1);
    this.text(`${d.lap} ${Math.min(o.lap, o.laps)}/${o.laps}`, tx + 8, 14, 14, '#fff', 'left', false);
    this.text(`${pad(d.time)}${fmt(o.time)}`, tx + 8, 32, 11, '#dfe', 'left', false);
    this.text(`${pad(d.lap)}${fmt(o.lapTime)}`, tx + 8, 45, 11, '#dfe', 'left', false);
    this.text(`${pad(d.best)}${fmt(o.best)}`, tx + 8, 58, 11, '#ffd23a', 'left', false);

    // Gauge cluster (turbo bar | speed | tacho) spans cx-150 .. cx+58, cy-58 .. cy+60.
    // Touch: sticks sit in the bottom corners (178 css px tall, 190 wide incl.
    // margin), so the cluster goes between them, or above the left stick if
    // the screen is too narrow (portrait phones).
    let cx = W - 74, cy = H - 70;
    if (this.touchLayout) {
      const k = this.cssScale;
      const left = 192 * k, right = W - 258 * k; // left stick | turbo/HB buttons
      if (right - left >= 212) { cx = (left + right) / 2 + 46; cy = H - 66; }
      else { cx = 160; cy = H - 190 * k - 66; }
    }
    const R = 52;
    c.fillStyle = 'rgba(8,14,30,0.55)';
    c.beginPath();
    c.arc(cx, cy, R + 6, 0, Math.PI * 2);
    c.fill();
    const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
    for (let i = 0; i <= 8; i++) {
      const f = i / 8;
      const a = a0 + (a1 - a0) * f;
      c.strokeStyle = f > 0.85 ? '#ff4a2a' : '#bcd';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(cx + Math.cos(a) * (R - 8), cy + Math.sin(a) * (R - 8));
      c.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
      c.stroke();
    }
    const f = clamp(o.rpm / (o.redline * 1.1), 0, 1);
    const an = a0 + (a1 - a0) * f;
    c.strokeStyle = '#ff7a1a';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(cx, cy);
    c.lineTo(cx + Math.cos(an) * (R - 4), cy + Math.sin(an) * (R - 4));
    c.stroke();
    this.text(o.reversing ? 'R' : `${o.gear}`, cx, cy + 12, 20, '#ffd23a', 'center', false);
    this.text(`${Math.round(o.kmh)}`, cx - 70, cy + 24, 32, '#fff', 'right');
    this.text('km/h', cx - 68, cy + 40, 11, '#9cf');
    // turbo tank
    const bx = cx - 150, by = cy + 52;
    // the TURBO label is a small toggle button (easter egg, same as typing Y U)
    const trip = o.trip ?? 0;
    c.fillStyle = trip > 0 ? `rgba(${Math.round(128 + 127 * Math.sin(o.time * 5))},60,${Math.round(128 + 127 * Math.cos(o.time * 4))},0.55)` : 'rgba(8,14,30,0.6)';
    c.fillRect(bx - 10, by - 17, 35, 14);
    c.strokeStyle = trip > 0 ? '#ffd23a' : 'rgba(150,200,255,0.75)';
    c.lineWidth = 1;
    c.strokeRect(bx - 9.5, by - 16.5, 34, 13);
    this.text('TURBO', bx + 7.5, by - 14, 9, trip > 0 ? '#fff' : o.boosting ? '#ff9a2a' : '#9cf', 'center', false);
    this.hit(bx - 16, by - 22, 46, 30, 'trip');
    c.fillStyle = 'rgba(8,14,30,0.6)';
    c.fillRect(bx, by, 84, 7);
    const segs = Math.round(clamp(o.turbo, 0, 1) * 12);
    for (let i = 0; i < segs; i++) {
      c.fillStyle = o.boosting && Math.floor(o.time * 16) % 2 ? '#fff2a0' : i < 8 ? '#ff7a1a' : '#ffd23a';
      c.fillRect(bx + 1 + i * 7, by + 1, 5, 5);
    }

    // minimap
    const mx = 14, my = this.touchLayout ? 96 : H - 118;
    c.fillStyle = 'rgba(8,14,30,0.45)';
    c.fillRect(mx - 6, my - 6, 110, 110);
    c.strokeStyle = 'rgba(230,240,255,0.85)';
    c.lineWidth = 2;
    c.beginPath();
    this.mapPts.forEach(([x, y], i) => (i ? c.lineTo(mx + x, my + y) : c.moveTo(mx + x, my + y)));
    c.closePath();
    c.stroke();
    for (const car of o.cars) {
      const [x, y] = this.mapXY(car.x, car.z);
      c.fillStyle = car.player ? '#ffd23a' : rgb(car.color);
      const s = car.player ? 5 : 3;
      c.fillRect(Math.round(mx + x - s / 2), Math.round(my + y - s / 2), s, s);
    }
    if (o.wet > 0.3) this.text(o.snow ? TS().snow : d.wet, mx + 2, my - 20, 11, o.snow ? '#fff' : '#7cf');

    if (o.wrongWay && Math.floor(o.time * 3) % 2 === 0) this.text(d.wrongWay, W / 2, H / 2 - 60, 26, '#ff4a2a', 'center');
    if (o.message) {
      const k = clamp(o.messageT, 0, 1);
      this.text(o.message, W / 2, H / 2 - 100, o.message.length < 4 ? 64 : 28, k > 0 ? '#ffd23a' : '#fff', 'center');
    }
    if (o.camName) this.text(o.camName, W / 2, H - 30, 11, '#cde', 'center');
  }

  countdown(n: number) {
    const W = this.w, H = this.h;
    const label = n > 0 ? `${n}` : T().goMsg;
    this.logo(label, W / 2, H / 2 - 90, 90);
  }

  pause(sel: number, opts: string[]) {
    const W = this.w, H = this.h;
    this.ctx.fillStyle = 'rgba(0,0,10,0.55)';
    this.ctx.fillRect(0, 0, W, H);
    this.logo(T().pause, W / 2, 90, 44);
    opts.forEach((o, i) => this.hit(W / 2 - 150, 166 + i * 28, 300, 26, `pause:${i}`));
    opts.forEach((o, i) => this.text(i === sel ? `> ${o} <` : o, W / 2, 170 + i * 28, 16, i === sel ? '#ffd23a' : '#dde', 'center'));
  }

  results(rows: RaceRow[], t: number, fresh: SpecialPlate[] = []) {
    const W = this.w;
    this.ctx.fillStyle = 'rgba(0,0,10,0.5)';
    this.ctx.fillRect(0, 0, W, this.h);
    this.hit(0, 0, W, this.h, 'results');
    this.logo(T().results, W / 2, 20, 40);
    const narrow = W < 480;
    const pw = narrow ? W - 20 : 460;
    const x0 = W / 2 - pw / 2;
    this.panel(x0, 76, pw, 22 * rows.length + 20);
    rows.forEach((r, i) => {
      const y = 86 + i * 22;
      const col = r.isPlayer ? '#ffd23a' : '#e6ecff';
      this.ctx.fillStyle = rgb(r.color);
      this.ctx.fillRect(x0 + 40, y + 2, 10, 10);
      this.text(`${i + 1}`, x0 + 14, y, 13, col, 'left', false);
      this.text(localName(r.name), x0 + 58, y, 13, col, 'left', false);
      const time = r.time != null ? fmt(r.time) : 'DNF';
      if (narrow) {
        // name + car on one column, time on the right
        this.text(localName(r.car), x0 + 58, y + 13, 8, '#9cf', 'left', false);
        this.text(time, x0 + pw - 10, y, 13, col, 'right', false);
      } else {
        this.text(localName(r.car), x0 + 190, y, 11, '#9cf', 'left', false);
        this.text(time, x0 + 330, y, 13, col, 'left', false);
        this.text(fmt(r.best), x0 + 410, y + 2, 9, '#9ab', 'left', false);
      }
    });
    // newly unlocked plates, flashing
    if (fresh.length) {
      const y0 = 76 + 22 * rows.length + 30;
      if (Math.floor(t * 3) % 2 === 0) this.text(`★ ${PT().fresh} ★`, W / 2, y0, 14, '#ffd23a', 'center');
      fresh.forEach((p, i) => {
        const pw2 = 120, gap = 14, all = fresh.length * pw2 + (fresh.length - 1) * gap;
        this.drawPlate(plateLabel(p), W / 2 - all / 2 + i * (pw2 + gap), y0 + 22, pw2, 20, PLATE_COLORS[p.style]);
      });
    }
    if (Math.floor(t * 2) % 2 === 0) this.text(T().again, W / 2, this.h - 40, 12, '#fff', 'center');
  }

  /** Loading screen: stage being built, the step in progress and how far along it is. */
  loading(step: string, frac: number) {
    this.clear();
    const c = this.ctx, W = this.w, H = this.h;
    c.fillStyle = '#000';
    c.fillRect(0, 0, W, H);
    this.yuLogo(W / 2, H / 2 - 120, 0.8);
    const st = stage();
    const head = `${TS().loading}: ${stageName()}`;
    c.font = 'bold 14px "Courier New", monospace';
    const tw = c.measureText(head).width;
    this.flag(st.flag, W / 2 - tw / 2 - 34, H / 2 + 2, 26, 16);
    this.text(head, W / 2, H / 2 + 4, 14, '#ffd23a', 'center');
    const bw = Math.min(300, W - 60), bx = W / 2 - bw / 2, by = H / 2 + 30;
    c.fillStyle = '#1a2440';
    c.fillRect(bx, by, bw, 12);
    const segs = Math.round(clamp(frac, 0, 1) * (bw / 6));
    for (let i = 0; i < segs; i++) {
      c.fillStyle = i % 2 ? '#4fc3ff' : '#7fd6ff';
      c.fillRect(bx + 1 + i * 6, by + 2, 5, 8);
    }
    this.text(`${step}...  ${Math.round(frac * 100)}%`, W / 2, by + 20, 11, '#9cf', 'center');
  }
}
