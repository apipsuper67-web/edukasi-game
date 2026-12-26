class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainPeak = 0.12,
    delay = 0,
    slideTo?: number
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const jitter = 1 + (Math.random() * 0.08 - 0.04);

    osc.type = type;
    osc.frequency.setValueAtTime(freq * jitter, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo * jitter), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playPickup(): void {
    this.playTone(587.33, 0.09, 'sine', 0.1, 0, 880);
    this.playTone(880, 0.12, 'triangle', 0.08, 0.06, 1174.66);
  }

  public playPlateClick(): void {
    this.playTone(392, 0.08, 'triangle', 0.11, 0, 523.25);
  }

  public playSynergyUnlock(): void {
    this.playTone(440, 0.12, 'triangle', 0.12, 0);
    this.playTone(554.37, 0.12, 'triangle', 0.12, 0.08);
    this.playTone(659.25, 0.18, 'sine', 0.14, 0.16);
    this.playTone(880, 0.25, 'sine', 0.14, 0.24);
  }

  public playInteract(): void {
    this.playTone(523.25, 0.08, 'sine', 0.09, 0, 659.25);
  }

  public playCorrect(): void {
    this.playTone(523.25, 0.12, 'triangle', 0.13, 0);
    this.playTone(659.25, 0.12, 'triangle', 0.13, 0.09);
    this.playTone(783.99, 0.15, 'triangle', 0.14, 0.18);
    this.playTone(1046.5, 0.28, 'sine', 0.14, 0.27);
  }

  public playWrong(): void {
    this.playTone(260, 0.16, 'sawtooth', 0.08, 0, 195);
    this.playTone(185, 0.22, 'sawtooth', 0.08, 0.14, 145);
  }

  public playHurt(): void {
    this.playTone(220, 0.14, 'square', 0.08, 0, 110);
  }

  public playGateOpen(): void {
    this.playTone(392, 0.14, 'triangle', 0.12, 0);
    this.playTone(493.88, 0.14, 'triangle', 0.12, 0.1);
    this.playTone(587.33, 0.16, 'triangle', 0.13, 0.2);
    this.playTone(783.99, 0.34, 'sine', 0.15, 0.3);
  }

  public playLevelClear(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((n, idx) => {
      this.playTone(n, idx === notes.length - 1 ? 0.42 : 0.14, 'triangle', 0.13, idx * 0.09);
    });
  }

  public playDefeat(): void {
    const notes = [392, 349.23, 311.13, 261.63];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.22, 'triangle', 0.1, idx * 0.14);
    });
  }
}

export const soundEngine = new SoundEngine();
