(function () {
  "use strict";

  class RuneAudio {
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
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    toggleMute() {
      this.muted = !this.muted;
      return this.muted;
    }

    tone(freq, duration, type = "sine", volume = 0.14, slideTo = null, delay = 0) {
      const ctx = this.ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
      }

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    playRune(comboIndex) {
      const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 987.77, 1046.5];
      const base = scale[comboIndex % scale.length];
      this.tone(base, 0.18, "triangle", 0.16, base * 1.25, 0);
      this.tone(base * 1.5, 0.22, "sine", 0.1, null, 0.05);
    }

    playGateUnlock() {
      this.tone(261.63, 0.25, "triangle", 0.16, null, 0);
      this.tone(329.63, 0.28, "triangle", 0.14, null, 0.07);
      this.tone(392.0, 0.35, "sine", 0.16, null, 0.14);
      this.tone(523.25, 0.42, "sine", 0.14, null, 0.21);
    }

    playDash() {
      this.tone(420, 0.13, "sine", 0.11, 860, 0);
    }

    playHit() {
      this.tone(180, 0.22, "sawtooth", 0.16, 72, 0);
      this.tone(130, 0.25, "square", 0.09, 60, 0.04);
    }

    playLevelWin() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, i) => {
        this.tone(n, 0.28, "triangle", 0.15, null, i * 0.09);
      });
    }

    playGameLose() {
      const notes = [349.23, 311.13, 261.63, 196.0];
      notes.forEach((n, i) => {
        this.tone(n, 0.26, "sawtooth", 0.1, null, i * 0.11);
      });
    }
  }

  window.RuneRunner = window.RuneRunner || {};
  window.RuneRunner.audio = new RuneAudio();
})();
