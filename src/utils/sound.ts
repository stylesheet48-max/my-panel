// Pure Web Audio API Tactile Sound Synthesizer (zero external audio files, 100% offline)

class SoundEngine {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(freq: number, durationSec: number, type: OscillatorType, gainPeak: number, delaySec = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  public tap(): void {
    this.playTone(620, 0.055, 'sine', 0.045);
  }

  public navigate(): void {
    this.playTone(520, 0.06, 'triangle', 0.04, 0);
    this.playTone(780, 0.07, 'sine', 0.035, 0.03);
  }

  public success(): void {
    this.playTone(523.25, 0.11, 'sine', 0.05, 0);
    this.playTone(659.25, 0.12, 'sine', 0.05, 0.07);
    this.playTone(783.99, 0.16, 'sine', 0.045, 0.14);
  }

  public error(): void {
    this.playTone(260, 0.14, 'triangle', 0.055, 0);
    this.playTone(195, 0.18, 'triangle', 0.055, 0.09);
  }
}

export const sound = new SoundEngine();
