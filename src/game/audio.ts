import type { FlipperEvent } from './types';

function logAudioWarn(scope: string, err: unknown): void {
  if (typeof console !== 'undefined' && typeof console.debug === 'function') {
    console.debug(`[FlipperAudio:${scope}]`, err);
  }
}

const POP_SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 987.77, 1046.5, 1174.66];
const BGM_NOTES = [523.25, 659.25, 783.99, 1046.5, 783.99, 659.25, 587.33, 783.99, 880.0, 783.99, 659.25, 523.25, 587.33, 659.25, 783.99, 0];

export class PinballAudio {
  private ctx: AudioContext | null = null;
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
        try { this.ctx = new Ctx(); } catch (err) { logAudioWarn('init', err); }
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch((err) => logAudioWarn('resume', err));
    }
    this.startBgm();
  }

  startBgm(): void {
    if (typeof window === 'undefined' || this.bgmTimer !== null) return;
    this.bgmTimer = window.setInterval(() => {
      if (!this.ctx || this.userMuted || !this.systemAllowed || this.paused || this.ctx.state !== 'running') return;
      const n = BGM_NOTES[this.step++ % BGM_NOTES.length];
      if (n > 0) this.tone(n, n, 0.16, 'triangle', 0.018, this.ctx.currentTime);
    }, 240);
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
      this.tone(240, 520, 0.04, 'triangle', 0.06, now);
    } else if (ev.kind === 'launch') {
      this.tone(260, 920, 0.14, 'sawtooth', 0.05, now);
    } else if (ev.kind === 'block_hit') {
      const f = POP_SCALE[Math.min(POP_SCALE.length - 1, Math.max(0, ev.combo % POP_SCALE.length))];
      this.tone(f, f * 1.12, ev.broken ? 0.08 : 0.04, 'triangle', ev.broken ? 0.085 : 0.045, now);
    } else if (ev.kind === 'bumper_hit') {
      this.tone(880, 1320, 0.09, 'sine', 0.085, now);
      this.tone(1760, 1480, 0.07, 'triangle', 0.04, now + 0.02);
    } else if (ev.kind === 'helper_hit' || ev.kind === 'boost' || ev.kind === 'revive') {
      this.tone(659.25, 987.77, 0.12, 'triangle', 0.08, now);
      this.tone(987.77, 1318.51, 0.16, 'sine', 0.06, now + 0.05);
    } else if (ev.kind === 'shield_bounce') {
      this.tone(440, 880, 0.1, 'sine', 0.075, now);
    } else if (ev.kind === 'drain') {
      this.tone(320, 110, 0.24, 'sawtooth', 0.055, now);
    } else if (ev.kind === 'level_clear') {
      [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((freq, i) => {
        this.tone(freq, freq, 0.28, 'triangle', 0.08, now + i * 0.055);
      });
    }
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
      gain.gain.linearRampToValueAtTime(peak, start + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.015);
    } catch (err) {
      logAudioWarn('tone', err);
    }
  }
}
