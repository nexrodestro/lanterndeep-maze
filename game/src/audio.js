// WebAudio synth: low ambient drone plus pickup / gate / win chimes.
// Everything is generated locally; no audio files, no network.
export function createAudio() {
  let ctx = null, master = null, muted = false, drone = null;

  function ensureContext() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return true; }
    const Factory = window.AudioContext || window.webkitAudioContext;
    if (!Factory) return false;
    ctx = new Factory();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    return true;
  }

  function tone(freq, seconds, type = "sine", gain = 0.16, slideTo = null) {
    if (!ensureContext()) return;
    const osc = ctx.createOscillator(), env = ctx.createGain();
    const now = ctx.currentTime;
    osc.type = type; osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + seconds);
    env.gain.setValueAtTime(gain, now);
    env.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    osc.connect(env); env.connect(master);
    osc.start(now); osc.stop(now + seconds + 0.02);
  }

  return {
    startAmbient() {
      if (drone || !ensureContext()) return;
      drone = ctx.createOscillator();
      const gain = ctx.createGain(), filter = ctx.createBiquadFilter();
      drone.type = "triangle"; drone.frequency.value = 55;
      filter.type = "lowpass"; filter.frequency.value = 220;
      gain.gain.value = 0.045;
      drone.connect(filter); filter.connect(gain); gain.connect(master);
      drone.start();
    },
    pickup() { tone(880, 0.18, "sine", 0.14, 1320); },
    key() { tone(660, 0.16); setTimeout(() => tone(990, 0.24), 110); },
    gate() { tone(180, 0.5, "sawtooth", 0.08, 90); },
    hurt() { tone(220, 0.3, "square", 0.1, 110); },
    win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.4), i * 130)); },
    setMuted(value) {
      muted = value;
      if (master) master.gain.value = muted ? 0 : 0.5;
    },
    isMuted() { return muted; },
  };
}
