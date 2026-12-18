// OWNER: Tirth (apps/web). Synthesized Web Audio sound engine (zero audio files, per-theme timbres).
import type { ThemeId } from '../i18n/strings';

export type SoundName =
  | 'micStart'
  | 'micStop'
  | 'thinking'
  | 'success'
  | 'moneyIn'
  | 'udhaar'
  | 'pakka'
  | 'undo'
  | 'error'
  | 'nav';

interface TimbreProfile {
  baseFreq: number;
  wave: OscillatorType;
  q: number;
  accentFreq: number;
  decayScale: number;
}

const TIMBRES: Record<ThemeId, TimbreProfile> = {
  paper: { baseFreq: 480, wave: 'triangle', q: 1.8, accentFreq: 660, decayScale: .65 },
  onyx: { baseFreq: 294, wave: 'sine', q: 5, accentFreq: 587, decayScale: 1.65 },
  midnight: { baseFreq: 440, wave: 'triangle', q: 3.5, accentFreq: 659, decayScale: 1.25 }, // deep chime
  kesar: { baseFreq: 587, wave: 'triangle', q: 6, accentFreq: 880, decayScale: 1.35 },    // brass bell
  mandi: { baseFreq: 523, wave: 'sine', q: 2.5, accentFreq: 784, decayScale: 0.78 },      // wooden tick
};

type AudioContextCtor = new () => AudioContext;

class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private reverbBuffer: AudioBuffer | null = null;
  private enabled = true;
  private volume = 0.7;
  private theme: ThemeId = 'paper';
  private activeVoices = 0;

  configure(opts: { enabled?: boolean; volume?: number; theme?: ThemeId }): void {
    if (typeof opts.enabled === 'boolean') this.enabled = opts.enabled;
    if (typeof opts.volume === 'number' && Number.isFinite(opts.volume)) {
      this.volume = Math.min(1, Math.max(0, opts.volume));
    }
    if (opts.theme) this.theme = opts.theme;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.enabled ? 0.25 * this.volume : 0, this.ctx.currentTime, 0.02);
    }
  }

  unlock(): void {
    try {
      if (!this.ctx) {
        const win = window as Window & {
          AudioContext?: AudioContextCtor;
          webkitAudioContext?: AudioContextCtor;
        };
        const Ctor = win.AudioContext ?? win.webkitAudioContext;
        if (!Ctor) return;
        const ctx = new Ctor();
        const master = ctx.createGain();
        master.gain.value = this.enabled ? 0.25 * this.volume : 0;
        master.connect(ctx.destination);
        this.ctx = ctx;
        this.master = master;
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => undefined);
      }
    } catch {
      // Never break app on audio failure.
    }
  }

  private getReverbBuffer(ctx: AudioContext): AudioBuffer | null {
    if (this.reverbBuffer) return this.reverbBuffer;
    try {
      const length = Math.floor(ctx.sampleRate * 0.34);
      const buf = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 2.6);
      }
      this.reverbBuffer = buf;
      return buf;
    } catch {
      return null;
    }
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    gainPeak = 0.6,
    delay = 0,
    withReverb = false,
  ): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master || this.activeVoices > 8) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t + duration);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, gainPeak), t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    osc.connect(gain);
    gain.connect(master);

    if (withReverb) {
      const ir = this.getReverbBuffer(ctx);
      if (ir) {
        const conv = ctx.createConvolver();
        const wet = ctx.createGain();
        conv.buffer = ir;
        wet.gain.value = 0.38;
        gain.connect(conv);
        conv.connect(wet);
        wet.connect(master);
        osc.onended = () => {
          conv.disconnect();
          wet.disconnect();
        };
      }
    }

    this.activeVoices++;
    osc.start(t);
    osc.stop(t + duration + 0.03);
    window.setTimeout(() => {
      try {
        osc.disconnect();
        gain.disconnect();
      } catch {
        // Ignore already disconnected nodes.
      }
      this.activeVoices = Math.max(0, this.activeVoices - 1);
    }, (delay + duration + 0.08) * 1000);
  }

  private playNoise(duration: number, filterFreq: number, q: number, peak = 0.32, reverse = false): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master || this.activeVoices > 8) return;
    const len = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    const t = ctx.currentTime;
    if (reverse) {
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(peak, t + duration * 0.72);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    } else {
      gain.gain.setValueAtTime(peak, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    }

    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    this.activeVoices++;
    src.start(t);
    src.stop(t + duration + 0.02);
    window.setTimeout(() => {
      try {
        src.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch {
        // Ignore cleanup errors.
      }
      this.activeVoices = Math.max(0, this.activeVoices - 1);
    }, (duration + 0.06) * 1000);
  }

  play(name: SoundName): void {
    if (!this.enabled || this.volume <= 0) return;
    try {
      this.unlock();
      if (!this.ctx || this.ctx.state !== 'running') return;
      const tb = TIMBRES[this.theme];
      const d = tb.decayScale;

      // A dry, short rustle over a wood tone, or a quieter inharmonic glass partial.
      if (['nav', 'micStart', 'success', 'moneyIn'].includes(name)) {
        if (this.theme === 'paper') this.playNoise(.055, 1450, tb.q, .11);
        if (this.theme === 'onyx') this.playTone(tb.baseFreq * 2.71, tb.baseFreq * 2.71, .5, 'sine', .085, .01, true);
      }
      switch (name) {
        case 'micStart':
          this.playTone(tb.baseFreq * 0.72, tb.baseFreq * 1.15, 0.09 * d, tb.wave, 0.45);
          break;
        case 'micStop':
          this.playTone(tb.baseFreq * 0.85, tb.baseFreq * 0.48, 0.09 * d, tb.wave, 0.4);
          break;
        case 'thinking':
          this.playTone(tb.accentFreq, tb.accentFreq * 1.06, 0.14 * d, 'sine', 0.18);
          break;
        case 'success':
          this.playTone(tb.baseFreq, tb.baseFreq, 0.16 * d, tb.wave, 0.52);
          this.playTone(tb.accentFreq, tb.accentFreq, 0.24 * d, tb.wave, 0.42, 0.08);
          break;
        case 'moneyIn':
          this.playTone(tb.accentFreq * 1.25, tb.accentFreq * 1.25, 0.28 * d, 'sine', 0.52);
          this.playTone(tb.accentFreq * 1.88, tb.accentFreq * 1.88, 0.18 * d, 'triangle', 0.26, 0.04);
          break;
        case 'udhaar':
          this.playTone(170, 92, 0.16, 'triangle', 0.55);
          break;
        case 'pakka':
          this.playTone(135, 58, 0.26, 'triangle', 0.78, 0, true);
          this.playTone(tb.baseFreq * 0.5, tb.baseFreq * 0.46, 0.14, 'sine', 0.28, 0.01, true);
          this.playNoise(0.09, 620, 1.4, 0.28, false);
          break;
        case 'undo':
          this.playNoise(0.2, 920, 2.2, 0.28, true);
          this.playTone(tb.baseFreq, tb.baseFreq * 0.52, 0.16, tb.wave, 0.25);
          break;
        case 'error':
          this.playNoise(0.11, 2100, tb.q, 0.28, false);
          this.playTone(230, 140, 0.18, 'triangle', 0.18);
          break;
        case 'nav':
          this.playTone(tb.baseFreq * 0.9, tb.baseFreq * 0.9, 0.095 * d, tb.wave, 0.14);
          break;
      }
    } catch {
      // Never break app on audio failure.
    }
  }
}

export const sound = new SoundEngine();
