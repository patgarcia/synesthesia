// Color in, sound out.
//   hue        which note
//   lightness  which octave
//   intensity  how loud and how bright the tone is (grays are barely a breath)
//   position   left ear or right ear

export const TUNES = ["In tune", "Every hue"];
export const VOICES = ["Glass", "Strings", "Pipes"];
const NAMES = ["A", "B♭", "B", "C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭"];
const SCALE = [0, 3, 5, 7, 10];

export const toHSL = (r, g, b) => {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), c = max - min;
  let h = 0;
  if (c) h = max === r ? ((g - b) / c + 6) % 6 : max === g ? (b - r) / c + 2 : (r - g) / c + 4;
  return [h * 60, c, (max + min) / 2];
};

/** Ten notes span the color wheel; `step` says which, from 0 to 1. */
export const noteOf = (r, g, b, tune = 0) => {
  const [h, c, l] = toHSL(r, g, b);
  const octave = Math.min(2, Math.floor(l * 3.1)), gray = c < 0.07;
  let semis;
  if (tune) semis = (h / 360) * 24;
  else { const i = gray ? 0 : Math.min(9, Math.floor(h / 36)); semis = SCALE[i % 5] + 12 * Math.floor(i / 5); }
  if (gray && tune) semis = l * 12;
  semis += octave * 12;
  const near = Math.round(semis);
  return {
    freq: 110 * 2 ** (semis / 12), step: h / 360, gray, loud: gray ? 0.16 : 0.3 + 0.7 * Math.min(1, c * 1.5), bright: c,
    name: NAMES[near % 12] + (2 + Math.floor((near + 9) / 12)), key: tune ? Math.round(semis * 3) : near,
  };
};

export class Sound {
  ctx = null; voice = 0; live = 0;

  start() {
    if (!this.ctx) {
      const c = (this.ctx = new (window.AudioContext || window.webkitAudioContext)());
      const squash = c.createDynamicsCompressor(); squash.threshold.value = -18; squash.ratio.value = 5;
      this.out = c.createGain(); this.out.gain.value = 0.55;
      // A big stone room, made of fading noise
      const room = c.createConvolver(), n = c.sampleRate * 3.4, ir = c.createBuffer(2, n, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let low = 0; for (let i = 0; i < n; i++) { low += ((Math.random() * 2 - 1) - low) * (0.55 - 0.45 * (i / n)); d[i] = low * (1 - i / n) ** 3.2; } }
      room.buffer = ir;
      const wet = c.createGain(); wet.gain.value = 0.55;
      this.out.connect(squash); this.out.connect(room); room.connect(wet); wet.connect(squash); squash.connect(c.destination);
      const noise = c.createBuffer(1, c.sampleRate, c.sampleRate), nd = noise.getChannelData(0);
      for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
      this.noise = noise;
    }
    // Not awaited: until the browser is happy this never settles
    if (this.ctx.state !== "running") this.ctx.resume();
  }
  get on() { return this.ctx?.state === "running"; }

  play({ freq, loud, bright }, pan = 0, gain = 1) {
    if (!this.on || this.live > 44) return;
    const c = this.ctx, t = c.currentTime + 0.005, g = c.createGain(), p = c.createStereoPanner();
    p.pan.value = Math.max(-0.85, Math.min(0.85, pan)); g.connect(p); p.connect(this.out);
    // Ears hear low notes as quieter
    const v = loud * gain * 0.24 * Math.min(1.5, (330 / freq) ** 0.35);
    const osc = (type, f, amp, dies, detune = 0, to = g) => {
      const o = c.createOscillator(), a = c.createGain(); o.type = type; o.frequency.value = f; o.detune.value = detune;
      a.gain.setValueAtTime(amp, t); if (dies) a.gain.exponentialRampToValueAtTime(0.0005, t + dies);
      o.connect(a); a.connect(to); o.start(t); o.stop(t + 3); return o;
    };
    let rise = 0.006, len = 2.4, last;
    if (this.voice === 1) {
      rise = 0.09; len = 1.9;
      const f = c.createBiquadFilter(); f.type = "lowpass"; f.Q.value = 0.8;
      f.frequency.setValueAtTime(freq * 1.4, t); f.frequency.linearRampToValueAtTime(freq * (2 + bright * 6), t + 0.25); f.frequency.exponentialRampToValueAtTime(freq * 1.2, t + len);
      f.connect(g);
      last = osc("sawtooth", freq, 0.33, 0, -7, f); osc("sawtooth", freq, 0.33, 0, 7, f); osc("triangle", freq / 2, 0.3, 0, 0, f);
    } else if (this.voice === 2) {
      rise = 0.05; len = 1.5;
      last = osc("sine", freq, 0.8); osc("triangle", freq * 2, 0.12 + bright * 0.2); osc("sine", freq * 3, 0.1 * bright);
      const n = c.createBufferSource(), f = c.createBiquadFilter(), a = c.createGain(); n.buffer = this.noise; f.type = "bandpass"; f.frequency.value = freq * 2; f.Q.value = 6;
      a.gain.setValueAtTime(0.5, t); a.gain.exponentialRampToValueAtTime(0.02, t + 0.25); n.connect(f); f.connect(a); a.connect(g); n.start(t); n.stop(t + 1);
    } else {
      last = osc("sine", freq, 0.85); osc("sine", freq * 2.004, 0.22, 1.2); osc("sine", freq * 2.76, 0.12 + bright * 0.25, 0.5); osc("sine", freq * 5.4, bright * 0.16, 0.22);
    }
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + rise); g.gain.exponentialRampToValueAtTime(0.0004, t + len);
    this.live++;
    last.onended = () => { this.live--; g.disconnect(); p.disconnect(); };
  }
}
