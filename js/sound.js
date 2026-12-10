// Zero-asset Web Audio API 8-bit sound synthesizer

class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
  }

  ensureContext() {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  tone(freq, duration, type = 'square', gainVal = 0.08, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  playClick() {
    this.tone(520, 0.06, 'square', 0.06);
  }

  playInvalid() {
    this.tone(190, 0.09, 'sawtooth', 0.07, 0);
    this.tone(150, 0.12, 'sawtooth', 0.07, 0.08);
  }

  playTick() {
    this.tone(760, 0.04, 'triangle', 0.05);
  }

  playTimeout() {
    this.tone(300, 0.12, 'sawtooth', 0.07, 0);
    this.tone(220, 0.18, 'sawtooth', 0.07, 0.11);
    this.tone(140, 0.24, 'sawtooth', 0.06, 0.24);
  }

  playLaunch(tierKey) {
    const arpeggios = {
      legend: [523, 659, 784, 1046, 1318],
      rare: [440, 554, 659, 880],
      uncommon: [392, 494, 587, 784],
      common: [349, 440, 523],
      basic: [330, 392, 440]
    };
    const notes = arpeggios[tierKey] || arpeggios.basic;
    notes.forEach((f, idx) => {
      this.tone(f, 0.11, 'square', 0.065, idx * 0.065);
    });
  }

  playFinish() {
    const notes = [523, 659, 784, 1046, 987, 1046];
    notes.forEach((f, idx) => {
      this.tone(f, idx === notes.length - 1 ? 0.28 : 0.11, 'square', 0.07, idx * 0.09);
    });
  }
}

export const soundFX = new SoundFX();
