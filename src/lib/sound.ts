// Sound effects, synthesised with the Web Audio API (no files, no music).
// Every sound is short; nothing loops except the oven's quiet crackle while it is on.

export type Sfx =
  | 'plop' | 'whoosh' | 'ding' | 'bell' | 'chaching' | 'cheer' | 'aww' | 'sizzle' | 'timer' | 'alarm' | 'slice' | 'chop'
  | 'fanfare' | 'levelup' | 'pop' | 'tap' | 'horn' | 'bump' | 'start' | 'arrive' | 'shutter' | 'pour' | 'join' | 'jingle' | 'siren';

type Ctor = typeof AudioContext;

export class SoundBoard {
  private ac?: AudioContext;
  private noiseBuf?: AudioBuffer;

  private ctx(): AudioContext | null {
    try {
      const C: Ctor | undefined = window.AudioContext || (window as unknown as { webkitAudioContext?: Ctor }).webkitAudioContext;
      if (!C) return null;
      if (!this.ac) this.ac = new C();
      if (this.ac.state === 'suspended') this.ac.resume().catch(() => {});
      return this.ac;
    } catch {
      return null;
    }
  }

  private tone(ac: AudioContext, type: OscillatorType, f0: number, f1: number, dur: number, vol: number, at = 0) {
    const t = ac.currentTime + at;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.02, dur / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(ac.destination);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  private noise(ac: AudioContext, dur: number, vol: number, at = 0, filter: { type: BiquadFilterType; f0: number; f1?: number } = { type: 'bandpass', f0: 1200 }) {
    if (!this.noiseBuf) {
      const b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = b;
    }
    const t = ac.currentTime + at;
    const src = ac.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ac.createBiquadFilter();
    f.type = filter.type;
    f.frequency.setValueAtTime(filter.f0, t);
    if (filter.f1) f.frequency.exponentialRampToValueAtTime(filter.f1, t + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(ac.destination);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  play(name: Sfx) {
    const ac = this.ctx();
    if (!ac) return;
    try {
      switch (name) {
        case 'plop': this.tone(ac, 'sine', 520, 160, 0.14, 0.25); break;
        case 'pop': this.tone(ac, 'sine', 700, 1200, 0.08, 0.18); break;
        case 'tap': this.tone(ac, 'triangle', 900, 700, 0.05, 0.1); break;
        case 'whoosh': this.noise(ac, 0.25, 0.25, 0, { type: 'bandpass', f0: 2400, f1: 300 }); break;
        case 'ding': this.tone(ac, 'sine', 880, 870, 0.6, 0.2); this.tone(ac, 'sine', 1320, 1300, 0.5, 0.12, 0.08); break;
        case 'bell': // the shop door bell: a new customer
          this.tone(ac, 'sine', 1568, 1560, 0.5, 0.14); this.tone(ac, 'sine', 2093, 2080, 0.45, 0.1, 0.12); break;
        case 'chaching':
          this.noise(ac, 0.08, 0.3, 0, { type: 'highpass', f0: 3000 });
          this.tone(ac, 'square', 1046, 1040, 0.12, 0.08, 0.06); this.tone(ac, 'sine', 1568, 1560, 0.5, 0.18, 0.12); this.tone(ac, 'sine', 2093, 2090, 0.45, 0.12, 0.18); break;
        case 'cheer': // a happy little crowd
          for (let i = 0; i < 6; i++) this.noise(ac, 0.6 + Math.random() * 0.3, 0.08, i * 0.04, { type: 'bandpass', f0: 700 + Math.random() * 900, f1: 1400 + Math.random() * 600 });
          this.tone(ac, 'triangle', 660, 990, 0.25, 0.08, 0.05); break;
        case 'aww': this.tone(ac, 'sawtooth', 330, 196, 0.55, 0.06); this.tone(ac, 'sine', 262, 165, 0.6, 0.08, 0.02); break;
        case 'sizzle': this.noise(ac, 0.9, 0.12, 0, { type: 'highpass', f0: 4000 }); break;
        case 'timer': this.tone(ac, 'sine', 1760, 1750, 0.18, 0.12); this.tone(ac, 'sine', 1760, 1750, 0.18, 0.12, 0.22); break;
        case 'alarm': for (let i = 0; i < 3; i++) this.tone(ac, 'square', 880, 860, 0.12, 0.07, i * 0.18); break;
        case 'slice': this.noise(ac, 0.18, 0.3, 0, { type: 'bandpass', f0: 5000, f1: 1500 }); this.tone(ac, 'triangle', 2200, 900, 0.12, 0.05); break;
        case 'chop': this.noise(ac, 0.07, 0.35, 0, { type: 'lowpass', f0: 900 }); this.tone(ac, 'sine', 180, 90, 0.08, 0.2); break;
        case 'fanfare': [523, 659, 784, 1046].forEach((f, i) => this.tone(ac, 'triangle', f, f, 0.22, 0.14, i * 0.09)); break;
        case 'levelup': [392, 523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(ac, 'square', f, f, 0.16, 0.06, i * 0.07)); break;
        case 'horn': this.tone(ac, 'sawtooth', 415, 410, 0.3, 0.08); this.tone(ac, 'sawtooth', 523, 520, 0.3, 0.06); break;
        case 'bump': this.tone(ac, 'sine', 140, 50, 0.22, 0.35); this.noise(ac, 0.12, 0.2, 0, { type: 'lowpass', f0: 600 }); break;
        case 'start': this.tone(ac, 'sawtooth', 60, 140, 0.6, 0.08); this.tone(ac, 'sine', 90, 180, 0.6, 0.1); break;
        case 'arrive': [784, 988, 1175].forEach((f, i) => this.tone(ac, 'sine', f, f, 0.3, 0.14, i * 0.1)); break;
        case 'shutter': this.noise(ac, 0.05, 0.4, 0, { type: 'highpass', f0: 2000 }); this.noise(ac, 0.06, 0.3, 0.09, { type: 'highpass', f0: 1500 }); break;
        case 'pour': this.noise(ac, 0.5, 0.12, 0, { type: 'bandpass', f0: 600, f1: 1400 }); break;
        case 'join': this.tone(ac, 'sine', 660, 660, 0.12, 0.12); this.tone(ac, 'sine', 990, 990, 0.18, 0.12, 0.1); break;
        case 'siren': // a police siren: up and down, twice
          for (let i = 0; i < 2; i++) { this.tone(ac, 'square', 620, 980, 0.42, 0.05, i * 0.84); this.tone(ac, 'square', 980, 620, 0.42, 0.05, i * 0.84 + 0.42); } break;
        case 'jingle': // the ice cream van's tune: a bright little music-box run
          [784, 988, 1175, 988, 1319, 1175].forEach((f, i) => this.tone(ac, 'triangle', f, f, 0.16, 0.1, i * 0.11)); break;
      }
    } catch { /* audio unavailable */ }
  }
}
