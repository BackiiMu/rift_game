// The blood pact. Four fifths of the life he has left goes into the mark, and for a while every blow carries what he gave:
// the more it took, the harder he hits, and part of what he takes from them comes back to him. It can't kill him; it can
// leave him with very little.
import { Rng, hex, mix, clamp, lerp, smooth, ease, noise2, rand, TAU, WHITE } from "./core/index.js";
import { BODY } from "./core/rig.js";

export const LIFE = 1000, PRICE = 0.8, LAST = 10, REST = 4, GAIN = 1.5, DRINK = 0.1;
const C = ["#12030a", "#3a0612", "#7a0c1e", "#c41a30", "#ff4a52", "#ffc0b8"].map(hex), INK = hex("#0b0a14"), HUSH = 0.42;
export class Curse {
  constructor(stage) { this.s = stage; this.R = new Rng(91); Object.assign(this, { hp: LIFE, lag: LIFE, left: 0, rest: 0, t: 0, since: 99, paid: 0, k: 0, hush: 0, sips: [], motes: [], cuts: [], gains: [], beat: 0, calm: 9, sum: 0, sumT: 0 }); }
  get on() { return this.left > 0; }
  /** What every blow is multiplied by. */
  get might() { return this.on ? 1 + (this.paid / LIFE) * GAIN : 1; }
  get ready() { return !this.on && this.rest <= 0; }
  /** 0..1: how much is left of the pact, or how far it is from being ready again. */
  get dial() { return this.on ? this.left / LAST : this.rest > 0 ? 1 - this.rest / REST : 1; }
  cast() {
    const m = this.s.move; if (!this.ready || (m === this.s.big && this.s.big.act)) return false;
    this.paid = this.hp * PRICE; this.hp -= this.paid; this.left = LAST; this.since = 0; this.hush = HUSH; this.calm = 0; this.s.foes.jolt(5, 0.4);
    for (let i = 0; i < 90; i++) { const g = this.R.range(0, TAU), v = this.R.range(30, 150); this.motes.push({ x: m.x + this.R.range(-6, 6), y: m.y - this.R.range(4, 36), vx: Math.cos(g) * v, vy: Math.sin(g) * v - 40, t: -this.R.range(0, 0.12), T: this.R.range(0.5, 1), pull: true, s: this.R.next() > 0.6 ? 2 : 1 }); }
    return true;
  }
  /** d of damage has been done to g. */
  drink(g, d, dir) {
    if (!this.on) return; const heal = d * DRINK, y = g.ly - (g.kind === "statue" ? 46 : 27); if (heal < 0.3) return;
    this.sips.push({ x: g.x, y, vx: this.R.range(-90, 90) + dir * 40, vy: this.R.range(-170, -50), t: 0, heal, big: d > 90 }); if (this.sips.length > 40) { const o = this.sips.shift(); this.take(o.heal); }
    if (d > 14) { const a = this.R.range(-0.9, 0.9), L = clamp(12 + d * 0.13, 14, 40); this.cuts.push({ x: g.x + this.R.range(-5, 5), y: y + this.R.range(-10, 10), a, L, t: 0 }); if (this.cuts.length > 14) this.cuts.shift(); }
  }
  take(h) { this.hp = Math.min(LIFE, this.hp + h); this.sum += h; this.sumT = 0.16; this.beat = Math.max(this.beat, 0.5); }
  update(dt) {
    const m = this.s.move, R = this.R; this.t += dt; this.since += dt; this.lag += (this.hp - this.lag) * (1 - Math.exp(-(this.hp < this.lag ? 3.4 : 14) * dt)); this.beat = Math.max(0, this.beat - dt * 3); this.calm += dt;
    if (this.hush > 0) this.hush -= dt; else if (this.left > 0 && (this.left -= dt) <= 0) { this.left = 0; this.rest = REST; this.since = 99; this.calm = 0; for (let i = 0; i < 34; i++) this.motes.push({ x: m.x + R.range(-8, 8), y: m.y - R.range(2, 38), vx: R.range(-70, 70), vy: R.range(-90, -10), t: 0, T: R.range(0.3, 0.7), s: 1 }); } else if (this.rest > 0) this.rest -= dt;
    this.k += ((this.on ? 1 : 0) - this.k) * (1 - Math.exp(-(this.on ? 5 : 7) * dt));
    if (!this.on && this.calm > 2.5) this.hp = Math.min(LIFE, this.hp + LIFE * 0.16 * dt); // in the yard he mends by himself
    if (this.on && R.chance(dt * 26)) this.motes.push({ x: m.x + R.range(-10, 10), y: m.y - R.range(0, 30), vx: R.range(-8, 8), vy: R.range(-54, -20), t: 0, T: R.range(0.5, 0.95), s: R.next() > 0.7 ? 2 : 1 });
    for (const o of this.motes) { o.t += dt; if (o.t < 0) continue; if (o.pull) { const dx = m.x - o.x, dy = m.y - 58 - o.y, u = clamp(o.t / o.T); o.vx += dx * 34 * u * dt; o.vy += dy * 34 * u * dt; o.vx *= 1 - 3 * dt; o.vy *= 1 - 3 * dt; } o.x += o.vx * dt; o.y += o.vy * dt; } this.motes = this.motes.filter((o) => o.t < o.T);
    for (const o of this.sips) { o.t += dt; const dx = m.x - o.x, dy = m.y - 24 - o.y, d = Math.hypot(dx, dy) || 1, v = 160 + o.t * 900, k = clamp(o.t * 5); o.vx = lerp(o.vx, (dx / d) * v, k * 0.2 + 0.02); o.vy = lerp(o.vy, (dy / d) * v, k * 0.2 + 0.02); o.px = o.x; o.py = o.y; o.x += o.vx * dt; o.y += o.vy * dt; if (d < 9 || o.t > 1.1) { o.done = true; this.take(o.heal); } } this.sips = this.sips.filter((o) => !o.done);
    if (this.sumT > 0 && (this.sumT -= dt) <= 0) { if (this.sum >= 1) this.gains.push({ x: m.x + R.range(-6, 6), y: m.y - 46, s: "+" + Math.round(this.sum), t: 0 }); this.sum = 0; if (this.gains.length > 6) this.gains.shift(); }
    for (const g of this.gains) { g.t += dt; g.y -= 22 * dt; } this.gains = this.gains.filter((g) => g.t < 0.7); for (const c of this.cuts) c.t += dt; this.cuts = this.cuts.filter((c) => c.t < 0.2);
  }

  // ---- drawing
  drawBack(p, area) { // the mark on the floor, and the dark
    const [x0, y0, w, h] = area, m = this.s.move, k = this.k; if (k < 0.02) return; const dim = 0.3 * k + (this.hush > 0 ? 0.45 : 0);
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) p.blend(x, y, C[0], dim);
    const r = 34 * ease.outBack(clamp(this.since / 0.3)) * k, X = Math.round(m.x), sy = 0.2; if (r < 2) return;
    for (const [q, step, c] of [[1, 0.02, 3], [0.8, 0.03, 2]]) for (let g = 0; g < TAU; g += step) p.px(X + Math.cos(g) * r * q, 4 + Math.sin(g) * r * q * sy, C[c]);
    for (let i = 0; i < 5; i++) { const a = this.t * 0.7 + (i * TAU) / 5, b = a + (2 * TAU) / 5; p.line(X + Math.cos(a) * r * 0.8, 4 + Math.sin(a) * r * 0.8 * sy, X + Math.cos(b) * r * 0.8, 4 + Math.sin(b) * r * 0.8 * sy, C[3], 0.9); }
    p.glow(X, 4, 34, C[3], 0.28 * k);
  }
  /** The mark on his body: only the pixels of the body itself are touched. */
  brand(p) {
    const k = this.k; if (k < 0.03) return; const f = p.frame, m = this.s.move, X = Math.round(m.x) - f.ox, Y = Math.round(m.y) - f.oy, F = m.face, grow = this.on ? smooth(0, 0.55, this.since) : k, hot = 0.5 + 0.5 * Math.sin(this.t * 7) + this.beat;
    for (let y = Math.max(0, Y - 60); y < Math.min(f.h, Y + 3); y++) for (let x = Math.max(0, X - 26); x < Math.min(f.w, X + 27); x++) {
      const i = y * f.w + x, c = f.color[i]; if (!BODY.has(c)) continue; const u = (x - X) * F, v = Y - y, n = Math.min(Math.abs(noise2(u * 0.3 + 5, v * 0.2, 4) - 0.5), Math.abs(noise2(u * 0.24 + 40, v * 0.34, 9) - 0.5) * 1.3), reach = grow * 1.25 - Math.hypot(u, v - 22) / 38;
      if (reach < 0) continue; f.color[i] = n < 0.045 + 0.02 * hot ? C[hot > 0.7 ? 4 : 3] : n < 0.095 ? C[2] : mix(c, C[0], (reach < 0.1 ? 0.5 : 0.78) * k);
    }
  }
  draw(p) {
    const m = this.s.move, k = this.k, X = m.x, Y = m.y;
    for (const o of this.motes) if (o.t >= 0) { const a = 1 - o.t / o.T; for (let i = 0; i < o.s; i++) p.dot(o.x, o.y - i, C[a > 0.6 ? 4 : a > 0.3 ? 3 : 2], a * 1.4); }
    if (k > 0.05) { // a crown of what he gave, turning over his head, going out as the pact does
      const n = 9, live = Math.ceil(n * clamp(this.left / LAST)), r = 11 * ease.outBack(clamp((this.since - 0.15) / 0.3)), cy = Y - 50 + Math.sin(this.t * 3); for (let i = 0; i < n; i++) { const a = (i / n) * TAU + this.t * 1.8, x = X + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.3; if (i < live) { for (let d = 0; d < 5; d++) p.px(x, y - d, C[d > 3 ? 5 : d > 1 ? 4 : 3]); p.px(x - 1, y, C[3]); p.px(x + 1, y, C[3]); } else p.px(x, y, C[1]); } p.glow(X, cy, 20, C[3], 0.5 * k); p.glow(X, Y - 20, 30 + 10 * this.beat, C[3], 0.07 + 0.22 * this.beat);
    }
    for (const o of this.sips) { const s = o.big ? 2.4 : 1.5, vx = (o.x - (o.px ?? o.x)) * 7, vy = (o.y - (o.py ?? o.y)) * 7; p.line(o.x - vx, o.y - vy, o.x, o.y, (u) => C[u > 0.6 ? 4 : u > 0.25 ? 3 : 2]); for (let y = -s; y <= s; y += 0.5) for (let x = -s; x <= s; x += 0.5) if (x * x + y * y <= s * s) p.px(o.x + x, o.y + y, x + y < -s * 0.4 ? C[5] : C[4]); p.glow(o.x, o.y, 9, C[3], 0.6); }
    for (const c of this.cuts) { const u = c.t / 0.2, L = c.L * ease.outCubic(clamp(u * 3)), co = Math.cos(c.a), s = Math.sin(c.a); for (let d = -L; d <= L; d += 0.5) { const w = 2 * (1 - Math.abs(d) / L) * (1 - u); for (let e = -w; e <= w; e += 0.5) p.dot(c.x + co * d - s * e, c.y + s * d + co * e, Math.abs(e) < w * 0.4 && u < 0.5 ? WHITE : C[4 - Math.round(u * 2)], 1.4 - u); } }
    for (const g of this.gains) p.text(g.s, Math.round(g.x - g.s.length * 2), Math.round(g.y), hex("#ff8a94"), { font: "mini", a: 1.3 - g.t / 0.7, outline: INK });
    if (this.on && this.since < 0.5) { const u = this.since / 0.5, r = 90 * ease.outCubic(u), w = 5 * (1 - u); for (let g = 0; g < TAU; g += 0.5 / Math.max(6, r)) for (let e = 0; e < w; e += 0.6) { const y = Y - 22 + Math.sin(g) * (r - e); if (y < 2) p.dot(X + Math.cos(g) * (r - e), y, C[e < 1.5 ? 5 : 3], 1.3 - u); } p.glow(X, Y - 22, 90, C[3], (1 - u) ** 2); }
  }
  // red at the edges, with his heart
  edge(p) {
    const k = this.k; if (k < 0.03) return; const f = p.frame, b = 0.72 + 0.28 * Math.max(0, Math.sin(this.t * 5.4)) ** 3, low = 1 - this.hp / LIFE;
    for (let y = 0, i = 0; y < f.h; y++) for (let x = 0; x < f.w; x++, i++) { const u = Math.abs(x / f.w - 0.5) * 2, v = Math.abs(y / f.h - 0.5) * 2, d = Math.max(u ** 4, v ** 5) * k * b * (0.2 + 0.45 * low); if (d < 0.03) continue; const l = f.light[i], r = Math.min(255, (l & 255) + 170 * d); f.light[i] = (255 << 24) | (l & 0xff0000) | (l & 0xff00) | r; }
  }
  /** His life, and what the pact is worth. (x, y): top left. */
  bar(p, x, y) {
    const w = p.frame.w < 260 ? 54 : 76, a = clamp(this.hp / LIFE), g = clamp(this.lag / LIFE); p.rect(x - 1, y - 1, w + 2, 6, INK); p.rect(x, y, w, 4, hex("#2c1424")); p.rect(x, y, w * g, 4, this.lag > this.hp ? hex("#fff1c8") : C[4]); p.rect(x, y, w * a, 4, this.on ? C[3] : hex("#d8404e")); p.rect(x, y, w * a, 1, this.on ? C[5] : hex("#ff9a94"));
    p.text(String(Math.round(this.hp)), x + w + 4, y - 1, hex("#fff1e2"), { font: "mini", outline: INK }); if (this.on) { const s = "x" + this.might.toFixed(1); p.text(s, x + w + 4, y + 6, C[4], { font: "mini", outline: INK }); p.rect(x, y + 6, w, 1, C[1]); p.rect(x, y + 6, w * (this.left / LAST), 1, C[4]); }
  }
}
