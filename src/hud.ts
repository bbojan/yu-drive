import { CARS, CarSpec } from './car/cars';
import { Track } from './world/track';
import { clamp } from './util';
import { T, lang, localName, LANGS, langIndex } from './i18n';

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

  /** Prominent language chooser: a row of plates, the chosen one lit. */
  langBar(cx: number, y: number, t: number) {
    const c = this.ctx, L = LANGS, cur = langIndex();
    const w = 34, gap = 6, total = L.length * w + (L.length - 1) * gap;
    this.panel(cx - total / 2 - 14, y - 6, total + 28, 66, 0.7);
    this.text(`${T().language}  < L >`, cx, y, 11, '#9cf', 'center', false);
    L.forEach((l, i) => {
      const x = cx - total / 2 + i * (w + gap), yy = y + 16;
      const sel = i === cur;
      this.hit(x - 3, yy - 6, w + 6, 26, `lang:${i}`);
      c.fillStyle = sel ? (Math.floor(t * 4) % 2 ? '#ffd23a' : '#ffe27a') : '#1a2440';
      c.fillRect(x - 2, yy - 2, w + 4, 18);
      c.fillStyle = sel ? '#fff' : '#0c1020';
      c.fillRect(x, yy, w, 14);
      this.text(l.id === 'en' ? 'EN' : l.plate, x + w / 2, yy + 1, 11, sel ? '#111' : '#9ab', 'center', false);
    });
    this.text(`< ${lang().name} >`, cx, y + 38, 14, '#ffd23a', 'center');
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

  title(t: number, padHint: boolean, touch = false) {
    const cx = this.w / 2;
    this.ctx.fillStyle = 'rgba(0,0,0,0.25)';
    this.ctx.fillRect(0, 0, this.w, this.h);
    // portrait: move the block down towards the middle of the tall screen
    const oy = this.portrait ? Math.round((this.h - 448) * 0.3) : 0;
    this.yuLogo(cx, 56 + oy, 1);
    const d = T();
    this.hit(0, 0, this.w, this.h, 'title');
    this.text(`${d.stage}: VODNO FOREST`, cx, 196 + oy, 13, '#cfe0ff', 'center');
    this.text(d.place, cx, 214 + oy, 11, '#9ab', 'center');
    this.text(`${d.credit} BOJAN BOZINOVSKI - BUSH`, cx, this.h - 62, 11, '#ffd23a', 'center');
    if (Math.floor(t * 2) % 2 === 0) this.text(padHint ? d.pressPad : touch ? d.pressEnter.replace(/ENTER|INVIO/, 'OK') : d.pressEnter, cx, 312 + oy, 18, '#fff', 'center');
    this.langBar(cx, 232 + oy, t);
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
    const ox = narrow ? px : W - 226, oy = narrow ? this.h - 262 : 64;
    this.panel(ox, oy, 210, 252);
    const rows = d.rows;
    rows.forEach((r, i) => {
      const y = oy + 10 + i * 36;
      const sel = row === i;
      // whole row selects; the drawn arrow buttons at the panel edges step
      const arrows = i === 0 || i === 2 || i === 4;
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
      if (i === 4) val = lang().name;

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
        this.text(val, ox + 105, y + 14, val.length > 14 ? 11 : 14, '#fff', 'center', false);
      } else if (i === 5) {
        // always-visible START button: tap / click starts the race
        const pulse = 0.75 + 0.25 * Math.sin(t * 5);
        this.ctx.fillStyle = sel ? `rgba(255,210,58,${pulse})` : 'rgba(70,200,110,0.85)';
        this.ctx.fillRect(ox + 60, y + 10, 140, 22);
        this.text(`▶ ${d.go}`, ox + 130, y + 13, 14, '#111', 'center', false);
      } else this.text(val, ox + 12, y + 14, 14, '#fff', 'left', false);
    });
    this.text(editingNick ? d.typeName : d.editHint, ox + 12, oy + 236, 9, '#789', 'left', false);
  }

  race(o: {
    pos: number; total: number; lap: number; laps: number; time: number; lapTime: number; best: number | null; last: number | null;
    turbo: number; boosting: boolean;
    kmh: number; rpm: number; redline: number; gear: number; reversing: boolean;
    cars: { x: number; z: number; color: number[]; player: boolean }[];
    wrongWay: boolean; wet: number; message: string | null; messageT: number; camName: string | null;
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
    this.text('TURBO', bx, by - 13, 9, o.boosting ? '#ff9a2a' : '#9cf', 'left', false);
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
    if (o.wet > 0.3) this.text(d.wet, mx + 2, my - 20, 11, '#7cf');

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

  results(rows: RaceRow[], t: number) {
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
    if (Math.floor(t * 2) % 2 === 0) this.text(T().again, W / 2, this.h - 40, 12, '#fff', 'center');
  }

  loading(msg: string) {
    this.clear();
    this.ctx.fillStyle = '#000';
    this.ctx.fillRect(0, 0, this.w, this.h);
    this.yuLogo(this.w / 2, this.h / 2 - 110, 0.8);
    this.text(msg, this.w / 2, this.h / 2 + 10, 12, '#9cf', 'center');
  }
}
