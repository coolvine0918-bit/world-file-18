class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensureContext() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone(freq, duration, type = 'sine', gainVal = 0.08, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playClick() {
    this.tone(520, 0.05, 'triangle', 0.05);
  }

  playEliminate() {
    this.tone(320, 0.06, 'sine', 0.05);
    this.tone(240, 0.07, 'sine', 0.04, 0.04);
  }

  playCorrect() {
    this.tone(587.33, 0.1, 'triangle', 0.08, 0);
    this.tone(880, 0.16, 'triangle', 0.09, 0.08);
  }

  playClue() {
    this.tone(659.25, 0.09, 'sine', 0.07, 0);
    this.tone(783.99, 0.1, 'sine', 0.07, 0.07);
    this.tone(1046.5, 0.18, 'sine', 0.08, 0.14);
  }

  playWrong() {
    this.tone(220, 0.12, 'sawtooth', 0.05, 0);
    this.tone(185, 0.16, 'sawtooth', 0.05, 0.09);
  }

  playTick() {
    this.tone(920, 0.035, 'square', 0.03);
  }

  playStamp() {
    this.tone(130, 0.12, 'triangle', 0.14, 0);
    this.tone(523.25, 0.12, 'sine', 0.08, 0.12);
    this.tone(659.25, 0.12, 'sine', 0.08, 0.22);
    this.tone(783.99, 0.24, 'sine', 0.1, 0.32);
  }

  playFail() {
    this.tone(330, 0.16, 'triangle', 0.07, 0);
    this.tone(277.18, 0.16, 'triangle', 0.07, 0.14);
    this.tone(220, 0.28, 'triangle', 0.08, 0.28);
  }

  playZoomIn() {
    this.tone(392, 0.09, 'sine', 0.06, 0);
    this.tone(523.25, 0.12, 'sine', 0.07, 0.07);
    this.tone(659.25, 0.18, 'sine', 0.07, 0.15);
  }

  playZoomOut() {
    this.tone(659.25, 0.09, 'sine', 0.06, 0);
    this.tone(493.88, 0.12, 'sine', 0.06, 0.07);
    this.tone(392, 0.18, 'sine', 0.06, 0.15);
  }
}

export const sound = new SoundEngine();
