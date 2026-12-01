// WebAudio synth effects, no sound files. The context starts on the first user gesture.
import { mulberry32 } from './random.js';

const VOLUME = 0.32;

export function createAudio() {
  let ctx = null;
  let master = null;
  let noise = null;
  let muted = false;
  let lastShoot = -1;

  function unlock() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : VOLUME;
    master.connect(ctx.destination);
    const len = Math.floor(ctx.sampleRate * 0.6);
    noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = noise.getChannelData(0);
    const r = mulberry32(7);
    for (let i = 0; i < len; i++) data[i] = r() * 2 - 1;
  }

  function tone(freq, freqEnd, dur, type, vol, when = 0) {
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (freqEnd) o.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  function burst(dur, vol, cutoff, when = 0) {
    const t = ctx.currentTime + when;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(cutoff, t);
    f.frequency.exponentialRampToValueAtTime(80, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(master);
    src.start(t);
    src.stop(t + dur + 0.03);
  }

  const fx = {
    shoot() {
      if (ctx.currentTime - lastShoot < 0.05) return;
      lastShoot = ctx.currentTime;
      tone(1150, 520, 0.07, 'square', 0.045);
    },
    hit() {
      tone(170, 40, 0.32, 'sine', 0.6);
      burst(0.2, 0.3, 900);
    },
    explode() {
      burst(0.36, 0.32, 2600);
      tone(240, 60, 0.2, 'triangle', 0.1);
    },
    graze() {
      tone(1900, 2600, 0.05, 'sine', 0.06);
    },
    dash() {
      burst(0.14, 0.14, 5000);
      tone(300, 950, 0.12, 'sine', 0.08);
    },
    chime() {
      tone(988, null, 0.26, 'triangle', 0.18);
      tone(1480, null, 0.38, 'triangle', 0.14, 0.07);
    },
    waveClear() {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, null, 0.22, 'square', 0.07, i * 0.075));
    },
    gameOver() {
      [392, 329.6, 261.6, 196, 130.8].forEach((f, i) => tone(f, f * 0.97, 0.34, 'sawtooth', 0.11, i * 0.22));
    },
  };

  return {
    unlock,
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.setTargetAtTime(muted ? 0 : VOLUME, ctx.currentTime, 0.02);
      return muted;
    },
    play(name) {
      if (!ctx || muted || ctx.state !== 'running') return;
      const f = fx[name];
      if (f) f();
    },
  };
}
