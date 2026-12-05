import type { MenuAction } from './input';

// Phone / tablet controls. Race: floating analogue stick on the left half
// (steering), a second one on the right half (push up = gas, pull down =
// brake), plus TURBO / HANDBRAKE / CAMERA / PAUSE buttons. Menus: a d-pad
// with OK and BACK.

const CSS = `
#touch { position: fixed; inset: 0; z-index: 15; pointer-events: none; display: none; touch-action: none; user-select: none; -webkit-user-select: none; }
#touch.on { display: block; }
#touch .zone { position: absolute; bottom: 0; height: 62%; pointer-events: auto; touch-action: none; }
#touch .zone.l { left: 0; width: 45%; }
#touch .zone.r { right: 0; width: 45%; }
#touch .base { position: absolute; width: 120px; height: 120px; margin: -60px 0 0 -60px; border-radius: 50%;
  border: 3px solid rgba(255,210,58,0.55); background: rgba(8,14,30,0.35); display: none; }
#touch .knob { position: absolute; left: 50%; top: 50%; width: 52px; height: 52px; margin: -26px 0 0 -26px; border-radius: 50%;
  background: rgba(255,210,58,0.75); box-shadow: 0 0 0 3px rgba(0,0,0,0.4); }
#touch .hint { position: absolute; bottom: 18px; font: bold 12px "Courier New", monospace; color: rgba(207,224,255,0.6); pointer-events: none; }
#touch .btn { position: absolute; pointer-events: auto; touch-action: none; width: 62px; height: 62px; border-radius: 50%;
  border: 2px solid #0a0a0a; background: rgba(28,28,34,0.7); color: #ffd23a; font: bold 12px "Courier New", monospace;
  display: grid; place-items: center; box-shadow: inset 0 0 0 2px rgba(255,210,58,0.6); }
#touch .btn.down { background: rgba(255,210,58,0.85); color: #111; }
#touch .race, #touch .menu { display: none; }
#touch.race .race, #touch.menu .menu { display: block; }
`;

interface Stick { id: number; ox: number; oy: number; x: number; y: number; base: HTMLDivElement; knob: HTMLDivElement }

export class TouchControls {
  enabled: boolean;
  steer = 0;
  throttle = 0;
  brake = 0;
  handbrake = false;
  turbo = false;
  private root: HTMLDivElement;
  private sticks: Record<'l' | 'r', Stick | null> = { l: null, r: null };
  private push: (a: MenuAction) => void;
  private mode: 'race' | 'menu' | 'none' = 'none';

  constructor(push: (a: MenuAction) => void) {
    this.push = push;
    this.enabled = new URLSearchParams(location.search).has('touch') || matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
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
      b.className = 'btn';
      b.textContent = label;
      b.style.cssText = css;
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); b.classList.add('down'); try { b.setPointerCapture(e.pointerId); } catch { /* synthetic */ } down(); });
      const rel = () => { b.classList.remove('down'); up?.(); };
      b.addEventListener('pointerup', rel);
      b.addEventListener('pointercancel', rel);
      return b;
    };
    race.append(
      btn('TURBO', 'right: 18px; bottom: 64%;', () => (this.turbo = true), () => (this.turbo = false)),
      btn('HB', 'right: 92px; bottom: 64%;', () => (this.handbrake = true), () => (this.handbrake = false)),
      btn('CAM', 'left: calc(50% + 6px); top: 8px; width: 44px; height: 44px;', () => this.push('camera')),
      btn('II', 'left: calc(50% - 50px); top: 8px; width: 44px; height: 44px;', () => this.push('pause')),
    );
    const menu = document.createElement('div');
    menu.className = 'menu';
    const P = 'width: 56px; height: 56px;';
    menu.append(
      btn('▲', `left: 78px; bottom: 140px; ${P}`, () => this.push('up')),
      btn('▼', `left: 78px; bottom: 20px; ${P}`, () => this.push('down')),
      btn('◀', `left: 18px; bottom: 80px; ${P}`, () => this.push('left')),
      btn('▶', `left: 138px; bottom: 80px; ${P}`, () => this.push('right')),
      btn('OK', 'right: 24px; bottom: 90px; width: 72px; height: 72px;', () => this.push('confirm')),
      btn('BACK', 'right: 110px; bottom: 30px;', () => this.push('back')),
      btn('LANG', 'right: 24px; bottom: 190px; width: 56px; height: 56px;', () => this.push('lang')),
    );
    this.root.append(race, menu);
    document.addEventListener('gesturestart', (e) => e.preventDefault());
  }

  private makeZone(side: 'l' | 'r') {
    const z = document.createElement('div');
    z.className = `zone ${side}`;
    const base = document.createElement('div');
    base.className = 'base';
    const knob = document.createElement('div');
    knob.className = 'knob';
    base.appendChild(knob);
    const hint = document.createElement('div');
    hint.className = 'hint';
    hint.textContent = side === 'l' ? '◀ STEER ▶' : '▲ GAS  ▼ BRAKE';
    hint.style.cssText = side === 'l' ? 'left: 20px;' : 'right: 20px;';
    z.append(base, hint);
    const R = 52;
    z.addEventListener('pointerdown', (e) => {
      if (this.sticks[side]) return;
      e.preventDefault();
      try { z.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
      const r = z.getBoundingClientRect();
      const s: Stick = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0, base, knob };
      base.style.left = `${e.clientX - r.left}px`;
      base.style.top = `${e.clientY - r.top}px`;
      base.style.display = 'block';
      this.sticks[side] = s;
      this.apply(side);
    });
    z.addEventListener('pointermove', (e) => {
      const s = this.sticks[side];
      if (!s || s.id !== e.pointerId) return;
      let dx = e.clientX - s.ox, dy = e.clientY - s.oy;
      const l = Math.hypot(dx, dy);
      if (l > R) { dx *= R / l; dy *= R / l; }
      s.x = dx / R;
      s.y = dy / R;
      s.knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.apply(side);
    });
    const end = (e: PointerEvent) => {
      const s = this.sticks[side];
      if (!s || s.id !== e.pointerId) return;
      s.knob.style.transform = '';
      base.style.display = 'none';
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
      // a touch with no drag = gas, so you can simply hold the right thumb down
      this.throttle = s ? (y <= 0 ? Math.max(0.85, -y) : 0) : 0;
      this.brake = s ? Math.max(0, y) : 0;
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
