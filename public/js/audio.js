class CasinoAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensureCtx() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playTone(freq, duration = 0.08, type = 'sine', gainVal = 0.08) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(gainVal, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  }

  chip() {
    this.playTone(1450, 0.045, 'triangle', 0.09);
    setTimeout(() => this.playTone(2100, 0.035, 'sine', 0.05), 18);
  }

  card() {
    this.playTone(320, 0.06, 'triangle', 0.05);
  }

  tick() {
    this.playTone(900, 0.025, 'square', 0.025);
  }

  win() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      setTimeout(() => this.playTone(f, 0.18, 'triangle', 0.08), idx * 75);
    });
  }

  lose() {
    this.playTone(220, 0.18, 'sawtooth', 0.04);
    setTimeout(() => this.playTone(170, 0.24, 'sawtooth', 0.04), 120);
  }
}

export const audio = new CasinoAudio();
