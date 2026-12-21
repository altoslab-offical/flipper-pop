import type { FlipperEvent } from './types';

function logAudioWarn(scope: string, err: unknown): void {
  if (typeof console !== 'undefined' && typeof console.debug === 'function') {
    console.debug(`[FlipperAudio:${scope}]`, err);
  }
}

const POP_SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 987.77, 1046.5, 1174.66];
const SYNTH_BASS = [65.41, 65.41, 77.78, 77.78, 87.31, 87.31, 73.42, 98.0];
const SYNTH_ARP = [261.63, 311.13, 392.0, 523.25, 392.0, 311.13, 349.23, 466.16];

export class PinballAudio {
  private ctx: AudioContext | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private userMuted = false;
  private systemAllowed = true;
  private paused = false;
  private bgmTimer: number | null = null;
  private step = 0;

  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctx) {
        try { this.ctx = new Ctx(); this.buildNoiseBuffer(); } catch (err) { logAudioWarn('init', err); }
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch((err) => logAudioWarn('resume', err));
    }
    this.startBgm();
  }

  private buildNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = Math.floor(this.ctx.sampleRate * 0.12);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
  }

  startBgm(): void {
    if (typeof window === 'undefined' || this.bgmTimer !== null) return;
    // 128 BPM 16th-ish driving retro-space synthwave loop
    this.bgmTimer = window.setInterval(() => {
      if (!this.ctx || this.userMuted || !this.systemAllowed || this.paused || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const idx = this.step++;
      const bass = SYNTH_BASS[Math.floor(idx / 2) % SYNTH_BASS.length];
      this.tone(bass, bass * 0.98, 0.14, 'sawtooth', 0.015, now);
      if (idx % 2 === 0) this.tone(SYNTH_ARP[idx % SYNTH_ARP.length], SYNTH_ARP[idx % SYNTH_ARP.length], 0.09, 'triangle', 0.012, now);
    }, 190);
  }

  setUserMuted(muted: boolean): void { this.userMuted = muted; }
  isUserMuted(): boolean { return this.userMuted; }

  setSystemAudioEnabled(enabled: boolean): void {
    this.systemAllowed = enabled;
    if (!this.ctx) return;
    if (!enabled && this.ctx.state === 'running') void this.ctx.suspend().catch((e) => logAudioWarn('sysOff', e));
    else if (enabled && !this.userMuted && !this.paused && this.ctx.state === 'suspended') void this.ctx.resume().catch((e) => logAudioWarn('sysOn', e));
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (!this.ctx) return;
    if (paused && this.ctx.state === 'running') void this.ctx.suspend().catch((e) => logAudioWarn('pause', e));
    else if (!paused && !this.userMuted && this.systemAllowed && this.ctx.state === 'suspended') void this.ctx.resume().catch((e) => logAudioWarn('unpause', e));
  }

  processEvents(events: FlipperEvent[]): void {
    if (!this.ctx || this.userMuted || !this.systemAllowed || this.paused) return;
    const now = this.ctx.currentTime;
    for (const ev of events) this.playEvent(ev, now);
  }

  private playEvent(ev: FlipperEvent, now: number): void {
    if (ev.kind === 'flip') {
      this.solenoidClack(now, 155, 52, 0.09);
    } else if (ev.kind === 'launch') {
      this.solenoidClack(now, 210, 72, 0.09);
      this.tone(190, 980, 0.24, 'sawtooth', 0.048, now);
    } else if (ev.kind === 'block_hit') {
      const f = POP_SCALE[Math.min(POP_SCALE.length - 1, Math.max(0, ev.combo % POP_SCALE.length))];
      this.tone(f, f * 1.18, ev.broken ? 0.09 : 0.04, 'triangle', ev.broken ? 0.085 : 0.045, now);
    } else if (ev.kind === 'bumper_hit') {
      this.tone(185, 58, 0.09, 'triangle', 0.14, now);
      this.tone(920, 1420, 0.08, 'sine', 0.08, now);
      this.tone(1840, 1520, 0.06, 'triangle', 0.036, now + 0.015);
    } else if (ev.kind === 'slingshot_hit') {
      this.solenoidClack(now, 180, 64, 0.07);
      this.tone(520, 1140, 0.075, 'square', 0.038, now);
    } else if (ev.kind === 'rollover_hit') {
      this.tone(740 + ev.index * 160, 1180 + ev.index * 180, 0.08, 'sine', 0.065, now);
    } else if (ev.kind === 'multiplier_up') {
      [523.25, 659.25, 783.99, 1046.5].forEach((fr, i) => this.tone(fr, fr * 1.05, 0.16, 'triangle', 0.075, now + i * 0.05));
    } else if (ev.kind === 'helper_hit' || ev.kind === 'boost' || ev.kind === 'revive') {
      this.tone(659.25, 987.77, 0.12, 'triangle', 0.08, now);
      this.tone(987.77, 1318.51, 0.16, 'sine', 0.06, now + 0.05);
    } else if (ev.kind === 'shield_bounce') {
      this.tone(440, 880, 0.1, 'sine', 0.08, now);
    } else if (ev.kind === 'drain') {
      this.tone(300, 88, 0.28, 'sawtooth', 0.06, now);
    } else if (ev.kind === 'level_clear') {
      [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((freq, i) => this.tone(freq, freq, 0.28, 'triangle', 0.08, now + i * 0.055));
    }
  }

  private solenoidClack(start: number, f0: number, f1: number, peak: number): void {
    this.tone(f0, f1, 0.042, 'triangle', peak, start);
    if (!this.ctx || !this.noiseBuf) return;
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1850;
      filter.Q.value = 1.6;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(peak * 0.65, start);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.028);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.ctx.destination);
      src.start(start);
      src.stop(start + 0.032);
    } catch (err) { logAudioWarn('clack', err); }
  }

  private tone(f0: number, f1: number, dur: number, type: OscillatorType, peak: number, start: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f0, start);
      if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(40, f1), start + dur);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(peak, start + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.015);
    } catch (err) { logAudioWarn('tone', err); }
  }
}
