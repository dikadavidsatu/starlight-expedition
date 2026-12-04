// Sound, synthesized live with WebAudio: no audio files to ship. The context
// is created on the first user gesture (browsers forbid sound before one),
// and every effect is a short oscillator blip, so the game stays silent in
// screenshot mode where no gesture ever happens.

export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      context = null;
    }
    return context;
  }

  function blip(frequency, duration, type, volume, slideTo) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx || ctx.state === 'suspended') return;
    try {
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, ctx.currentTime);
      if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + duration);
      gain.gain.setValueAtTime(volume, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.start();
      oscillator.stop(ctx.currentTime + duration);
    } catch {
      // Sound is garnish: a failure here must never break the game.
    }
  }

  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    get muted() {
      return muted;
    },
    scanPing() {
      blip(880, 0.18, 'sine', 0.12, 1320);
    },
    discovered() {
      blip(523, 0.12, 'triangle', 0.14);
      setTimeout(() => blip(784, 0.2, 'triangle', 0.14), 110);
      setTimeout(() => blip(1046, 0.28, 'triangle', 0.12), 220);
    },
    harvestTick() {
      blip(1200 + Math.random() * 300, 0.05, 'square', 0.04);
    },
    docked() {
      blip(220, 0.25, 'sine', 0.14, 110);
    },
    bought() {
      blip(660, 0.1, 'triangle', 0.12);
      setTimeout(() => blip(990, 0.16, 'triangle', 0.12), 90);
    },
    rescued() {
      blip(440, 0.3, 'sine', 0.12, 880);
    },
    warning() {
      blip(196, 0.3, 'sawtooth', 0.08, 147);
    },
    complete() {
      [523, 659, 784, 1046].forEach((freq, index) => {
        setTimeout(() => blip(freq, 0.3, 'triangle', 0.13), index * 140);
      });
    },
  };
}
