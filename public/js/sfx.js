// Efectos de sonido sintetizados con Web Audio (sin archivos ni internet).
let ctx = null;
let muted = localStorage.getItem('mlan.muted') === '1';

function ac() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, { type = 'sine', vol = 0.15, at = 0, slide = 0 } = {}) {
  if (muted) return;
  const c = ac();
  const t = c.currentTime + at;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur, { vol = 0.2, at = 0, freq = 2000 } = {}) {
  if (muted) return;
  const c = ac();
  const t = c.currentTime + at;
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  const g = c.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(c.destination);
  src.start(t);
}

export const sfx = {
  unlock() { if (!muted) ac(); },
  get muted() { return muted; },
  toggle() { muted = !muted; localStorage.setItem('mlan.muted', muted ? '1' : '0'); return muted; },
  dice() { for (let k = 0; k < 7; k++) noise(0.06, { at: k * 0.11 + Math.random() * 0.04, vol: 0.35 - k * 0.04, freq: 1800 + Math.random() * 1500 }); },
  hop() { tone(520 + Math.random() * 80, 0.07, { type: 'triangle', vol: 0.06 }); },
  coin() { tone(988, 0.08, { type: 'square', vol: 0.05 }); tone(1319, 0.25, { type: 'square', vol: 0.05, at: 0.08 }); },
  pay() { tone(440, 0.12, { type: 'triangle', vol: 0.09, slide: 0.7 }); tone(330, 0.18, { type: 'triangle', vol: 0.08, at: 0.1, slide: 0.7 }); },
  buy() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, { type: 'triangle', vol: 0.1, at: i * 0.07 })); },
  card() { noise(0.25, { vol: 0.15, freq: 4000 }); tone(660, 0.2, { vol: 0.06, at: 0.2 }); },
  jail() { tone(196, 0.35, { type: 'sawtooth', vol: 0.07 }); tone(185, 0.45, { type: 'sawtooth', vol: 0.07, at: 0.3 }); },
  turn() { tone(784, 0.12, { vol: 0.08 }); tone(1175, 0.2, { vol: 0.07, at: 0.1 }); },
  error() { tone(160, 0.2, { type: 'square', vol: 0.05 }); },
  win() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.25, { type: 'triangle', vol: 0.1, at: i * 0.13 })); },
};
