/** Sunet sintetizat: efecte și o coloană sonoră synth întunecată, totul generat din cod. */

type SfxName =
  | 'pulse' | 'rail' | 'zap' | 'cryo' | 'mortar' | 'missile' | 'explode' | 'bigexplode'
  | 'build' | 'upgrade' | 'sell' | 'kill' | 'leak' | 'wave' | 'boss' | 'error' | 'click'
  | 'orbital' | 'emp' | 'win' | 'lose' | 'shield' | 'bonus';

const MIN_GAP: Partial<Record<SfxName, number>> = {
  pulse: 0.05, zap: 0.06, cryo: 0.35, kill: 0.04, explode: 0.06, missile: 0.08, rail: 0.05, shield: 0.1, mortar: 0.08,
};

const note = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

export class Sound {
  ctx: AudioContext | null = null;
  master!: GainNode;
  sfxBus!: GainNode;
  musicBus!: GainNode;
  noise!: AudioBuffer;
  sfxOn = true;
  musicOn = true;
  intensity = 0;
  private last = new Map<string, number>();
  private step = 0;
  private nextTime = 0;

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.8;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 6;
    this.master.connect(comp).connect(ctx.destination);
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = this.sfxOn ? 0.55 : 0;
    this.sfxBus.connect(this.master);
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.musicOn ? 0.32 : 0;
    this.musicBus.connect(this.master);
    const len = ctx.sampleRate * 1.5;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.nextTime = ctx.currentTime + 0.1;
    window.setInterval(() => this.schedule(), 25);
  }

  setSfx(on: boolean) {
    this.sfxOn = on;
    if (this.ctx) this.sfxBus.gain.setTargetAtTime(on ? 0.55 : 0, this.ctx.currentTime, 0.05);
  }

  setMusic(on: boolean) {
    this.musicOn = on;
    if (this.ctx) this.musicBus.gain.setTargetAtTime(on ? 0.32 : 0, this.ctx.currentTime, 0.2);
  }

  /* ---------- blocuri de construcție ---------- */

  private osc(type: OscillatorType, f0: number, f1: number, t: number, dur: number, vol: number, bus: AudioNode, attack = 0.005) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + dur + 0.05);
    return o;
  }

  private noiseHit(t: number, dur: number, vol: number, type: BiquadFilterType, f0: number, f1: number, bus: AudioNode, q = 1) {
    const ctx = this.ctx!;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(bus);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.05);
  }

  play(name: SfxName) {
    const ctx = this.ctx;
    if (!ctx || !this.sfxOn) return;
    const now = ctx.currentTime;
    const gap = MIN_GAP[name] ?? 0.02;
    if (now - (this.last.get(name) ?? -1) < gap) return;
    this.last.set(name, now);
    const b = this.sfxBus;
    const t = now + 0.005;
    const rnd = 1 + (Math.random() - 0.5) * 0.1;
    switch (name) {
      case 'pulse':
        this.osc('square', 1400 * rnd, 500, t, 0.06, 0.05, b);
        break;
      case 'rail':
        this.osc('sawtooth', 2400, 60, t, 0.4, 0.12, b);
        this.noiseHit(t, 0.25, 0.25, 'highpass', 4000, 800, b);
        this.osc('sine', 90, 40, t, 0.3, 0.3, b);
        break;
      case 'zap': {
        const o = this.osc('sawtooth', 180, 90, t, 0.16, 0.08, b);
        for (let i = 0; i < 6; i++) o.frequency.setValueAtTime(80 + Math.random() * 400, t + i * 0.025);
        this.noiseHit(t, 0.14, 0.18, 'bandpass', 3000, 1500, b, 2);
        break;
      }
      case 'cryo':
        this.noiseHit(t, 0.35, 0.06, 'highpass', 6000, 3000, b);
        break;
      case 'mortar':
        this.osc('sine', 150, 45, t, 0.25, 0.35, b);
        this.noiseHit(t, 0.12, 0.12, 'lowpass', 1200, 200, b);
        break;
      case 'missile':
        this.noiseHit(t, 0.3, 0.12, 'bandpass', 800, 3000, b, 3);
        break;
      case 'explode':
        this.noiseHit(t, 0.45, 0.35, 'lowpass', 1400, 80, b);
        this.osc('sine', 80, 30, t, 0.35, 0.3, b);
        break;
      case 'bigexplode':
        this.noiseHit(t, 1.4, 0.6, 'lowpass', 2000, 40, b);
        this.osc('sine', 60, 20, t, 1.2, 0.6, b);
        break;
      case 'build':
        this.osc('square', note(72), note(72), t, 0.08, 0.07, b);
        this.osc('square', note(79), note(79), t + 0.07, 0.12, 0.07, b);
        this.noiseHit(t, 0.1, 0.1, 'highpass', 3000, 2000, b);
        break;
      case 'upgrade':
        [72, 76, 79, 84].forEach((n, i) => this.osc('square', note(n), note(n), t + i * 0.06, 0.1, 0.06, b));
        break;
      case 'sell':
        [79, 72, 67].forEach((n, i) => this.osc('triangle', note(n), note(n), t + i * 0.06, 0.1, 0.1, b));
        break;
      case 'kill':
        this.osc('triangle', 900 * rnd, 200, t, 0.08, 0.06, b);
        break;
      case 'shield':
        this.osc('sine', 1800, 300, t, 0.2, 0.1, b);
        break;
      case 'leak':
        this.osc('sawtooth', 110, 70, t, 0.5, 0.25, b, 0.01);
        this.osc('square', 220, 140, t, 0.4, 0.08, b);
        break;
      case 'wave':
        this.osc('sawtooth', 220, 440, t, 0.6, 0.12, b, 0.2);
        this.osc('sawtooth', 223, 445, t, 0.6, 0.12, b, 0.2);
        this.osc('sawtooth', 220, 440, t + 0.7, 0.6, 0.12, b, 0.2);
        break;
      case 'boss':
        [41, 41.2, 53].forEach((n) => this.osc('sawtooth', note(n), note(n - 1), t, 2.2, 0.18, b, 0.3));
        this.noiseHit(t, 2, 0.15, 'lowpass', 300, 60, b);
        break;
      case 'error':
        this.osc('square', 140, 110, t, 0.15, 0.08, b);
        break;
      case 'click':
        this.osc('square', 1800, 1800, t, 0.025, 0.03, b);
        break;
      case 'bonus':
        [84, 88, 91].forEach((n, i) => this.osc('triangle', note(n), note(n), t + i * 0.05, 0.12, 0.06, b));
        break;
      case 'orbital':
        this.osc('sine', 200, 2000, t, 0.35, 0.15, b, 0.3);
        this.noiseHit(t + 0.3, 1.5, 0.7, 'lowpass', 3000, 50, b);
        this.osc('sine', 70, 20, t + 0.3, 1.2, 0.6, b);
        break;
      case 'emp':
        this.osc('sine', 1600, 40, t, 0.9, 0.3, b);
        this.noiseHit(t, 0.8, 0.3, 'bandpass', 4000, 200, b, 1.5);
        break;
      case 'win':
        [69, 72, 76, 81, 84].forEach((n, i) => this.osc('triangle', note(n), note(n), t + i * 0.14, 0.5, 0.12, b));
        break;
      case 'lose':
        [57, 56, 55, 52].forEach((n, i) => this.osc('sawtooth', note(n), note(n - 0.5), t + i * 0.3, 0.6, 0.1, b));
        break;
    }
  }

  /* ---------- muzica ---------- */

  private schedule() {
    const ctx = this.ctx;
    if (!ctx) return;
    const spb = 60 / 96 / 4; // șaisprezecimi la 96 BPM
    while (this.nextTime < ctx.currentTime + 0.12) {
      this.playStep(this.step, this.nextTime, spb);
      this.nextTime += spb;
      this.step = (this.step + 1) % 128;
    }
  }

  private playStep(s: number, t: number, spb: number) {
    if (!this.musicOn) return;
    const b = this.musicBus;
    const bar = Math.floor(s / 16) % 8;
    const i = s % 16;
    const prog = [45, 45, 41, 43, 45, 45, 48, 40]; // La minor întunecat
    const root = prog[bar];
    const inten = this.intensity;
    // bas pulsatoriu
    if (i % 2 === 0) {
      const n = i % 8 === 6 ? root + 12 : root;
      this.synthBass(note(n - 12), t, spb * 1.8, 0.16 + inten * 0.05);
    }
    // pad la început de măsură
    if (i === 0) {
      for (const iv of [0, 3, 7, 10]) this.pad(note(root + iv + 12), t, spb * 16, 0.025);
    }
    // tobe
    if (inten > 0.3) {
      if (i % 4 === 0) {
        this.osc('sine', 120, 40, t, 0.18, 0.5, b);
      }
      if (i === 4 || i === 12) this.noiseHit(t, 0.15, 0.18, 'bandpass', 1800, 900, b, 0.8);
    }
    if (i % 2 === 1) this.noiseHit(t, 0.04, 0.05 + inten * 0.03, 'highpass', 8000, 6000, b);
    // arpegiu în timpul valurilor
    if (inten > 0.6) {
      const arp = [0, 7, 12, 15, 12, 7, 3, 7];
      const n = root + 24 + arp[i % 8];
      this.osc('square', note(n), note(n), t, spb * 0.9, 0.022, b);
    }
    if (inten > 0.95 && i % 4 === 2) {
      this.osc('sawtooth', note(root + 36), note(root + 36), t, spb * 2, 0.015, b);
    }
  }

  private synthBass(f: number, t: number, dur: number, vol: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = f;
    const flt = ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.Q.value = 8;
    flt.frequency.setValueAtTime(900 + this.intensity * 600, t);
    flt.frequency.exponentialRampToValueAtTime(120, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(flt).connect(g).connect(this.musicBus);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private pad(f: number, t: number, dur: number, vol: number) {
    const ctx = this.ctx!;
    for (const det of [-6, 6]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.detune.value = det;
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.value = 700;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + dur * 0.3);
      g.gain.linearRampToValueAtTime(0.0001, t + dur);
      o.connect(flt).connect(g).connect(this.musicBus);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
  }
}
