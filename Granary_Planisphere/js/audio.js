(function (global) {
  "use strict";

  const GP = (global.GranaryPlanisphere = global.GranaryPlanisphere || {});

  /**
   * Procedural Web Audio music and effects; no external assets are required.
   */
  const AudioModule = {
    ctx: null,
    masterGain: null,
    musicGain: null,
    sfxGain: null,
    musicNodes: [],
    muted: false,
    musicVolume: 0.18,
    sfxVolume: 0.25,
    unlocked: false,
    musicStarted: false,

    init(options = {}) {
      if (typeof options.muted === "boolean") this.muted = options.muted;
      if (typeof options.musicVolume === "number") {
        this.musicVolume = Math.max(0, Math.min(1, options.musicVolume));
      }
      if (typeof options.sfxVolume === "number") {
        this.sfxVolume = Math.max(0, Math.min(1, options.sfxVolume));
      } else if (typeof options.volume === "number") {
        this.sfxVolume = Math.max(0, Math.min(1, options.volume));
      }
      return this;
    },

    ensureContext() {
      if (this.ctx) return this.ctx;
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return null;

      try {
        const ctx = new AudioCtx();
        const masterGain = ctx.createGain();
        const musicGain = ctx.createGain();
        const sfxGain = ctx.createGain();
        masterGain.gain.value = this.muted ? 0 : 1;
        musicGain.gain.value = this.musicVolume;
        sfxGain.gain.value = this.sfxVolume;
        musicGain.connect(masterGain);
        sfxGain.connect(masterGain);
        masterGain.connect(ctx.destination);
        this.ctx = ctx;
        this.masterGain = masterGain;
        this.musicGain = musicGain;
        this.sfxGain = sfxGain;
      } catch (_err) {
        this.ctx = null;
        this.masterGain = null;
        this.musicGain = null;
        this.sfxGain = null;
      }
      return this.ctx;
    },

    unlock() {
      const ctx = this.ensureContext();
      if (!ctx) return false;

      if (ctx.state === "suspended") {
        const resumeResult = ctx.resume();
        if (resumeResult && typeof resumeResult.catch === "function") {
          resumeResult.catch(() => {});
        }
      }
      this.unlocked = true;
      if (!this.muted) this.startMusic();
      return true;
    },

    startMusic() {
      if (this.musicStarted || this.muted || this.musicVolume <= 0) return;
      const ctx = this.ensureContext();
      if (!ctx || !this.musicGain) return;

      const voices = [
        { frequency: 55, type: "sine", gain: 0.2, drift: 0.35 },
        { frequency: 82.41, type: "triangle", gain: 0.1, drift: 0.24 },
        { frequency: 110, type: "sine", gain: 0.055, drift: 0.16 }
      ];
      const oscillators = [];
      try {
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 0.055;
        oscillators.push(lfo);
        voices.forEach((voice) => {
          const osc = ctx.createOscillator();
          const drift = ctx.createGain();
          const envelope = ctx.createGain();
          osc.type = voice.type;
          osc.frequency.value = voice.frequency;
          drift.gain.value = voice.drift;
          envelope.gain.value = voice.gain;
          lfo.connect(drift);
          drift.connect(osc.frequency);
          osc.connect(envelope);
          envelope.connect(this.musicGain);
          osc.start();
          oscillators.push(osc);
        });
        lfo.start();
        this.musicNodes = oscillators;
        this.musicStarted = true;
      } catch (_err) {
        oscillators.forEach((node) => {
          try { node.stop(); } catch (_stopErr) {}
        });
        this.musicNodes = [];
      }
    },

    setMusicVolume(value) {
      const clamped = Math.max(0, Math.min(1, Number(value)));
      if (Number.isNaN(clamped)) return this.musicVolume;
      this.musicVolume = clamped;
      if (this.musicGain && this.ctx) {
        this.musicGain.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.04);
      }
      if (clamped > 0 && this.unlocked && !this.muted) this.startMusic();
      return this.musicVolume;
    },

    setSfxVolume(value) {
      const clamped = Math.max(0, Math.min(1, Number(value)));
      if (Number.isNaN(clamped)) return this.sfxVolume;
      this.sfxVolume = clamped;
      if (this.sfxGain && this.ctx) {
        this.sfxGain.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.04);
      }
      return this.sfxVolume;
    },

    setVolume(value) {
      return this.setSfxVolume(value);
    },

    getVolume() {
      return this.sfxVolume;
    },

    setMuted(flag) {
      this.muted = Boolean(flag);
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(
          this.muted ? 0 : 1,
          this.ctx.currentTime,
          0.02
        );
      }
      if (!this.muted && this.unlocked) this.startMusic();
      return this.muted;
    },

    toggleMute() {
      return this.setMuted(!this.muted);
    },

    isMuted() {
      return this.muted;
    },

    playTone(frequency = 440, duration = 0.12, type = "sine", gainLevel = 0.3) {
      if (this.muted || this.sfxVolume <= 0) return;
      const ctx = this.ensureContext();
      if (!ctx || !this.sfxGain) return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(frequency, now);
      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(Math.max(0.001, gainLevel), now + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(env);
      env.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    },

    playCue(name) {
      if (this.muted || this.sfxVolume <= 0) return;
      switch (name) {
        case "start":
          this.playTone(392, 0.14, "triangle", 0.28);
          setTimeout(() => this.playTone(523.25, 0.22, "sine", 0.24), 70);
          break;
        case "pause":
          this.playTone(311.13, 0.12, "sine", 0.2);
          break;
        case "resume":
          this.playTone(466.16, 0.12, "sine", 0.2);
          break;
        case "tick":
          this.playTone(660, 0.045, "triangle", 0.1);
          break;
        case "reset":
          this.playTone(261.63, 0.16, "triangle", 0.2);
          break;
        case "wheelSelect":
          this.playTone(587.33, 0.06, "sine", 0.14);
          break;
        case "wheelRotate":
          this.playTone(349.23, 0.055, "triangle", 0.18);
          setTimeout(() => this.playTone(440, 0.04, "sine", 0.1), 28);
          break;
        case "wheelAlign":
          this.playTone(523.25, 0.1, "sine", 0.2);
          setTimeout(() => this.playTone(659.25, 0.14, "sine", 0.2), 55);
          setTimeout(() => this.playTone(783.99, 0.2, "triangle", 0.18), 110);
          break;
        case "wheelLocked":
          this.playTone(155.56, 0.07, "sawtooth", 0.14);
          setTimeout(() => this.playTone(123.47, 0.09, "triangle", 0.14), 55);
          break;
        case "hopperWarning":
          this.playTone(523.25, 0.09, "triangle", 0.13);
          setTimeout(() => this.playTone(440, 0.12, "triangle", 0.12), 105);
          break;
        case "hopperDanger":
          this.playTone(196, 0.16, "sawtooth", 0.16);
          break;
        case "hopperHit":
          this.playTone(110, 0.2, "sawtooth", 0.22);
          setTimeout(() => this.playTone(164.81, 0.15, "triangle", 0.16), 75);
          break;
        case "empWarning":
          this.playTone(740, 0.09, "square", 0.12);
          setTimeout(() => this.playTone(880, 0.12, "square", 0.14), 125);
          break;
        case "empPulse":
          this.playTone(164.81, 0.2, "sawtooth", 0.2);
          setTimeout(() => this.playTone(329.63, 0.1, "square", 0.14), 45);
          break;
        case "empBlocked":
          this.playTone(246.94, 0.08, "square", 0.13);
          setTimeout(() => this.playTone(185, 0.09, "sawtooth", 0.11), 65);
          break;
        case "empRelease":
          this.playTone(523.25, 0.1, "sine", 0.15);
          setTimeout(() => this.playTone(659.25, 0.13, "sine", 0.16), 70);
          break;
        case "constellationAligned":
          this.playTone(523.25, 0.12, "sine", 0.22);
          setTimeout(() => this.playTone(659.25, 0.16, "sine", 0.2), 80);
          setTimeout(() => this.playTone(783.99, 0.22, "triangle", 0.2), 160);
          break;
        case "portalActivate":
          this.playTone(261.63, 0.42, "sine", 0.18);
          setTimeout(() => this.playTone(392, 0.35, "triangle", 0.16), 120);
          setTimeout(() => this.playTone(587.33, 0.48, "sine", 0.18), 260);
          break;
        case "levelComplete":
          this.playTone(392, 0.22, "triangle", 0.2);
          setTimeout(() => this.playTone(523.25, 0.24, "sine", 0.2), 110);
          setTimeout(() => this.playTone(659.25, 0.28, "sine", 0.2), 230);
          setTimeout(() => this.playTone(783.99, 0.42, "triangle", 0.2), 360);
          break;
        case "gameOver":
          this.playTone(392, 0.24, "triangle", 0.18);
          setTimeout(() => this.playTone(311.13, 0.28, "sine", 0.17), 140);
          setTimeout(() => this.playTone(233.08, 0.46, "triangle", 0.18), 300);
          break;
        default:
          break;
      }
    }
  };

  GP.audio = AudioModule;
})(window);
