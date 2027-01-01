// Synthesised sound: granite clacks, ice rumble and broom swishes.
// Everything is generated with WebAudio — no audio files, no network.

export class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.slideGain = null;
    this.sweepGain = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.slideGain = this.loopNoise(420, 0.7);
    this.sweepGain = this.loopNoise(2400, 1.6);
  }

  loopNoise(freq, q) {
    const ctx = this.ctx;
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.72 + white * 0.28; // soften into ice rumble
      data[i] = last;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(this.master);
    src.start();
    return gain;
  }

  setSlide(level) {
    if (!this.ctx || this.muted) level = 0;
    if (this.slideGain) {
      this.slideGain.gain.setTargetAtTime(level * 0.16, this.ctx.currentTime, 0.08);
    }
  }

  setSweep(on) {
    if (!this.ctx) return;
    const level = on && !this.muted ? 0.05 : 0;
    if (this.sweepGain) {
      this.sweepGain.gain.setTargetAtTime(level, this.ctx.currentTime, 0.05);
    }
  }

  clack(impact) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const strength = Math.min(1, impact / 260);
    // Short filtered noise burst plus a granite 'tok' body.
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 0.09, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 2.2);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1900;
    filter.Q.value = 2.4;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.12 + strength * 0.5, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t);
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(620, t);
    osc.frequency.exponentialRampToValueAtTime(240, t + 0.07);
    const og = ctx.createGain();
    og.gain.setValueAtTime(strength * 0.18, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(og).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  release() {
    this.tone(330, 0.08, 0.05);
  }

  score(good) {
    const notes = good ? [523, 659, 784] : [392, 330, 262];
    notes.forEach((f, i) => this.tone(f, 0.16, 0.07, i * 0.11));
  }

  tone(freq, dur, vol, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) {
      this.setSlide(0);
      this.setSweep(false);
    }
    return this.muted;
  }
}
