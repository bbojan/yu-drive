import { clamp } from './util';

/** All sound is synthesised: no assets to load. */
export class Audio {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private eng!: { oscs: OscillatorNode[]; gain: GainNode; filter: BiquadFilterNode };
  private rivals: { osc: OscillatorNode; osc2: OscillatorNode; gain: GainNode; filter: BiquadFilterNode; pan: StereoPannerNode }[] = [];
  private skid!: { gain: GainNode; filter: BiquadFilterNode };
  private gravel!: GainNode;
  private rain!: GainNode;
  private wind!: { gain: GainNode; filter: BiquadFilterNode };
  private noiseBuf!: AudioBuffer;
  muted = false;

  start() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.55 * this.sfx;
    const comp = ctx.createDynamicsCompressor();
    this.master.connect(comp).connect(ctx.destination);

    const len = ctx.sampleRate * 2;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    // player engine: saw + detuned saw + square sub through a soft clipper and lowpass
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 3;
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) {
      const x = (i / 1023) * 2 - 1;
      curve[i] = Math.tanh(x * 2.6);
    }
    shaper.curve = curve;
    const oscs: OscillatorNode[] = [];
    const types: OscillatorType[] = ['sawtooth', 'sawtooth', 'square', 'triangle'];
    const mix = [0.35, 0.25, 0.22, 0.4];
    types.forEach((t, i) => {
      const o = ctx.createOscillator();
      o.type = t;
      const g = ctx.createGain();
      g.gain.value = mix[i];
      o.connect(g).connect(shaper);
      o.start();
      oscs.push(o);
    });
    shaper.connect(filter).connect(gain).connect(this.master);
    this.eng = { oscs, gain, filter };

    for (let i = 0; i < 3; i++) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      const osc2 = ctx.createOscillator();
      osc2.type = 'square';
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 900;
      const g = ctx.createGain();
      g.gain.value = 0;
      const pan = ctx.createStereoPanner();
      const g2 = ctx.createGain();
      g2.gain.value = 0.5;
      osc.connect(f);
      osc2.connect(g2).connect(f);
      f.connect(g).connect(pan).connect(this.master);
      osc.start();
      osc2.start();
      this.rivals.push({ osc, osc2, gain: g, filter: f, pan });
    }

    const noise = (type: BiquadFilterType, freq: number, q: number) => {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = 0;
      src.connect(f).connect(g).connect(this.master);
      src.start(0, Math.random() * 2);
      return { gain: g, filter: f };
    };
    this.skid = noise('bandpass', 1400, 4);
    this.gravel = noise('lowpass', 500, 0.7).gain;
    this.rain = noise('highpass', 2500, 0.5).gain;
    this.wind = noise('lowpass', 400, 0.5);
  }

  /** Sound-effects volume 0..1 (engines, skids, impacts). Below the music by default. */
  sfx = Number(localStorage.getItem('yudrive.sfx') ?? 0.45);

  private applyGain() {
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.55 * this.sfx;
  }

  setMuted(m: boolean) {
    this.muted = m;
    this.applyGain();
  }

  setSfx(v: number) {
    this.sfx = Math.max(0, Math.min(1, v));
    try { localStorage.setItem('yudrive.sfx', String(this.sfx)); } catch { /* private mode */ }
    this.applyGain();
  }

  /** rpm, throttle 0..1, cylinders => firing frequency. */
  engine(rpm: number, throttle: number, cylinders: number, on: boolean) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const fire = (rpm / 60) * (cylinders / 2);
    const base = Math.max(fire, 12);
    const [o1, o2, o3, o4] = this.eng.oscs;
    o1.frequency.setTargetAtTime(base, t, 0.02);
    o2.frequency.setTargetAtTime(base * 1.007, t, 0.02);
    o3.frequency.setTargetAtTime(base * 0.5, t, 0.02);
    o4.frequency.setTargetAtTime(base * 2, t, 0.02);
    this.eng.filter.frequency.setTargetAtTime(300 + throttle * 1400 + rpm * 0.18, t, 0.04);
    this.eng.gain.gain.setTargetAtTime(on ? 0.16 + throttle * 0.16 : 0, t, 0.05);
  }

  rivalEngines(list: { rpm: number; dist: number; pan: number; cyl: number }[]) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.rivals.forEach((r, i) => {
      const e = list[i];
      if (!e) { r.gain.gain.setTargetAtTime(0, t, 0.1); return; }
      const f = (e.rpm / 60) * (e.cyl / 2);
      r.osc.frequency.setTargetAtTime(f, t, 0.05);
      r.osc2.frequency.setTargetAtTime(f * 0.5, t, 0.05);
      r.gain.gain.setTargetAtTime(clamp(0.09 * (1 - e.dist / 45), 0, 0.09), t, 0.1);
      r.pan.pan.setTargetAtTime(clamp(e.pan, -0.9, 0.9), t, 0.1);
    });
  }

  surface(skid: number, gravel: number, speed: number, rain: number, wet: number) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    // on wet tarmac a squeal becomes a hiss
    this.skid.gain.gain.setTargetAtTime(skid * 0.22 * (1 - wet * 0.6), t, 0.05);
    this.skid.filter.frequency.setTargetAtTime(1100 + skid * 600 - wet * 500, t, 0.05);
    this.gravel.gain.setTargetAtTime(gravel * clamp(speed / 20, 0, 1) * 0.35 + wet * clamp(speed / 30, 0, 1) * 0.08, t, 0.05);
    this.rain.gain.setTargetAtTime(rain * 0.12, t, 0.3);
    this.wind.gain.gain.setTargetAtTime(clamp(speed / 50, 0, 1) * 0.12, t, 0.1);
    this.wind.filter.frequency.setTargetAtTime(250 + speed * 12, t, 0.1);
  }

  impact(strength: number) {
    if (!this.ctx || strength < 0.5) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 600 + strength * 80;
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(clamp(strength * 0.06, 0.05, 0.6), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random());
    src.stop(t + 0.4);
    // metallic clank
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = 180 + Math.random() * 120;
    const og = ctx.createGain();
    og.gain.setValueAtTime(clamp(strength * 0.015, 0.01, 0.12), t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    o.connect(og).connect(this.master);
    o.start(t);
    o.stop(t + 0.2);
  }

  beep(high: boolean) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = high ? 1320 : 660;
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(0.12, t);
    g.gain.setValueAtTime(0.12, t + (high ? 0.45 : 0.18));
    g.gain.exponentialRampToValueAtTime(0.001, t + (high ? 0.6 : 0.25));
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.7);
  }

  blip() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = 880;
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.1);
  }

  silenceCars() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.eng.gain.gain.setTargetAtTime(0, t, 0.1);
    this.skid.gain.gain.setTargetAtTime(0, t, 0.1);
    this.gravel.gain.setTargetAtTime(0, t, 0.1);
    this.rivals.forEach((r) => r.gain.gain.setTargetAtTime(0, t, 0.1));
  }
}
