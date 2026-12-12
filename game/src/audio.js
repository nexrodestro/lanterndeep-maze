// WebAudio synth: no audio files, every sound is oscillators + envelopes.
// A soft underwater pad loops under play; pickups chime on a pentatonic
// ladder that rises with each shard, so collecting feels musical.
const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
export class LanternAudio {
  constructor() { this.ctx = null; this.muted = false; this.shardStep = 0; }
  ensureContext() {
    if (!this.ctx && typeof AudioContext !== 'undefined') {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain(); this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      this.startAmbientPad();
    }
    if (this.ctx?.state === 'suspended') this.ctx.resume();
  }
  tone(freq, { type = 'sine', seconds = 0.25, gain = 0.18, glideTo = null, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator(); const env = this.ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, t0 + seconds);
    env.gain.setValueAtTime(0, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(env).connect(this.master); osc.start(t0); osc.stop(t0 + seconds + 0.05);
  }
  startAmbientPad() {
    for (const freq of [130.81, 196.0, 261.63]) {
      const osc = this.ctx.createOscillator(); const gain = this.ctx.createGain();
      const lfo = this.ctx.createOscillator(); const lfoGain = this.ctx.createGain();
      osc.type = 'triangle'; osc.frequency.value = freq;
      gain.gain.value = 0.022; lfo.frequency.value = 0.07 + freq / 4000; lfoGain.gain.value = 0.012;
      lfo.connect(lfoGain).connect(gain.gain);
      osc.connect(gain).connect(this.master); osc.start(); lfo.start();
    }
  }
  step() { this.tone(180 + Math.random() * 40, { type: 'triangle', seconds: 0.06, gain: 0.03 }); }
  bump() { this.tone(90, { type: 'square', seconds: 0.09, gain: 0.05 }); }
  shard() { this.tone(PENTATONIC[this.shardStep++ % PENTATONIC.length], { seconds: 0.45, gain: 0.16 }); }
  key() { [659.25, 987.77].forEach((f, i) => this.tone(f, { seconds: 0.4, gain: 0.15, delay: i * 0.09 })); }
  gate() { this.tone(146.83, { type: 'sawtooth', seconds: 0.7, gain: 0.08, glideTo: 293.66 }); }
  trap() { this.tone(620, { type: 'sawtooth', seconds: 0.3, gain: 0.1, glideTo: 140 }); }
  sentryHit() { this.tone(1100, { type: 'square', seconds: 0.35, gain: 0.07, glideTo: 220 }); }
  win() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, { seconds: 0.7, gain: 0.16, delay: i * 0.13 })); }
  click() { this.tone(880, { seconds: 0.07, gain: 0.06 }); }
  toggleMute() { this.muted = !this.muted; return this.muted; }
}
