import { T, onLang } from './i18n';

// Car-radio widget: a small head-unit button in the top-left corner that opens
// a station list. Naxi streams are plain HTTPS Shoutcast streams, so a hidden
// <audio> element plays them directly (no iframe needed).

export interface Station {
  name: string;
  url: string;
  page: string;
}

export const STATIONS: Station[] = [
  { name: 'NAXI EX-YU', url: 'https://naxidigital-exyu128ssl.streaming.rs:8242/;stream.nsv', page: 'https://www.naxi.rs/exyu' },
  { name: 'NAXI EX-YU ROCK', url: 'https://naxidigital-exyurock128ssl.streaming.rs:8402/;stream.nsv', page: 'https://www.naxi.rs/exyurock' },
  { name: 'NAXI ROCK', url: 'https://naxidigital-rock128ssl.streaming.rs:8182/;stream.nsv', page: 'https://www.naxi.rs/rock' },
  { name: 'NAXI 90E', url: 'https://naxidigital-90s128ssl.streaming.rs:8282/;stream.nsv', page: 'https://www.naxi.rs/90e' },
  { name: 'NAXI 80E', url: 'https://naxidigital-80s128ssl.streaming.rs:8042/;stream.nsv', page: 'https://www.naxi.rs/80e' },
  { name: 'NAXI 70E', url: 'https://naxidigital-70s128ssl.streaming.rs:8382/;stream.nsv', page: 'https://www.naxi.rs/70e' },
];

/** Station that starts on the first click / key press. */
export const DEFAULT_STATION = 1;

const CSS = `
#radio { position: fixed; left: 10px; top: 10px; z-index: 20; font: bold 12px "Courier New", monospace; color: #ffd23a; user-select: none; }
#radio button { font: inherit; cursor: pointer; }
#radio .head { width: 46px; height: 34px; padding: 0; border: 2px solid #0a0a0a; background: #1c1c22; box-shadow: inset 0 0 0 2px #3a3a46, 2px 2px 0 #000; image-rendering: pixelated; display: grid; place-items: center; }
#radio .head:hover { background: #2a2a34; }
#radio .head.on { box-shadow: inset 0 0 0 2px #ffd23a, 2px 2px 0 #000; }
#radio .panel { display: none; margin-top: 6px; width: 220px; background: rgba(8,14,30,0.88); border-top: 1px solid #78aaff; border-bottom: 1px solid #78aaff; padding: 6px; }
#radio.open .panel { display: block; }
#radio .name { position: absolute; left: 0; top: 40px; max-width: 88px; font-size: 9px; letter-spacing: 0; color: #9cff5a; text-shadow: 1px 1px 0 #000, 0 0 2px #6f6;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; pointer-events: none; }
#radio .name.off { color: #8a94a8; text-shadow: 1px 1px 0 #000; }
#radio.open .name { display: none; }
#radio .lcd { background: #1b2a10; color: #9cff5a; padding: 4px 6px; margin-bottom: 6px; height: 14px; overflow: hidden; white-space: nowrap; letter-spacing: 1px; text-shadow: 0 0 2px #6f6; }
#radio .st { display: block; width: 100%; text-align: left; background: none; color: #cfe0ff; border: 0; padding: 4px 6px; }
#radio .st:hover, #radio .st.sel { background: rgba(255,210,58,0.2); color: #ffd23a; }
#radio .row { display: flex; gap: 6px; align-items: center; margin-top: 6px; }
#radio .pp { width: 34px; height: 24px; background: #ffd23a; color: #111; border: 0; box-shadow: 2px 2px 0 #000; }
#radio input[type=range] { flex: 1; accent-color: #ffd23a; }
#radio-toast { position: fixed; left: 50%; top: 10px; transform: translateX(-50%) skewX(-12deg); z-index: 21; pointer-events: none;
  font: bold 18px "Courier New", monospace; color: #9cff5a; background: rgba(10,20,6,0.85); border-top: 2px solid #ffd23a; border-bottom: 2px solid #ffd23a;
  padding: 6px 18px; letter-spacing: 2px; text-shadow: 0 0 3px #6f6, 2px 2px 0 #000; opacity: 0; transition: opacity 0.25s; white-space: nowrap; }
#radio-toast.show { opacity: 1; }
`;

// 16x12 pixel-art car stereo icon, drawn with rects so it stays crisp.
const ICON = `<svg width="32" height="24" viewBox="0 0 16 12" shape-rendering="crispEdges">
<rect x="0" y="1" width="16" height="10" fill="#0d0d10"/>
<rect x="1" y="2" width="14" height="8" fill="#2c2c36"/>
<rect x="2" y="3" width="7" height="3" fill="#1b2a10"/>
<rect x="3" y="4" width="1" height="1" fill="#9cff5a"/><rect x="5" y="4" width="1" height="1" fill="#9cff5a"/><rect x="7" y="4" width="1" height="1" fill="#9cff5a"/>
<rect x="11" y="3" width="3" height="3" fill="#555"/><rect x="12" y="4" width="1" height="1" fill="#ffd23a"/>
<rect x="2" y="7" width="2" height="2" fill="#777"/><rect x="5" y="7" width="2" height="2" fill="#777"/><rect x="8" y="7" width="2" height="2" fill="#777"/>
<rect x="11" y="7" width="3" height="2" fill="#b31b1b"/>
</svg>`;

export class Radio {
  private audio = new window.Audio();
  private root: HTMLDivElement;
  private lcd: HTMLDivElement;
  private pp: HTMLButtonElement;
  private head: HTMLButtonElement;
  private stButtons: HTMLButtonElement[] = [];
  private current = DEFAULT_STATION;
  playing = false;
  private userTouched = false;
  private toastEl!: HTMLDivElement;
  private nameEl!: HTMLDivElement;
  private toastTimer = 0;
  private padPrev = false;
  private volEl!: HTMLInputElement;

  constructor() {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    this.audio.preload = 'none';
    this.audio.volume = Number(localStorage.getItem('yudrive.music') ?? 0.8);

    this.root = document.createElement('div');
    this.root.id = 'radio';
    this.head = document.createElement('button');
    this.head.className = 'head';
    this.head.title = 'Radio (M = play/pause)';
    this.head.innerHTML = ICON;
    this.head.addEventListener('click', (e) => {
      e.stopPropagation();
      this.root.classList.toggle('open');
      this.head.blur();
    });
    const panel = document.createElement('div');
    panel.className = 'panel';
    this.lcd = document.createElement('div');
    this.lcd.className = 'lcd';
    panel.appendChild(this.lcd);
    STATIONS.forEach((s, i) => {
      const b = document.createElement('button');
      b.className = 'st';
      b.textContent = `${i + 1}. ${s.name}`;
      b.addEventListener('click', (e) => { e.stopPropagation(); this.tune(i, true); b.blur(); });
      panel.appendChild(b);
      this.stButtons.push(b);
    });
    const row = document.createElement('div');
    row.className = 'row';
    this.pp = document.createElement('button');
    this.pp.className = 'pp';
    this.pp.addEventListener('click', (e) => { e.stopPropagation(); this.toggle(); this.pp.blur(); });
    const vol = document.createElement('input');
    vol.type = 'range';
    vol.min = '0';
    vol.max = '1';
    vol.step = '0.05';
    vol.value = String(this.audio.volume);
    vol.addEventListener('input', () => this.setVolume(Number(vol.value)));
    this.volEl = vol;
    vol.addEventListener('keydown', (e) => e.preventDefault());
    row.append(this.pp, vol);
    panel.appendChild(row);
    // station name under the button while the panel is closed
    this.nameEl = document.createElement('div');
    this.nameEl.className = 'name';
    this.root.append(this.head, this.nameEl, panel);
    document.body.appendChild(this.root);

    this.toastEl = document.createElement('div');
    this.toastEl.id = 'radio-toast';
    document.body.appendChild(this.toastEl);
    this.audio.addEventListener('playing', () => { this.render(T().live); this.toast(); });
    this.audio.addEventListener('waiting', () => this.render(T().tuning));
    this.audio.addEventListener('error', () => { if (this.playing) { this.playing = false; this.render(T().noSignal); } });
    window.addEventListener('keydown', (e) => {
      if (document.activeElement?.tagName === 'INPUT') return;
      if (e.key === 'm' || e.key === 'M') { this.userTouched = true; this.toggle(); }
      if ((e.key === 'n' || e.key === 'N') && !e.repeat) { this.userTouched = true; this.step(e.shiftKey ? -1 : 1); }
    });
    this.render();
    onLang(() => this.render());

    // Browsers only allow audio after a user gesture: start Ex-YU Rock on the
    // very first click / key press anywhere (menus included), unless the
    // player has already used the radio themselves.
    const kick = () => {
      window.removeEventListener('pointerdown', kick, true);
      window.removeEventListener('keydown', kick, true);
      setTimeout(() => { if (!this.userTouched && !this.playing) this.play(); }, 0);
    };
    window.addEventListener('pointerdown', kick, true);
    window.addEventListener('keydown', kick, true);
    // Try right away too (works in autopilot / when the browser already allows
    // autoplay for this site); if blocked, the first input above starts it.
    this.play();
    this.root.addEventListener('pointerdown', () => (this.userTouched = true));
  }

  get volume() {
    return this.audio.volume;
  }

  /** Music volume 0..1 (also driven from the pause menu), remembered. */
  setVolume(v: number) {
    this.audio.volume = Math.max(0, Math.min(1, v));
    if (this.volEl) this.volEl.value = String(this.audio.volume);
    try { localStorage.setItem('yudrive.music', String(this.audio.volume)); } catch { /* private mode */ }
  }

  /** Next / previous station (N, Shift+N, gamepad LB). */
  step(dir: number) {
    this.tune((this.current + dir + STATIONS.length) % STATIONS.length, true);
  }

  /** Big station name across the screen for a few seconds. */
  toast(text?: string) {
    this.toastEl.textContent = `\u266A ${text ?? STATIONS[this.current].name}`;
    this.toastEl.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('show'), 2800);
  }

  /** Gamepad LB = next station. Called every frame. */
  pollPad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let lb = false;
    for (const p of pads) if (p && p.connected && p.buttons[4]?.pressed) lb = true;
    if (lb && !this.padPrev) { this.userTouched = true; this.step(1); }
    this.padPrev = lb;
  }

  tune(i: number, play: boolean) {
    this.current = i;
    if (play) this.play();
    else this.render();
  }

  play() {
    // re-set src each time so we join the live stream instead of a stale buffer
    this.audio.src = STATIONS[this.current].url;
    this.playing = true;
    this.render(T().tuning);
    this.toast();
    this.audio.play().catch((err: DOMException) => {
      this.playing = false;
      this.render(err?.name === 'NotAllowedError' ? T().pressKey : T().noSignal);
    });
  }

  pause() {
    this.audio.pause();
    this.audio.removeAttribute('src');
    this.audio.load();
    this.playing = false;
    this.render();
  }

  toggle() {
    if (this.playing) this.pause();
    else this.play();
  }

  private render(status?: string) {
    const s = STATIONS[this.current];
    this.lcd.textContent = `${s.name} ${status ?? (this.playing ? T().live : T().radioOff)}`;
    this.nameEl.textContent = `\u266A ${s.name.replace(/^NAXI /, "")}`;
    this.nameEl.classList.toggle('off', !this.playing);
    this.pp.textContent = this.playing ? '❚❚' : '▶';
    this.head.classList.toggle('on', this.playing);
    this.stButtons.forEach((b, i) => b.classList.toggle('sel', i === this.current));
  }
}
