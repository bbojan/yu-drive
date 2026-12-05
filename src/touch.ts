import type { MenuAction } from './input';

// Phone / tablet controls. Race: floating analogue stick on the left half
// (steering), a second one on the right half (push up = gas, pull down =
// brake), plus TURBO / HANDBRAKE / CAMERA / PAUSE buttons. Menus are tapped
// directly (see Hud hit regions), so they need no on-screen buttons.

const CSS = `
#touch { position: fixed; inset: 0; z-index: 15; pointer-events: none; display: none; touch-action: none; user-select: none; -webkit-user-select: none; }
#touch.on { display: block; }
#touch .zone { position: absolute; bottom: 0; height: 58%; pointer-events: auto; touch-action: none; }
#touch .zone.l { left: 0; width: 45%; }
#touch .zone.r { right: 0; width: 45%; }
#touch .base { position: absolute; bottom: 28px; width: 150px; height: 150px; border-radius: 50%;
  border: 3px solid rgba(255,210,58,0.55); background: rgba(8,14,30,0.4); box-shadow: 0 0 0 2px rgba(0,0,0,0.35); pointer-events: none; }
#touch .base.l { left: 28px; } #touch .base.r { right: 28px; }
#touch .base.held { border-color: rgba(255,210,58,0.95); }
#touch .track { position: absolute; left: 50%; top: 50%; background: rgba(255,255,255,0.12); border-radius: 6px; }
#touch .track.l { width: 120px; height: 12px; margin: -6px 0 0 -60px; }
#touch .track.r { width: 12px; height: 120px; margin: -60px 0 0 -6px; }
#touch .lbl { position: absolute; text-align: center; font: bold 11px "Courier New", monospace; color: rgba(207,224,255,0.75); }
#touch .knob { position: absolute; left: 50%; top: 50%; width: 52px; height: 52px; margin: -26px 0 0 -26px; border-radius: 50%;
  background: rgba(255,210,58,0.75); box-shadow: 0 0 0 3px rgba(0,0,0,0.4); }
#touch .btn { position: absolute; pointer-events: auto; touch-action: none; width: 62px; height: 62px; border-radius: 50%;
  border: 2px solid #0a0a0a; background: rgba(28,28,34,0.7); color: #ffd23a; font: bold 12px "Courier New", monospace;
  display: grid; place-items: center; box-shadow: inset 0 0 0 2px rgba(255,210,58,0.6); }
#touch .btn.down { background: rgba(255,210,58,0.85); color: #111; }
/* buttons never overlap the sticks or the HUD (tacho, turbo, lap panel) */
#touch .b-cam, #touch .b-pause { width: 44px; height: 44px; top: 90px; }
#touch .b-pause { right: 16px; } #touch .b-cam { right: 68px; }
#touch .b-turbo { right: 190px; bottom: 112px; }
#touch .b-hb { right: 190px; bottom: 36px; }
@media (orientation: portrait) {
  #touch .b-turbo { right: 72px; bottom: 196px; }
  #touch .b-hb { right: 72px; bottom: 270px; }
}
#touch .race { display: none; }
#touch.race .race { display: block; }
`;

interface Stick { id: number; ox: number; oy: number; x: number; y: number; base: HTMLDivElement; knob: HTMLDivElement }

export class TouchControls {
  enabled: boolean;
  steer = 0;
  throttle = 0;
  brake = 0;
  handbrake = false;
  turbo = false;
  /** Screen points (css px) that belong to a HUD button rather than a stick. */
  skipAt: ((x: number, y: number) => boolean) | null = null;
  private root: HTMLDivElement;
  private sticks: Record<'l' | 'r', Stick | null> = { l: null, r: null };
  private push: (a: MenuAction) => void;
  private mode: 'race' | 'menu' | 'none' = 'none';

  constructor(push: (a: MenuAction) => void) {
    this.push = push;
    // phones / tablets only: the PRIMARY pointer is a finger. Touch-screen
    // laptops and desktops have a mouse/trackpad as primary and keep the keyboard UI.
    const q = new URLSearchParams(location.search);
    this.enabled = q.has('touch') || (!q.has('notouch') && matchMedia('(pointer: coarse)').matches && !matchMedia('(hover: hover)').matches);
    const st = document.createElement('style');
    st.textContent = CSS;
    document.head.appendChild(st);
    this.root = document.createElement('div');
    this.root.id = 'touch';
    document.body.appendChild(this.root);
    if (!this.enabled) return;
    this.root.classList.add('on');

    const race = document.createElement('div');
    race.className = 'race';
    for (const side of ['l', 'r'] as const) race.appendChild(this.makeZone(side));
    const btn = (label: string, css: string, down: () => void, up?: () => void) => {
      const b = document.createElement('div');
      b.className = `btn b-${label === 'II' ? 'pause' : label.toLowerCase()}`;
      b.textContent = label;
      b.style.cssText = css;
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); b.classList.add('down'); try { b.setPointerCapture(e.pointerId); } catch { /* synthetic */ } down(); });
      const rel = () => { b.classList.remove('down'); up?.(); };
      b.addEventListener('pointerup', rel);
      b.addEventListener('pointercancel', rel);
      return b;
    };
    race.append(
      btn('TURBO', '', () => (this.turbo = true), () => (this.turbo = false)),
      btn('HB', '', () => (this.handbrake = true), () => (this.handbrake = false)),
      btn('CAM', '', () => this.push('camera')),
      btn('II', '', () => this.push('pause')),
    );
    this.root.append(race);
    document.addEventListener('gesturestart', (e) => e.preventDefault());
  }

  private makeZone(side: 'l' | 'r') {
    const z = document.createElement('div');
    z.className = `zone ${side}`;
    // fixed circular stick; the whole half of the screen grabs it
    const base = document.createElement('div');
    base.className = `base ${side}`;
    const track = document.createElement('div');
    track.className = `track ${side}`;
    const knob = document.createElement('div');
    knob.className = 'knob';
    const label = (t: string, css: string) => {
      const d = document.createElement('div');
      d.className = 'lbl';
      d.textContent = t;
      d.style.cssText = css;
      base.appendChild(d);
    };
    if (side === 'l') { label('◀', 'left: 8px; top: 50%; margin-top: -9px;'); label('▶', 'right: 8px; top: 50%; margin-top: -9px;'); }
    else { label('GAS', 'top: 6px; left: 0; right: 0;'); label('BRAKE', 'bottom: 6px; left: 0; right: 0;'); }
    base.append(track, knob);
    z.append(base);
    const R = 56;
    const centre = () => {
      const r = base.getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2];
    };
    const move = (s: Stick, cx: number, cy: number) => {
      let dx = cx - s.ox, dy = cy - s.oy;
      if (side === 'l') dy = 0; else dx = 0; // steering is horizontal, pedals vertical
      dx = Math.max(-R, Math.min(R, dx));
      dy = Math.max(-R, Math.min(R, dy));
      s.x = dx / R;
      s.y = dy / R;
      s.knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.apply(side);
    };
    z.addEventListener('pointerdown', (e) => {
      if (this.sticks[side]) return;
      if (this.skipAt?.(e.clientX, e.clientY)) return; // a HUD button (TURBO label), not the stick
      e.preventDefault();
      try { z.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
      const [ox, oy] = centre();
      const s: Stick = { id: e.pointerId, ox, oy, x: 0, y: 0, base, knob };
      this.sticks[side] = s;
      base.classList.add('held');
      move(s, e.clientX, e.clientY);
    });
    z.addEventListener('pointermove', (e) => {
      const s = this.sticks[side];
      if (s && s.id === e.pointerId) move(s, e.clientX, e.clientY);
    });
    const end = (e: PointerEvent) => {
      const s = this.sticks[side];
      if (!s || s.id !== e.pointerId) return;
      s.knob.style.transform = '';
      base.classList.remove('held');
      this.sticks[side] = null;
      this.apply(side);
    };
    z.addEventListener('pointerup', end);
    z.addEventListener('pointercancel', end);
    return z;
  }

  private apply(side: 'l' | 'r') {
    const s = this.sticks[side];
    const dead = (v: number) => (Math.abs(v) < 0.1 ? 0 : (Math.sign(v) * (Math.abs(v) - 0.1)) / 0.9);
    if (side === 'l') this.steer = s ? dead(s.x) : 0;
    else {
      const y = s ? dead(s.y) : 0;
      this.throttle = Math.max(0, -y);
      this.brake = Math.max(0, y);
    }
  }

  get active() {
    return this.enabled && this.mode === 'race';
  }

  setMode(m: 'race' | 'menu' | 'none') {
    if (!this.enabled || m === this.mode) return;
    this.mode = m;
    this.root.classList.toggle('race', m === 'race');
    this.root.classList.toggle('menu', m === 'menu');
    if (m !== 'race') { this.steer = this.throttle = this.brake = 0; this.turbo = this.handbrake = false; }
  }
}
