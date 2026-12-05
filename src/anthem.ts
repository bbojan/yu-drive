// "Hej, Slaveni", the anthem of Yugoslavia, synthesised with WebAudio (no
// recording to load). The tune is the old public-domain mazurka also sung as
// "Mazurek Dąbrowskiego"; notes follow the vocal score, in F major, 3/4.
// Melody: a brass-like saw/square lead; accompaniment: mazurka oom-pah (bass
// on the first beat, soft chord on the second and third).

/** One bar per line: pitch:beats ('-' is a rest). */
const MELODY = `
A4:.75 Bb4:.25 C5:1 C5:1
C5:.75 C5:.25 D5:.5 C5:.5 Bb4:.5 A4:.5
G4:.75 G4:.25 C5:1.5 Bb4:.5
Bb4:1 A4:2
A4:.75 Bb4:.25 C5:1 C5:1
C5:.75 C5:.25 D5:.5 C5:.5 Bb4:.5 A4:.5
G4:.75 G4:.25 C5:1.5 E4:.5
G4:1 F4:2
G4:1 G4:1.5 Bb4:.5
Bb4:.5 A4:.5 A4:2
Bb4:.75 Bb4:.25 Bb4:1 Bb4:.5 D5:.5
D5:1 C5:2
A4:.5 C5:.5 F5:1.5 E5:.5
E5:.5 D5:.5 C5:2
C5:.5 C5:.5 Bb4:1.5 E4:.5
G4:1 F4:2
A4:.5 C5:.5 F5:1.5 E5:.5
E5:.5 D5:.5 C5:2
C5:.5 C5:.5 Bb4:1.5 E4:.5
G4:1 F4:2`;

/** Harmony per bar: one chord, or one for beat 1 and another for beats 2-3. */
const CHORDS = 'F F C7 F F F C7 F C7 F Bb Bb/F F C C7 C7/F F C C7 C7/F'.split(' ');

const CHORD_NOTES: Record<string, string[]> = {
  F: ['F2', 'A3', 'C4', 'F4'],
  C: ['C3', 'G3', 'C4', 'E4'],
  C7: ['C3', 'G3', 'Bb3', 'E4'],
  Bb: ['Bb2', 'F3', 'Bb3', 'D4'],
};

const BPM = 84;
const SEMI: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

function freq(note: string) {
  const m = /^([A-G])(b|#)?(\d)$/.exec(note);
  if (!m) return 0;
  const midi = 12 * (Number(m[3]) + 1) + SEMI[m[1]] + (m[2] === 'b' ? -1 : m[2] === '#' ? 1 : 0);
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export class Anthem {
  private out: GainNode | null = null;
  private endTimer = 0;
  private onEnd: (() => void) | null = null;
  playing = false;

  /** Play from the start at the given volume (0..1); onEnd runs when it finishes (not on stop()). */
  play(ctx: AudioContext, volume: number, onEnd: () => void) {
    this.stop();
    this.onEnd = onEnd;
    this.playing = true;
    const out = ctx.createGain();
    out.gain.value = 0.9 * volume;
    const comp = ctx.createDynamicsCompressor();
    out.connect(comp).connect(ctx.destination);
    this.out = out;

    const beat = 60 / BPM;
    const t0 = ctx.currentTime + 0.12;
    // slow vibrato shared by the lead voices
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 5.2;
    const lfoAmt = ctx.createGain();
    lfoAmt.gain.value = 9; // cents
    lfo.connect(lfoAmt);
    lfo.start(t0);

    const bars = MELODY.trim().split('\n');
    let t = t0;
    bars.forEach((bar, i) => {
      const barStart = t;
      for (const tok of bar.trim().split(/\s+/)) {
        const [n, b] = tok.split(':');
        const dur = Number(b) * beat;
        if (n !== '-') this.lead(ctx, out, lfoAmt, freq(n), t, dur);
        t += dur;
      }
      this.accomp(ctx, out, CHORDS[i], barStart, beat, i === bars.length - 1);
    });
    // timpani roll into the last chord
    this.timp(ctx, out, freq('F2'), t - 3 * beat, 3 * beat);
    const end = t + 1.4;
    lfo.stop(end);
    this.endTimer = window.setTimeout(() => {
      const cb = this.onEnd;
      this.cleanup();
      cb?.();
    }, (end - ctx.currentTime) * 1000);
  }

  /** Stop at once (fades out quickly); onEnd is not called. */
  stop() {
    if (!this.out) return;
    const ctx = this.out.context;
    const g = this.out.gain;
    g.cancelScheduledValues(ctx.currentTime);
    g.setTargetAtTime(0, ctx.currentTime, 0.05);
    const out = this.out;
    setTimeout(() => out.disconnect(), 400);
    this.cleanup();
  }

  setVolume(v: number) {
    if (this.out) this.out.gain.setTargetAtTime(0.9 * v, this.out.context.currentTime, 0.05);
  }

  private cleanup() {
    clearTimeout(this.endTimer);
    this.out = null;
    this.onEnd = null;
    this.playing = false;
  }

  /** Brass-ish lead: saw + square an octave apart through a lowpass that opens on the attack. */
  private lead(ctx: AudioContext, out: AudioNode, lfo: AudioNode, f: number, t: number, dur: number) {
    const end = t + dur;
    const rel = Math.min(0.08, dur * 0.25);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.22, t + 0.025);
    g.gain.setTargetAtTime(0.16, t + 0.03, 0.15);
    g.gain.setValueAtTime(0.16, end - rel);
    g.gain.linearRampToValueAtTime(0, end);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 2;
    lp.frequency.setValueAtTime(900, t);
    lp.frequency.linearRampToValueAtTime(3200, t + 0.05);
    lp.frequency.setTargetAtTime(1900, t + 0.06, 0.2);
    lp.connect(g).connect(out);
    const parts: [OscillatorType, number, number][] = [['sawtooth', 1, 0.6], ['square', 0.5, 0.3], ['triangle', 2, 0.25]];
    for (const [type, mul, amp] of parts) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f * mul;
      if (dur > 0.5) lfo.connect(o.detune);
      const a = ctx.createGain();
      a.gain.value = amp;
      o.connect(a).connect(lp);
      o.start(t);
      o.stop(end + 0.02);
    }
  }

  /** Mazurka accompaniment: bass on 1, chord on 2 and 3 (the last bar holds one long chord). */
  private accomp(ctx: AudioContext, out: AudioNode, chord: string, t: number, beat: number, last: boolean) {
    const [c1, c2 = c1] = chord.split('/');
    const n1 = CHORD_NOTES[c1], n2 = CHORD_NOTES[c2];
    this.pluck(ctx, out, 'triangle', freq(n1[0]), t, last ? beat * 3.4 : beat * 0.9, 0.42);
    if (last) {
      for (const n of n2.slice(1)) this.pluck(ctx, out, 'square', freq(n), t, beat * 3.4, 0.035);
      return;
    }
    for (let k = 1; k < 3; k++) {
      for (const n of n2.slice(1)) this.pluck(ctx, out, 'square', freq(n), t + k * beat, beat * 0.55, k === 1 ? 0.04 : 0.03);
    }
  }

  private pluck(ctx: AudioContext, out: AudioNode, type: OscillatorType, f: number, t: number, dur: number, amp: number) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = type === 'square' ? 1400 : 900;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(amp, t + 0.012);
    g.gain.setTargetAtTime(amp * 0.5, t + 0.02, dur * 0.4);
    g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(lp).connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  /** Soft timpani roll: low sine hits getting louder. */
  private timp(ctx: AudioContext, out: AudioNode, f: number, t: number, dur: number) {
    const hits = Math.round(dur / 0.09);
    for (let i = 0; i < hits; i++) {
      const tt = t + i * 0.09;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(f * 1.15, tt);
      o.frequency.exponentialRampToValueAtTime(f, tt + 0.06);
      const g = ctx.createGain();
      const amp = 0.05 + 0.2 * (i / hits);
      g.gain.setValueAtTime(amp, tt);
      g.gain.exponentialRampToValueAtTime(0.001, tt + 0.25);
      o.connect(g).connect(out);
      o.start(tt);
      o.stop(tt + 0.3);
    }
  }
}
