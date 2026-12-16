/** Small original tones. No samples. */

let ctx = null;
let muted = false;
let unlocked = false;

export function unlockAudio() {
  unlocked = true;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;
  if (!ctx) ctx = new AudioCtx();
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
}

function context() {
  if (muted || !unlocked) return null;
  if (!ctx || ctx.state !== "running") return null;
  return ctx;
}

function envGain(c, gain, dur, t0) {
  const g = c.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  g.connect(c.destination);
  return g;
}

function tone({ freq, dur = 0.12, type = "square", gain = 0.04, slide = 0 }) {
  const c = context();
  if (!c) return;
  const t0 = c.currentTime;
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slide > 0) o.frequency.exponentialRampToValueAtTime(slide, t0 + dur);
  o.connect(envGain(c, gain, dur, t0));
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

function noise({ dur = 0.12, gain = 0.08, freq = 400, q = 0.7, type = "bandpass" }) {
  const c = context();
  if (!c) return;
  const t0 = c.currentTime;
  const length = Math.max(1, Math.floor(c.sampleRate * dur));
  const buffer = c.createBuffer(1, length, c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buffer;
  const filter = c.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  filter.Q.value = q;
  src.connect(filter);
  filter.connect(envGain(c, gain, dur, t0));
  src.start(t0);
}

export function setMute(value) {
  muted = Boolean(value);
  return muted;
}

export function isMuted() {
  return muted;
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

export const sfx = {
  click() {
    tone({ freq: 210, dur: 0.04, type: "square", gain: 0.025 });
  },
  stamp() {
    tone({ freq: 160, dur: 0.07, type: "triangle", gain: 0.04, slide: 90 });
  },
  draw() {
    tone({ freq: 520, dur: 0.09, type: "square", gain: 0.04 });
    tone({ freq: 780, dur: 0.12, type: "square", gain: 0.03 });
  },
  shot() {
    noise({ dur: 0.14, gain: 0.18, freq: 180, q: 0.45, type: "lowpass" });
    tone({ freq: 140, dur: 0.08, type: "triangle", gain: 0.05, slide: 60 });
  },
  foul() {
    tone({ freq: 180, dur: 0.28, type: "sawtooth", gain: 0.03, slide: 70 });
  },
  blade() {
    noise({ dur: 0.1, gain: 0.07, freq: 1400, q: 0.8 });
  },
  jab() {
    tone({ freq: 110, dur: 0.06, type: "sine", gain: 0.06, slide: 70 });
    noise({ dur: 0.05, gain: 0.05, freq: 300, q: 0.6 });
  },
  kick() {
    tone({ freq: 80, dur: 0.1, type: "sine", gain: 0.07, slide: 50 });
    noise({ dur: 0.08, gain: 0.06, freq: 220, q: 0.5 });
  },
  hit() {
    noise({ dur: 0.09, gain: 0.1, freq: 240, q: 0.5 });
    tone({ freq: 90, dur: 0.1, type: "triangle", gain: 0.05, slide: 50 });
  },
  parry() {
    tone({ freq: 640, dur: 0.07, type: "square", gain: 0.04 });
    tone({ freq: 420, dur: 0.09, type: "triangle", gain: 0.03 });
  },
  break() {
    tone({ freq: 200, dur: 0.16, type: "sawtooth", gain: 0.04, slide: 80 });
  },
  ko() {
    tone({ freq: 220, dur: 0.3, type: "triangle", gain: 0.05, slide: 70 });
  },
};
