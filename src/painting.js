// The painting is a sheet of small tiles, each holding its own piece of the picture.
// At rest they are seamless. A note sends a ring through them; "unmix" sorts them by sound.

import { toHSL } from "./sound";

const RINGS = 20;
const VERT = `#version 300 es
precision highp float;
layout(location=0) in vec2 aCorner;
layout(location=1) in float aSorted;
layout(location=2) in vec2 aRand;
uniform ivec2 uGrid; uniform float uAspect, uMix, uIn, uTime, uSweep, uCalm; uniform vec2 uView, uOff, uLean;
uniform vec4 uRing[${RINGS}]; uniform vec3 uTint[${RINGS}];
out vec2 vUv; out vec2 vIn; out float vLift; out vec3 vGlow; out float vShade;
vec2 place(int i) { return ((vec2(i % uGrid.x, i / uGrid.x) + .5) / vec2(uGrid) - .5) * vec2(uAspect, -1.); }
void main() {
  int id = gl_InstanceID;
  vec2 cell = vec2(id % uGrid.x, id / uGrid.x);
  vec2 a = place(id), b = place(int(aSorted));
  float k = clamp(uMix * 1.7 - aRand.x * .7, 0., 1.); k = k * k * (3. - 2. * k);
  vec2 p = mix(a, b, k);
  float arc = sin(3.14159 * k);
  float z = arc * (.1 + .5 * aRand.y);
  p += vec2(-(b - a).y, (b - a).x) * arc * .22;
  float late = aRand.x * .5 + length(a) * .3;
  float e = clamp(uIn * 1.8 - late, 0., 1.); e = 1. - pow(1. - e, 3.);
  float spin = arc * (aRand.y - .5) * 5. + (1. - e) * (aRand.y - .5) * 12.;
  p += (1. - e) * (normalize(a + .001) * (.4 + aRand.y * 1.1) + (aRand - .5) * .8);
  z += (1. - e) * (aRand.x * 1.4 - .2);

  float lift = 0., shade = 0.; vec3 glow = vec3(0.);
  for (int i = 0; i < ${RINGS}; i++) {
    float age = uTime - uRing[i].z; if (age > 3.2 || uRing[i].w <= 0.) continue;
    vec2 d = p - uRing[i].xy; float r = length(d), front = age * .62, wide = .035 + age * .05;
    float w = exp(-pow((r - front) / wide, 2.)) * uRing[i].w * exp(-age * 1.5) * smoothstep(0., .06, age + .03);
    float touch = exp(-r * r * 260.) * uRing[i].w * exp(-age * 5.);
    lift += w + touch * 1.3;
    shade += w * dot(d / (r + .001), vec2(-.55, .83)) * sign(r - front);
    glow += uTint[i] * (w * .75 + touch * .9);
  }
  float s = exp(-pow((p.x - uSweep) / .018, 2.)); lift += s * .22; glow += s * .13;
  lift *= uCalm;
  z += lift * .2 * (.7 + .6 * aRand.y);
  float size = e * (1.012 - min(.42, lift * .55) - arc * .25);
  spin += lift * (aRand.x - .5) * 1.3;
  vec2 c = (aCorner - .5) * size / vec2(uGrid) * vec2(uAspect, 1.);
  c = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * c;
  p += c;
  z += dot(p, uLean);
  float w = 1. - z * .42;
  gl_Position = vec4(p * uView + uOff * w, -z * .3 * w, w);
  vUv = (cell + vec2(aCorner.x, 1. - aCorner.y)) / vec2(uGrid);
  vIn = aCorner - .5; vLift = max(lift, arc + (1. - e)); vGlow = glow; vShade = shade * uCalm;
}`;
const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uArt; in vec2 vUv; in vec2 vIn; in float vLift; in vec3 vGlow; in float vShade; out vec4 o;
void main() {
  // Lifted tiles round off into dabs of paint
  float r = mix(.72, .5, clamp(vLift * 2.5, 0., 1.)); if (length(vIn) > r) discard;
  vec3 c = texture(uArt, vUv).rgb;
  c *= 1. + clamp(vShade * 1.1, -.55, .8);
  c += vGlow * (.35 + .65 * c);
  o = vec4(c, 1.);
}`;
const WALL_V = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., .999, 1.); }`;
const WALL_F = `#version 300 es
precision highp float;
uniform vec2 uSize, uView, uOff; uniform vec3 uWall; uniform float uTime, uAspect, uIn; uniform vec4 uRing[${RINGS}]; uniform vec3 uTint[${RINGS}]; out vec4 o;
void main() {
  vec2 p = (gl_FragCoord.xy / uSize * 2. - 1. - uOff) / uView;
  vec2 q = max(abs(p + vec2(0., .03)) - vec2(uAspect, 1.) * .5, 0.);
  vec3 c = uWall * (1.25 - .5 * smoothstep(0., 1.3, length(p - vec2(0., .5))));
  c *= 1. - .5 * exp(-length(q) * 16.) * uIn;
  for (int i = 0; i < ${RINGS}; i++) { float age = uTime - uRing[i].z; if (age > 3.2) continue; c += uTint[i] * uRing[i].w * .16 * exp(-age * 1.9) * exp(-dot(p - uRing[i].xy, p - uRing[i].xy) * 1.6); }
  float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  o = vec4(c + (n - .5) / 170., 1.);
}`;

export class Painting {
  aspect = 1.3; mix = 0; mixTo = 0; in = 0; inTo = 1; sweep = -9; wall = [0.05, 0.08, 0.11];
  cols = 1; rows = 1; box = null; lean = [0, 0]; leanTo = [0, 0];
  rings = new Float32Array(RINGS * 4).fill(-99); tints = new Float32Array(RINGS * 3); next = 0;

  constructor(canvas, calm) {
    this.canvas = canvas; this.calm = calm;
    const gl = (this.gl = canvas.getContext("webgl2", { antialias: true, powerPreference: "high-performance" }));
    if (!gl) throw new Error("no webgl");
    this.setup();
    canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
    canvas.addEventListener("webglcontextrestored", () => { this.setup(); if (this.source) this.show(this.source, { keep: true }); });
    this.sampler = document.createElement("canvas"); this.pen = this.sampler.getContext("2d", { willReadFrequently: true });
    this.t0 = this.was = performance.now();
    requestAnimationFrame(this.frame);
  }

  setup() {
    const gl = this.gl;
    const make = (v, f) => {
      const p = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
      gl.linkProgram(p);
      const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const name = gl.getActiveUniform(p, i).name.replace("[0]", ""); u[name] = gl.getUniformLocation(p, name); }
      return { p, u };
    };
    this.tiles = make(VERT, FRAG); this.back = make(WALL_V, WALL_F);
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.sortBuf = gl.createBuffer(); this.randBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.sortBuf); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(1, 1);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.randBuf); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(2, 1);
    this.empty = gl.createVertexArray(); this.tex = gl.createTexture();
    gl.enable(gl.DEPTH_TEST);
  }

  upload(source) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, source);
    const still = !source.videoWidth;
    if (still) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, still ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  sample() {
    this.pen.drawImage(this.source, 0, 0, this.cols, this.rows);
    this.colors = this.pen.getImageData(0, 0, this.cols, this.rows).data;
  }

  /** Swaps in a sharper copy of the picture that is already up. */
  sharpen(bitmap) { this.upload(bitmap); this.source = bitmap; }

  async show(source, { keep } = {}) {
    if (!keep && this.source && !this.calm) { this.inTo = 0; await new Promise((r) => setTimeout(r, 620)); }
    const w = source.videoWidth || source.naturalWidth || source.width, h = source.videoHeight || source.naturalHeight || source.height;
    this.source = source; this.video = !!source.videoWidth; this.aspect = w / h;
    const N = innerWidth < 700 ? 9000 : 21000;
    this.rows = Math.max(8, Math.round(Math.sqrt(N / this.aspect))); this.cols = Math.max(8, Math.round(this.rows * this.aspect));
    this.sampler.width = this.cols; this.sampler.height = this.rows;
    this.upload(source); this.sample(); this.sort();
    const n = this.cols * this.rows, rand = new Float32Array(n * 2), gl = this.gl;
    for (let i = 0; i < rand.length; i++) rand[i] = Math.random();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.randBuf); gl.bufferData(gl.ARRAY_BUFFER, rand, gl.STATIC_DRAW);
    if (!keep) { this.in = this.calm ? 1 : 0; this.mix = this.mixTo = 0; }
    this.inTo = 1;
  }

  // Left to right by note, bottom to top by octave. Grays, which have no note, stand at the left.
  sort() {
    const { cols, rows, colors } = this, n = cols * rows, hue = new Float32Array(n), light = new Float32Array(n);
    let R = 0, G = 0, B = 0;
    for (let i = 0; i < n; i++) {
      const r = colors[i * 4], g = colors[i * 4 + 1], b = colors[i * 4 + 2], [h, c, l] = toHSL(r, g, b);
      hue[i] = c < 0.07 ? -1 + l * 0.5 : h; light[i] = l; R += r; G += g; B += b;
    }
    const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => hue[a] - hue[b]);
    this.cellOf = new Float32Array(n); this.tileAt = new Uint32Array(n);
    for (let x = 0; x < cols; x++) {
      const col = order.slice(x * rows, (x + 1) * rows).sort((a, b) => light[b] - light[a]);
      col.forEach((tile, y) => { const cell = y * cols + x; this.cellOf[tile] = cell; this.tileAt[cell] = tile; });
    }
    const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.sortBuf); gl.bufferData(gl.ARRAY_BUFFER, this.cellOf, gl.STATIC_DRAW);
    const m = Math.max(R, G, B, 1); this.wallTo = [R, G, B].map((v) => 0.045 + 0.13 * (v / m) ** 2.4);
  }

  get whole() { return this.mixTo < 0.5; }

  /** Screen position to a point on the picture, or null when it is off the edge. */
  hit(x, y) {
    if (!this.box || !this.colors || this.in < 0.6) return null;
    const { cx, cy, h } = this.box, px = (x - cx) / h, py = (cy - y) / h;
    const u = px / this.aspect + 0.5, v = 0.5 - py;
    return u < 0 || v < 0 || u >= 1 || v >= 1 ? null : this.at(u, v);
  }
  at(u, v) {
    const cell = Math.floor(v * this.rows) * this.cols + Math.floor(u * this.cols), tile = this.whole ? cell : this.tileAt[cell];
    return { u, v, x: (u - 0.5) * this.aspect, y: 0.5 - v, rgb: [this.colors[tile * 4], this.colors[tile * 4 + 1], this.colors[tile * 4 + 2]] };
  }

  ring({ x, y, rgb }, strength) {
    const i = this.next++ % RINGS, m = Math.max(...rgb, 40);
    this.rings.set([x, y, (performance.now() - this.t0) / 1000, strength], i * 4);
    this.tints.set(rgb.map((c) => c / m), i * 3);
  }

  frame = (now) => {
    requestAnimationFrame(this.frame);
    if (document.hidden) { this.was = now; return; }
    const dt = Math.min(0.05, (now - this.was) / 1000), gl = this.gl; this.was = now;
    const dpr = Math.min(devicePixelRatio || 1, 2), W = this.canvas.clientWidth, H = this.canvas.clientHeight;
    if (this.canvas.width !== Math.round(W * dpr) || this.canvas.height !== Math.round(H * dpr)) { this.canvas.width = Math.round(W * dpr); this.canvas.height = Math.round(H * dpr); }
    if (!this.colors || !this.room || gl.isContextLost()) return;
    if (this.video && this.source.readyState > 1) { this.upload(this.source); if ((this.beat = (this.beat ?? 0) + 1) % 5 === 0) this.sample(); }

    const step = (v, to, rate) => (v < to ? Math.min(to, v + dt * rate) : Math.max(to, v - dt * rate)), ease = 1 - Math.exp(-dt * 5);
    this.in = this.calm ? this.inTo : step(this.in, this.inTo, this.inTo ? 0.62 : 1.7);
    this.mix = this.calm ? this.mixTo : step(this.mix, this.mixTo, 0.5);
    const { x, y, w, h } = this.room, fit = Math.min(h, w / this.aspect), want = { cx: x + w / 2, cy: y + h / 2, h: fit };
    if (!this.box) this.box = want; else for (const k in want) this.box[k] += (want[k] - this.box[k]) * (this.calm ? 1 : ease);
    this.wall = this.wall.map((c, i) => c + ((this.wallTo?.[i] ?? c) - c) * ease * 0.6);
    this.lean = this.lean.map((l, i) => l + (this.leanTo[i] - l) * ease);

    const t = (now - this.t0) / 1000, view = [(2 * this.box.h) / W, (2 * this.box.h) / H], off = [(this.box.cx / W) * 2 - 1, 1 - (this.box.cy / H) * 2];
    gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const common = (q) => { gl.useProgram(q.p); gl.uniform2fv(q.u.uView, view); gl.uniform2fv(q.u.uOff, off); gl.uniform1f(q.u.uTime, t); gl.uniform1f(q.u.uAspect, this.aspect); gl.uniform1f(q.u.uIn, this.in); gl.uniform4fv(q.u.uRing, this.rings); gl.uniform3fv(q.u.uTint, this.tints); };
    common(this.tiles); const u = this.tiles.u;
    gl.uniform2i(u.uGrid, this.cols, this.rows); gl.uniform1f(u.uMix, this.mix); gl.uniform1f(u.uSweep, this.sweep); gl.uniform1f(u.uCalm, this.calm ? 0.25 : 1); gl.uniform2fv(u.uLean, this.calm ? [0, 0] : this.lean);
    gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.bindVertexArray(this.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.cols * this.rows);
    common(this.back); gl.uniform2f(this.back.u.uSize, this.canvas.width, this.canvas.height); gl.uniform3fv(this.back.u.uWall, this.wall);
    gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

/** Every color there is, for people who want to hear the raw wheel. */
export const spectrum = () => {
  const c = document.createElement("canvas"); c.width = 1080; c.height = 675; const p = c.getContext("2d");
  for (let x = 0; x < c.width; x++) { const g = p.createLinearGradient(0, 0, 0, c.height), h = (x / c.width) * 360; g.addColorStop(0, "#fff"); g.addColorStop(0.5, `hsl(${h} 100% 50%)`); g.addColorStop(1, "#000"); p.fillStyle = g; p.fillRect(x, 0, 1, c.height); }
  return c;
};
