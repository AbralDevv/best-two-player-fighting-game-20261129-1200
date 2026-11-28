// Procedural WebAudio sound synthesizer: zero external audio assets.
// Generates punch thuds, kick whooshes, metallic guard clinks, elemental projectiles,
// taiko round drums, KO bells, and a pentatonic victory fanfare. Safe when AudioContext is absent.

import { createRandom } from './random.js';

export function createAudio() {
  let ctx = null;
  let noiseBuffer = null;
  let muted = false;

  function ensureContext() {
    if (muted) return null;
    if (ctx === null) {
      const Ctor = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (!Ctor) return null;
      try {
        ctx = new Ctor();
        const length = Math.floor(ctx.sampleRate * 0.5);
        noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        const rng = createRandom(424242);
        for (let i = 0; i < length; i += 1) data[i] = rng() * 2 - 1;
      } catch {
        ctx = null;
        return null;
      }
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(type, startFreq, endFreq, duration, volume, delay = 0) {
    const audio = ensureContext();
    if (!audio) return;
    const now = audio.currentTime + delay;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  function noise(filterType, freqStart, freqEnd, duration, volume, delay = 0) {
    const audio = ensureContext();
    if (!audio || !noiseBuffer) return;
    const now = audio.currentTime + delay;
    const src = audio.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = audio.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freqStart, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(audio.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  return {
    unlock() {
      ensureContext();
    },
    isMuted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    playPunch() {
      tone('triangle', 220, 62, 0.09, 0.24);
      noise('bandpass', 1400, 480, 0.06, 0.16);
    },
    playKick() {
      tone('sine', 165, 42, 0.15, 0.32);
      tone('sawtooth', 120, 48, 0.11, 0.12);
      noise('bandpass', 950, 260, 0.12, 0.22);
    },
    playBlock() {
      tone('triangle', 1280, 760, 0.075, 0.18);
      tone('square', 1840, 1120, 0.05, 0.09);
      noise('highpass', 2400, 1400, 0.045, 0.11);
    },
    playProjectile(isFrost) {
      if (isFrost) {
        tone('sine', 960, 420, 0.19, 0.16);
        tone('triangle', 1440, 640, 0.14, 0.10, 0.02);
        noise('highpass', 2800, 1100, 0.17, 0.12);
      } else {
        tone('sawtooth', 360, 110, 0.19, 0.16);
        noise('bandpass', 1200, 320, 0.20, 0.20);
      }
    },
    playClash() {
      tone('sawtooth', 520, 140, 0.18, 0.18);
      tone('triangle', 980, 340, 0.14, 0.14);
      noise('bandpass', 1800, 380, 0.18, 0.20);
    },
    playRoundStart() {
      // Resonant taiko drum + crisp wooden clack
      tone('sine', 130, 54, 0.32, 0.34);
      tone('triangle', 210, 72, 0.18, 0.16);
      noise('bandpass', 1600, 900, 0.05, 0.14, 0.08);
    },
    playKo() {
      // Deep gong / dojo bell with metallic overtones
      tone('sine', 290, 268, 0.95, 0.26);
      tone('triangle', 587, 560, 0.72, 0.15);
      tone('sine', 880, 845, 0.55, 0.09);
      tone('sine', 110, 42, 0.38, 0.28);
      noise('lowpass', 720, 140, 0.30, 0.20);
    },
    playWin() {
      const notes = [392, 440, 523.25, 659.25, 783.99];
      for (let i = 0; i < notes.length; i += 1) {
        tone('triangle', notes[i], notes[i] * 1.005, 0.24, 0.16, i * 0.095);
        tone('sine', notes[i] * 0.5, notes[i] * 0.5, 0.28, 0.10, i * 0.095);
      }
    },
  };
}
