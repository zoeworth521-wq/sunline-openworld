// Procedural Web Audio API synthesizer for SUNLINE v5 (weather wind, engine, footsteps, Sunline Shift & Keeper chimes).
import { clamp } from './random.js';
import { daylightFactorAt, getActivePosition } from './world-state.js';

export class SunlineAudio {
  constructor() { this.ctx = null; this.unlocked = false; }
  unlock() {
    if (this.unlocked) { this.ctx?.state === 'suspended' && this.ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try {
      const ctx = new AC(), len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0, l = 0; i < len; i++) { l = (l + 0.04 * (Math.random() * 2 - 1)) / 1.04; d[i] = l * 3; }
      const n = ctx.createBufferSource(), wf = ctx.createBiquadFilter(), wg = ctx.createGain();
      n.buffer = buf; n.loop = true; wf.type = 'bandpass'; wf.frequency.value = 340; wf.Q.value = 2.2; wg.gain.value = 0;
      n.connect(wf).connect(wg).connect(ctx.destination); n.start();
      const eo = ctx.createOscillator(), ef = ctx.createBiquadFilter(), eg = ctx.createGain();
      eo.type = 'sawtooth'; eo.frequency.value = 54; ef.type = 'lowpass'; ef.frequency.value = 180; eg.gain.value = 0;
      eo.connect(ef).connect(eg).connect(ctx.destination); eo.start();
      Object.assign(this, { ctx, wf, wg, eo, ef, eg, unlocked: true });
    } catch {}
  }
  tone(f, dur, tp = 'triangle', pk = 0.12, del = 0) {
    if (!this.unlocked || !this.ctx) return;
    const t = this.ctx.currentTime + del, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = tp; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(1e-4, t); g.gain.exponentialRampToValueAtTime(pk, t + 0.025); g.gain.exponentialRampToValueAtTime(1e-4, t + dur);
    o.connect(g).connect(this.ctx.destination); o.start(t); o.stop(t + dur + 0.04);
  }
  step() {
    if (!this.unlocked || !this.ctx) return;
    const t = this.ctx.currentTime, len = Math.floor(this.ctx.sampleRate * 0.065), b = this.ctx.createBuffer(1, len, this.ctx.sampleRate), o = b.getChannelData(0);
    for (let i = 0; i < len; i++) o[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = b; f.type = 'bandpass'; f.frequency.value = 1250 + Math.random() * 350; g.gain.value = 0.08;
    s.connect(f).connect(g).connect(this.ctx.destination); s.start(t);
  }
  update(w) {
    if (!this.unlocked || !this.ctx) return;
    const t = this.ctx.currentTime, a = getActivePosition(w), day = daylightFactorAt(a.x, a.z, w.sunlinePos), act = w.phase === 'playing' || w.phase === 'victory';
    const gw = w.mode === 'glider' ? 0.045 : 0, bw = (w.env?.weatherVal || 0) * 0.055, sr = clamp(Math.abs(w.crawler.speed) / 42, 0, 1.3);
    this.wg.gain.setTargetAtTime(act ? 0.032 + (1 - day) * 0.04 + gw + bw : 0.012, t, 0.12);
    this.wf.frequency.setTargetAtTime(280 + (1 - day) * 320 + bw * 5200 + (w.mode === 'glider' ? 420 : 0) + Math.sin(w.elapsed * 0.6) * 45, t, 0.15);
    this.eg.gain.setTargetAtTime(act && w.mode === 'vehicle' ? 0.025 + sr * 0.055 : 0, t, 0.08);
    this.eo.frequency.setTargetAtTime(48 + sr * 58 + (w.crawler.boosting ? 22 : 0), t, 0.08);
    this.ef.frequency.setTargetAtTime(160 + sr * 340, t, 0.08);
    for (const e of w.audioEvents) {
      if (e === 'footstep') this.step();
      else if (e === 'dismount' || e === 'mount') { this.tone(e === 'mount' ? 240 : 190, 0.12, 'sawtooth', 0.08); this.tone(e === 'mount' ? 380 : 280, 0.16, 'triangle', 0.09, 0.06); }
      else if (e === 'glider') { this.tone(392, 0.28, 'sine', 0.09); this.tone(587.3, 0.42, 'triangle', 0.1, 0.08); }
      else if (e === 'sunshift') [174.6, 261.6, 392].forEach((f, i) => this.tone(f, 0.65, 'sine', 0.085, i * 0.06));
      else if (e === 'keeper') { this.tone(440, 0.18, 'triangle', 0.08); this.tone(554.4, 0.28, 'sine', 0.09, 0.08); }
      else if (e === 'vent' || e === 'cairn') [523.3, 659.3, 784].forEach((f, i) => this.tone(f, 0.25 + i * 0.08, i < 2 ? 'sine' : 'triangle', 0.09, i * 0.09));
      else if (e === 'beacon-start') { this.tone(220, 0.45, 'sawtooth', 0.06); this.tone(330, 0.55, 'triangle', 0.08, 0.12); }
      else if (e === 'beacon-lit') [261.6, 329.6, 392, 523.3, 659.3].forEach((f, i) => this.tone(f, 0.95, i < 2 ? 'sawtooth' : 'triangle', 0.08, i * 0.07));
      else if (e === 'victory') [196, 293.7, 392, 493.9, 587.3, 784].forEach((f, i) => this.tone(f, 2.2, 'triangle', 0.09, i * 0.11));
      else if (e === 'freeze') { this.tone(210, 0.55, 'sine', 0.09); this.tone(155, 0.8, 'sine', 0.09, 0.22); }
    }
  }
}