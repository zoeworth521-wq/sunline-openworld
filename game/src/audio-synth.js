// Procedural Web Audio API synthesizer for SUNLINE (wind, crawler engine, footsteps, glider & beacon chords).
import { clamp } from './random.js';
import { daylightFactorAt, getActivePosition } from './world-state.js';

export class SunlineAudio {
  constructor() {
    this.ctx = null; this.unlocked = false;
    this.windGain = null; this.windFilter = null;
    this.engineOsc = null; this.engineGain = null; this.engineFilter = null;
  }

  unlock() {
    if (this.unlocked) { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      const ctx = new AudioCtx(); this.ctx = ctx;
      const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), data = buf.getChannelData(0);
      for (let i = 0, last = 0; i < len; i++) { last = (last + 0.04 * (Math.random() * 2 - 1)) / 1.04; data[i] = last * 3.0; }
      const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
      const windFilter = ctx.createBiquadFilter(); windFilter.type = 'bandpass'; windFilter.frequency.value = 340; windFilter.Q.value = 2.2;
      const windGain = ctx.createGain(); windGain.gain.value = 0;
      noise.connect(windFilter).connect(windGain).connect(ctx.destination); noise.start();

      const engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth'; engineOsc.frequency.value = 54;
      const engineFilter = ctx.createBiquadFilter(); engineFilter.type = 'lowpass'; engineFilter.frequency.value = 180;
      const engineGain = ctx.createGain(); engineGain.gain.value = 0;
      engineOsc.connect(engineFilter).connect(engineGain).connect(ctx.destination); engineOsc.start();

      Object.assign(this, { windFilter, windGain, engineOsc, engineFilter, engineGain, unlocked: true });
    } catch { /* ignore restricted audio env */ }
  }

  playTone(freq, duration, type = 'triangle', gainPeak = 0.12, delay = 0) {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime + delay, osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain).connect(this.ctx.destination); osc.start(now); osc.stop(now + duration + 0.04);
  }

  playFootstep() {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime, len = Math.floor(this.ctx.sampleRate * 0.065);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate), out = buf.getChannelData(0);
    for (let i = 0; i < len; i++) out[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const filt = this.ctx.createBiquadFilter(); filt.type = 'bandpass'; filt.frequency.value = 1250 + Math.random() * 350;
    const g = this.ctx.createGain(); g.gain.value = 0.08;
    src.connect(filt).connect(g).connect(this.ctx.destination); src.start(now);
  }

  update(world) {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime, actor = getActivePosition(world);
    const day = daylightFactorAt(actor.x, actor.z, world.sunlinePos);
    const activePlay = world.phase === 'playing' || world.phase === 'victory';

    const gliderWind = world.mode === 'glider' ? 0.045 : 0;
    this.windGain.gain.setTargetAtTime(activePlay ? 0.032 + (1 - day) * 0.045 + gliderWind : 0.012, now, 0.12);
    this.windFilter.frequency.setTargetAtTime(280 + (1 - day) * 340 + (world.mode === 'glider' ? 420 : 0) + Math.sin(world.elapsed * 0.6) * 45, now, 0.15);

    const speedRatio = clamp(Math.abs(world.crawler.speed) / 42, 0, 1.3);
    this.engineGain.gain.setTargetAtTime(activePlay && world.mode === 'vehicle' ? 0.025 + speedRatio * 0.055 : 0, now, 0.08);
    this.engineOsc.frequency.setTargetAtTime(48 + speedRatio * 58 + (world.crawler.boosting ? 22 : 0), now, 0.08);
    this.engineFilter.frequency.setTargetAtTime(160 + speedRatio * 340, now, 0.08);

    for (const evt of world.audioEvents) {
      if (evt === 'footstep') this.playFootstep();
      else if (evt === 'dismount' || evt === 'mount') {
        this.playTone(evt === 'mount' ? 240 : 190, 0.12, 'sawtooth', 0.08, 0);
        this.playTone(evt === 'mount' ? 380 : 280, 0.16, 'triangle', 0.09, 0.06);
      } else if (evt === 'glider') {
        this.playTone(392.0, 0.28, 'sine', 0.09, 0); this.playTone(587.33, 0.42, 'triangle', 0.10, 0.08);
      } else if (evt === 'vent' || evt === 'cairn') {
        [523.25, 659.25, 783.99].forEach((f, i) => this.playTone(f, 0.25 + i * 0.08, i < 2 ? 'sine' : 'triangle', 0.09, i * 0.09));
      } else if (evt === 'beacon-start') {
        this.playTone(220, 0.45, 'sawtooth', 0.06, 0); this.playTone(330, 0.55, 'triangle', 0.08, 0.12);
      } else if (evt === 'beacon-lit') {
        [261.63, 329.63, 392.0, 523.25, 659.25].forEach((f, i) => this.playTone(f, 0.95, i < 2 ? 'sawtooth' : 'triangle', 0.08, i * 0.07));
      } else if (evt === 'victory') {
        [196.0, 293.66, 392.0, 493.88, 587.33, 783.99].forEach((f, i) => this.playTone(f, 2.2, 'triangle', 0.09, i * 0.11));
      } else if (evt === 'freeze') {
        this.playTone(210, 0.55, 'sine', 0.09, 0); this.playTone(155, 0.8, 'sine', 0.09, 0.22);
      }
    }
  }
}
