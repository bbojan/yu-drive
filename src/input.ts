import { Controls } from './car/physics';
import { clamp } from './util';
import { TouchControls } from './touch';

export type MenuAction = 'up' | 'down' | 'left' | 'right' | 'confirm' | 'back' | 'pause' | 'camera' | 'reset' | 'lang';

/**
 * Keyboard + Gamepad (standard mapping). Driving controls are analogue on a
 * pad; on the keyboard steering ramps in/out so taps feel like a thumbstick.
 */
export class Input {
  private keys = new Set<string>();
  private pressed: MenuAction[] = [];
  private padPrev: boolean[] = [];
  private kSteer = 0;
  typing = false; // suppress game keys while a text field has focus
  /** Set when Y then U is typed; the game clears it when it starts the effect. */
  tripRequested = false;
  private yAt = 0;
  lastDevice: 'keyboard' | 'gamepad' | 'touch' = 'keyboard';
  touch: TouchControls;

  constructor() {
    this.touch = new TouchControls((a) => { this.pressed.push(a); this.lastDevice = 'touch'; });
    window.addEventListener('keydown', (e) => {
      if (this.typing) {
        if (e.key === 'Enter') this.pressed.push('confirm');
        if (e.key === 'Escape') this.pressed.push('back');
        return;
      }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      this.lastDevice = 'keyboard';
      if (!e.repeat) {
        // easter egg: Y then U (within a second) starts the "trip"
        const lk = e.key.toLowerCase();
        if (lk === 'u' && performance.now() - this.yAt < 1000) this.tripRequested = true;
        this.yAt = lk === 'y' ? performance.now() : 0;
        const map: Record<string, MenuAction> = {
          ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down',
          ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right',
          Enter: 'confirm', Escape: 'pause', Backspace: 'back', p: 'pause', P: 'pause',
          c: 'camera', C: 'camera', r: 'reset', R: 'reset', l: 'lang', L: 'lang',
        };
        const act = map[e.key];
        if (act) this.pressed.push(act);
        if (e.key === 'Escape') this.pressed.push('back');
      }
      this.keys.add(e.key.toLowerCase());
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
  }

  private pad(): Gamepad | null {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) if (p && p.connected) return p;
    return null;
  }

  get hasPad() {
    return !!this.pad();
  }

  /** Call once per frame before reading actions. */
  poll() {
    const p = this.pad();
    if (!p) return;
    const btn = (i: number) => !!p.buttons[i]?.pressed;
    const ax0 = p.axes[0] ?? 0, ax1 = p.axes[1] ?? 0;
    const state = [
      btn(12) || ax1 < -0.6, btn(13) || ax1 > 0.6, btn(14) || ax0 < -0.6, btn(15) || ax0 > 0.6,
      btn(0), btn(1), btn(9), btn(3), btn(8),
    ];
    const acts: MenuAction[] = ['up', 'down', 'left', 'right', 'confirm', 'back', 'pause', 'camera', 'reset'];
    state.forEach((s, i) => {
      if (s && !this.padPrev[i]) {
        this.pressed.push(acts[i]);
        this.lastDevice = 'gamepad';
      }
    });
    this.padPrev = state;
  }

  push(a: MenuAction) {
    this.pressed.push(a);
  }

  consume(): MenuAction[] {
    const out = this.pressed;
    this.pressed = [];
    return out;
  }

  driving(dt: number, speed: number): Controls {
    const k = this.keys;
    const left = k.has('arrowleft') || k.has('a');
    const right = k.has('arrowright') || k.has('d');
    const up = k.has('arrowup') || k.has('w');
    const down = k.has('arrowdown') || k.has('s');
    const target = (right ? 1 : 0) - (left ? 1 : 0);
    // faster ramp when centring / reversing direction, slower at speed
    const rate = (target === 0 || Math.sign(target) !== Math.sign(this.kSteer) ? 7 : 3.2) / (1 + speed / 45);
    this.kSteer += clamp(target - this.kSteer, -rate * dt, rate * dt);
    let steer = this.kSteer;
    let throttle = up ? 1 : 0;
    let brake = down ? 1 : 0;
    let handbrake = k.has(' ');
    let turbo = k.has('shift');

    const p = this.pad();
    if (p) {
      const sx = p.axes[0] ?? 0;
      const dead = 0.12;
      const sAx = Math.abs(sx) < dead ? 0 : (Math.sign(sx) * (Math.abs(sx) - dead)) / (1 - dead);
      const rt = p.buttons[7]?.value ?? 0, lt = p.buttons[6]?.value ?? 0;
      const padUsed = Math.abs(sAx) > 0 || rt > 0.05 || lt > 0.05 || p.buttons[0]?.pressed || p.buttons[2]?.pressed;
      if (padUsed) {
        this.lastDevice = 'gamepad';
        // slight curve for fine control near centre
        steer = Math.sign(sAx) * Math.pow(Math.abs(sAx), 1.4);
        // RT = throttle, LT / X = brake, A / RB = handbrake
        throttle = Math.max(rt, up ? 1 : 0);
        brake = Math.max(lt, p.buttons[2]?.pressed ? 1 : 0, down ? 1 : 0);
        handbrake = handbrake || !!p.buttons[0]?.pressed || !!p.buttons[5]?.pressed;
        turbo = turbo || !!p.buttons[1]?.pressed;
      }
    }
    const t = this.touch;
    if (t.active && (t.steer || t.throttle || t.brake || t.handbrake || t.turbo)) {
      this.lastDevice = 'touch';
      steer = Math.sign(t.steer) * Math.pow(Math.abs(t.steer), 1.3);
      // holding TURBO on touch also floors the gas, so one thumb is enough
      throttle = Math.max(throttle, t.throttle, t.turbo ? 1 : 0);
      brake = Math.max(brake, t.brake);
      handbrake = handbrake || t.handbrake;
      turbo = turbo || t.turbo;
    }
    return { steer: clamp(steer, -1, 1), throttle, brake, handbrake, turbo };
  }

  rumble(strong: number, weak: number, ms: number) {
    const p = this.pad() as (Gamepad & { vibrationActuator?: { playEffect: (t: string, o: object) => void } }) | null;
    try {
      p?.vibrationActuator?.playEffect('dual-rumble', { duration: ms, strongMagnitude: clamp(strong, 0, 1), weakMagnitude: clamp(weak, 0, 1) });
    } catch {
      /* not supported */
    }
  }
}
