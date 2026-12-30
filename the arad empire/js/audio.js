(function () {
  window.AradEmpire = window.AradEmpire || {};

  let ctx = null;
  let enabled = true;

  function ensureCtx() {
    if (!enabled) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, duration, type = "triangle", gainVal = 0.08, delay = 0) {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  window.AradEmpire.Audio = {
    isEnabled() { return enabled; },
    toggle() {
      enabled = !enabled;
      if (enabled) this.click();
      return enabled;
    },
    click() { tone(540, 0.06, "sine", 0.06); },
    coin() {
      tone(880, 0.09, "triangle", 0.08, 0);
      tone(1320, 0.14, "triangle", 0.08, 0.06);
    },
    energy() {
      tone(440, 0.1, "sine", 0.07, 0);
      tone(660, 0.12, "sine", 0.08, 0.06);
      tone(990, 0.18, "triangle", 0.08, 0.12);
    },
    build() {
      tone(220, 0.1, "square", 0.05, 0);
      tone(330, 0.12, "triangle", 0.07, 0.08);
      tone(440, 0.18, "triangle", 0.07, 0.16);
    },
    horn() {
      tone(196, 0.35, "sawtooth", 0.06, 0);
      tone(293.6, 0.45, "sawtooth", 0.07, 0.18);
    },
    sword() {
      tone(740, 0.07, "sawtooth", 0.05, 0);
      tone(310, 0.09, "triangle", 0.05, 0.03);
    },
    slashFps() {
      tone(920, 0.08, "sawtooth", 0.07, 0);
      tone(240, 0.13, "triangle", 0.07, 0.04);
    },
    boom() {
      tone(95, 0.25, "sine", 0.11, 0);
      tone(62, 0.3, "triangle", 0.09, 0.04);
    },
    victory() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
        tone(f, 0.26, "triangle", 0.09, idx * 0.11);
      });
    },
    defeat() {
      [349.23, 311.13, 261.63, 196.0].forEach((f, idx) => {
        tone(f, 0.28, "sawtooth", 0.06, idx * 0.14);
      });
    }
  };
})();
