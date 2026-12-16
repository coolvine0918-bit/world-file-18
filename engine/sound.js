const CONTINENT_BGM_MAP = {
  asia: './assets/bgm/asia.mp3',
  europe: './assets/bgm/europe.mp3',
  africa: './assets/bgm/africa.mp3',
  north_america: './assets/bgm/north_america.mp3',
  south_america: './assets/bgm/south_america.mp3',
  oceania: './assets/bgm/oceania.mp3',
};

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.bgmAudio = null;
    this.currentBgmContinent = null;
    this.bgmVolume = 0.35;
    this.pendingBgmPlay = false;
    this.unlockListenerAttached = false;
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

  attachUnlockListener() {
    if (this.unlockListenerAttached) return;
    this.unlockListenerAttached = true;
    const retryPlay = () => {
      this.unlockListenerAttached = false;
      if (this.pendingBgmPlay && !this.muted && this.bgmAudio && this.currentBgmContinent) {
        this.pendingBgmPlay = false;
        this.bgmAudio.play().catch(() => {});
      }
    };
    window.addEventListener('pointerdown', retryPlay, { once: true });
    window.addEventListener('keydown', retryPlay, { once: true });
  }

  playContinentBgm(continentId) {
    const src = CONTINENT_BGM_MAP[continentId];
    if (!src) {
      this.stopBgm();
      return;
    }

    if (this.currentBgmContinent === continentId && this.bgmAudio) {
      this.bgmAudio.muted = this.muted;
      if (!this.muted && this.bgmAudio.paused) {
        this.bgmAudio.play().catch(() => {
          this.pendingBgmPlay = true;
          this.attachUnlockListener();
        });
      }
      return;
    }

    this.stopBgm();
    this.currentBgmContinent = continentId;
    const audio = new Audio(src);
    audio.loop = true;
    audio.volume = this.bgmVolume;
    audio.muted = this.muted;
    this.bgmAudio = audio;

    if (!this.muted) {
      audio.play().catch(() => {
        if (this.bgmAudio === audio) {
          this.pendingBgmPlay = true;
          this.attachUnlockListener();
        }
      });
    }
  }

  stopBgm() {
    this.pendingBgmPlay = false;
    this.currentBgmContinent = null;
    if (this.bgmAudio) {
      this.bgmAudio.pause();
      this.bgmAudio.currentTime = 0;
      this.bgmAudio = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.bgmAudio) {
      this.bgmAudio.muted = this.muted;
      if (!this.muted && this.currentBgmContinent && this.bgmAudio.paused) {
        this.bgmAudio.play().catch(() => {
          this.pendingBgmPlay = true;
          this.attachUnlockListener();
        });
      }
    }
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

  playCorrect() {
    this.tone(587.33, 0.1, 'triangle', 0.08, 0);
    this.tone(880, 0.16, 'triangle', 0.09, 0.08);
  }

  playUnlock() {
    this.tone(440, 0.08, 'triangle', 0.07, 0);
    this.tone(554.37, 0.09, 'triangle', 0.08, 0.07);
    this.tone(659.25, 0.11, 'triangle', 0.09, 0.14);
    this.tone(880, 0.2, 'sine', 0.1, 0.22);
  }

  playTreasure() {
    this.tone(659.25, 0.09, 'sine', 0.08, 0);
    this.tone(783.99, 0.1, 'sine', 0.08, 0.07);
    this.tone(1046.5, 0.18, 'sine', 0.09, 0.14);
    this.tone(1318.5, 0.22, 'sine', 0.08, 0.22);
  }

  playWrong() {
    this.tone(220, 0.12, 'sawtooth', 0.05, 0);
    this.tone(185, 0.16, 'sawtooth', 0.05, 0.09);
  }

  playRivalAlert() {
    this.tone(330, 0.12, 'square', 0.04, 0);
    this.tone(262, 0.18, 'square', 0.04, 0.12);
  }

  playStamp() {
    this.tone(130, 0.12, 'triangle', 0.14, 0);
    this.tone(523.25, 0.12, 'sine', 0.08, 0.12);
    this.tone(659.25, 0.12, 'sine', 0.08, 0.22);
    this.tone(783.99, 0.24, 'sine', 0.1, 0.32);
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
