// Magic to throw in between blows: it never stops what his hands are doing. Fire burns on. Lightning runs from one to the
// next and stiffens each for a moment, so the next weapon can reach. Ice comes up out of the floor and holds them; hit the
// ice hard and it bursts. Fire on ice goes up in steam; lightning in ice flies out of it at everyone.
import { Rng, hex, clamp, lerp, smooth, ease, noise2, rand, TAU, WHITE } from "./core/index.js";
import { TINT } from "./foes.js";

const pal = (a) => a.map(hex);
const C = { fire: pal(["#5a1408", "#b8300c", "#f06a18", "#ffb03a", "#fff0a8"]), bolt: pal(["#1c2f7a", "#3f6ce0", "#7fc4ff", "#c8f2ff", "#ffffff"]), ice: pal(["#1f4f86", "#3f8fc0", "#7fd0ee", "#c8f2ff", "#ffffff"]), hit: pal(["#4a5470", "#7a87a3", "#b4c0d4", "#eef3fb", "#ffffff"]), steam: pal(["#6a6478", "#9a94a8", "#c4bfd0", "#e6e2ee", "#ffffff"]) };
export const ORBS = 3, AIR = 0.17;
export class Magic {
  constructor(stage) { this.s = stage; this.R = new Rng(55); this.t = 0; this.orbs = ORBS; this.gap = 0; Object.assign(this, { balls: [], bolts: [], spikes: [], booms: [], rings: [], embers: [], queue: [], runes: [] }); }
  get k() { return this.s.surge.reach; } // the surge carries it too
  up() { return this.s.targets.filter((g) => !(g.down > 0)); }
  ring(x, y, R, kind, T = 0.32) { this.rings.push({ x, y, R, kind, T, t: 0 }); }
  /** "fire" | "bolt" | "ice". Says whether it went off. */
  cast(kind, dir) {
    const m = this.s.move; if (this.gap > 0 || this.orbs < 1 || (m === this.s.big && this.s.big.act)) return false; const F = dir || m.face, x = m.x + F * 13, y = m.y - 26;
    this.orbs--; this.gap = AIR; this.runes.push({ x, y, kind, t: 0, F }); if (m.q && m.st === "idle") m.q = { ...m.q, bx: 21, by: -29, lean: 4 };
    if (kind === "fire") this.balls.push({ x, y, vx: F * 330, vy: 0, t: 0, F, r: 7 * lerp(1, this.k, 0.8) });
    else if (kind === "bolt") this.chain(x, y, F);
    else { const n = Math.round(6 * this.k), seen = new Set(); for (let i = 0; i < n; i++) this.spikes.push({ x: m.x + F * (20 + i * 17), h: (24 + i * 2.6) * lerp(1, this.k, 0.6), a: F * (0.12 + i * 0.015), t: -i * 0.032, F, seen, hit: false }); }
    return true;
  }
  strike(g, o) { this.s.foes.shove(g, o.dir, o.push ?? 1, o.lift ?? 0, o.juggle); this.s.foes.hurt(g, o); this.s.tally(1); }
  // ---- fire
  ignite(g, dir) {
    if (g.freeze > 0 || g.crack > 0) return this.steam(g);
    g.burn = g.kind === "statue" ? 8 : 4.6; g.tick = 0.4; void dir;
  }
  burst(b) {
    const r = 27 * this.k; this.booms.push({ x: b.x, y: b.y, t: 0, T: 0.45, r, kind: "fire", seed: this.R.int(1, 999) }); this.ring(b.x, b.y, r * 1.5, "fire"); this.s.foes.jolt(3, 0.18);
    for (let i = 0; i < 18; i++) this.embers.push({ x: b.x, y: b.y, vx: this.R.range(-150, 150), vy: this.R.range(-190, 40), t: 0, T: this.R.range(0.25, 0.7) });
    for (const g of this.up()) if (Math.abs(g.x - b.x) < r + 10 && b.y > g.ly - this.s.foes.top(g) - r && b.y < g.ly + r) { this.strike(g, { dmg: 58, plates: 1, push: 1.3, lift: 120, juggle: true, dir: Math.sign(g.x - b.x) || b.F, tint: TINT.fire, y: b.y }); this.ignite(g, b.F); }
    this.lamps(b.x, b.y, r + 6);
  }
  lamps(x, y, r) { for (const l of this.s.lanterns) if (l.cut < 0 && l.a > 0.9 && Math.hypot(l.x - x, l.y - y) < r) { l.cut = 0; l.an = 0.6; this.s.tally(1); } }
  steam(g) {
    g.freeze = g.crack = g.burn = 0; const x = g.x, y = g.ly - 26, r = 62 * this.k; this.s.foes.say(g, "STEAM", hex("#ffffff"), true); this.booms.push({ x, y, t: 0, T: 0.8, r, kind: "steam", seed: this.R.int(1, 999) }); this.ring(x, y, r * 1.25, "steam", 0.45); this.s.foes.jolt(5, 0.3);
    for (const e of this.up()) if (Math.abs(e.x - x) < r + 8) { const d = e === g ? 0 : Math.sign(e.x - x) || 1; this.strike(e, { dmg: 85, plates: 2, push: 3, lift: 250, dir: d || 1, tint: TINT.crit }); if (d) this.s.foes.hurl(e, d); }
  }
  // ---- lightning
  jagged(x0, y0, x1, y1, kind = 0) { const n = Math.max(3, Math.round(Math.hypot(x1 - x0, y1 - y0) / 11)); this.bolts.push({ x0, y0, x1, y1, n, t: 0, T: 0.24, seed: this.R.int(1, 9999), kind }); }
  chain(x, y, F) {
    const far = 170 * this.k, from = this.s.move.x; let g = null, bd = far; for (const e of this.up()) { const d = (e.x - from) * F, h = Math.abs(e.ly - this.s.move.y); if (d > -12 && d + h * 0.5 < bd) { bd = d + h * 0.5; g = e; } }
    if (!g) { this.jagged(x, y, x + F * 90, y + this.R.range(-14, 14)); this.lamps(x + F * 70, y, 34); return; }
    this.queue.push({ g, x, y, left: 5, seen: new Set(), at: 0, dmg: 40, first: true });
  }
  zap(q) {
    const { g, seen } = q; if (g.down > 0) return; const X = g.x, Y = g.ly - (g.kind === "statue" ? 60 : 28); seen.add(g); this.jagged(q.x, q.y, X, Y, q.first ? 1 : 0); this.s.foes.jolt(2, 0.1);
    const icy = g.freeze > 0 || g.crack > 0; this.strike(g, { dmg: q.dmg * (g.heavy && g.kind === "armour" ? 1 : 1), plates: 4.2, push: 0.2, dir: Math.sign(X - q.x) || 1, tint: TINT.bolt, y: Y });
    if (g.kind === "statue") g.charge = 5; else if (!g.heavy && !icy) { g.shock = 0.5; g.omega = 0; }
    if (icy) { g.freeze = g.crack = 0; this.s.foes.say(g, "BURST", hex("#a8ecff"), true); this.s.foes.shatter(g, 1); this.s.foes.hurt(g, { dmg: 80, plates: 3, tint: TINT.crit }); for (const e of this.up()) if (e !== g && Math.abs(e.x - X) < 230) this.queue.push({ g: e, x: X, y: Y, left: 0, seen, at: 0.05, dmg: 60 }); return; }
    if (q.left <= 0) return; const jump = (g.kind === "statue" ? 210 : 120) * this.k, next = this.up().filter((e) => !seen.has(e) && Math.hypot(e.x - X, (e.ly - g.ly) * 0.7) < jump).sort((a, b) => Math.abs(a.x - X) - Math.abs(b.x - X));
    for (const e of next.slice(0, g.kind === "statue" ? 3 : 1)) this.queue.push({ g: e, x: X, y: Y, left: g.kind === "statue" ? 0 : q.left - 1, seen, at: 0.07, dmg: q.dmg * (g.kind === "statue" ? 1.3 : 0.92) });
  }
  /** The statue, still charged, has been struck: some of it gets out. */
  spill(w) { const g = this.up().filter((e) => e !== w).sort((a, b) => Math.abs(a.x - w.x) - Math.abs(b.x - w.x))[0]; if (g && Math.abs(g.x - w.x) < 200) this.queue.push({ g, x: w.x, y: -70, left: 0, seen: new Set([w]), at: 0.03, dmg: 30 }); }
  // ---- ice
  chill(g) { if (g.burn > 0) return this.steam(g); if (g.heavy) g.crack = 6; else { g.freeze = 2.4; g.shock = 0; g.theta *= 0.4; if (g.ly < -2) g.lvy = Math.max(g.lvy, 0); } }
  update(dt, still) {
    if (still) return; this.t += dt; if (this.gap > 0) this.gap -= dt; this.orbs = Math.min(ORBS, this.orbs + dt / 1.15); const R = this.R;
    for (const b of this.balls) { b.t += dt; const foe = this.up().filter((g) => (g.x - b.x) * b.F > 0 && Math.abs(g.x - b.x) < 110).sort((a, c) => Math.abs(a.x - b.x) - Math.abs(c.x - b.x))[0], want = foe ? clamp((foe.ly - 27 - b.y) * 6, -170, 170) : 0; b.vy += (want - b.vy) * Math.min(1, 9 * dt); b.x += b.vx * dt; b.y = Math.min(-7, b.y + b.vy * dt);
      if (R.chance(dt * 90)) this.embers.push({ x: b.x - b.F * 6 + R.range(-3, 3), y: b.y + R.range(-4, 4), vx: -b.F * R.range(0, 50), vy: R.range(-40, 12), t: 0, T: R.range(0.2, 0.5) });
      const hit = this.up().some((g) => Math.abs(g.x - b.x) < b.r + (g.kind === "statue" ? 13 : 8) && b.y > g.ly - this.s.foes.top(g) && b.y < g.ly + 2) || this.s.lanterns.some((l) => l.cut < 0 && l.a > 0.9 && Math.hypot(l.x - b.x, l.y - b.y) < b.r + 8); if (hit || b.t > 0.85 || Math.abs(b.x) > 262) { b.dead = true; this.burst(b); } }
    this.balls = this.balls.filter((b) => !b.dead);
    const due = []; for (const q of this.queue) if ((q.at -= dt) <= 0) due.push(q); this.queue = this.queue.filter((q) => q.at > 0); for (const q of due) this.zap(q);
    for (const s of this.spikes) { s.t += dt; if (!s.hit && s.t >= 0.02) { s.hit = true; for (let i = 0; i < 3; i++) this.embers.push({ x: s.x, y: -3, vx: R.range(-50, 50), vy: R.range(-150, -40), t: 0, T: 0.4, ice: true }); for (const g of this.up()) if (!s.seen.has(g) && Math.abs(g.x - s.x) < 14 && g.ly > -s.h - 6) { s.seen.add(g); this.strike(g, { dmg: 44, plates: 1.4, push: 0.4, dir: s.F, tint: TINT.ice }); this.chill(g); this.s.foes.jolt(1.5, 0.1); } } } this.spikes = this.spikes.filter((s) => s.t < 0.75);
    for (const e of this.embers) { e.t += dt; e.vy += (e.ice ? 420 : -30) * dt; e.x += e.vx * dt; e.y += e.vy * dt; e.vx *= 1 - 2 * dt; } this.embers = this.embers.filter((e) => e.t < e.T);
    for (const k of ["bolts", "booms", "rings"]) { for (const o of this[k]) o.t += dt; this[k] = this[k].filter((o) => o.t < o.T); } for (const o of this.runes) o.t += dt; this.runes = this.runes.filter((o) => o.t < 0.24);
  }
  draw(p) {
    for (const s of this.spikes) { if (s.t < 0) continue; const h = s.h * ease.outBack(clamp(s.t / 0.08)) * (1 - smooth(0.5, 0.75, s.t)), P = C.ice, c = Math.sin(s.a), n = -Math.cos(s.a); for (const [dx, k, w] of [[-5 * s.F, 0.55, 3], [5 * s.F, 0.7, 3.4], [0, 1, 4.6]]) for (const rim of [1, 0]) for (let d = 0; d < h * k; d += 0.6) { const W = w * (1 - (d / (h * k)) ** 1.4) + rim; for (let e = -W; e <= W; e += 0.6) { const Y = n * d + c * e * 0.3; if (Y < 1) p.px(s.x + dx + c * d + e, Y, rim ? P[0] : e < -W * 0.25 ? P[4] : e < W * 0.3 ? P[3] : P[2]); } } if (s.t < 0.16) p.glow(s.x, -h / 2, 24, P[2], 0.6 * (1 - s.t / 0.16)); }
    for (const b of this.balls) { const P = C.fire, r = b.r, L = r * 3.4; p.shade(Math.min(b.x - b.F * L, b.x + b.F * r) - 2, b.y - r - 3, Math.max(b.x - b.F * L, b.x + b.F * r) + 2, b.y + r + 3, (X, Y, out) => { const u = (b.x - X) * b.F, v = Y - b.y, w = u < 0 ? 1 : 1 - u / L, d = Math.hypot(u < 0 ? u : u * 0.25, v / Math.max(0.12, w)) / r, n = noise2(X * 0.2 + this.t * 14 * b.F, Y * 0.3, 7), q = 1.12 - d + (n - 0.5) * 0.9 - Math.max(0, u / L) * 0.5; if (q < 0.1) return; out.c = P[clamp(Math.floor(q * 5.4), 0, 4)]; }); p.glow(b.x, b.y, 36 + r, P[2], 0.75); }
    for (const b of this.booms) { const P = C[b.kind], u = b.t / b.T, r = b.r * (0.55 + 0.75 * ease.outCubic(u)), st = b.kind === "steam"; p.shade(b.x - r, b.y - r, b.x + r, Math.min(1, b.y + r), (X, Y, out) => { const dx = X - b.x, dy = Y - b.y + (st ? u * 14 : 0), d = Math.hypot(dx, dy) / r, n = noise2(dx * 0.11 + b.seed, dy * 0.11 - u * 3, 5) * 0.7 + noise2(dx * 0.3, dy * 0.3 - u * 5 + b.seed, 6) * 0.35, v = 1.15 - d - u * 1.05 + (n - 0.5) * 1.1; if (d > 1 || v < 0.1) return; out.c = P[clamp(Math.floor(v * 5.2), 0, 4)]; out.a = st ? 0.85 - u * 0.4 : 1; }); p.glow(b.x, b.y, b.r * 2, P[3], 0.8 * (1 - u) ** 2); }
    for (const o of this.rings) { const P = C[o.kind], u = o.t / o.T, r = o.R * ease.outCubic(u), w = 2.6 * (1 - u); for (let g = 0; g < TAU; g += 0.6 / Math.max(4, r)) for (let e = 0; e <= w; e += 0.6) { const Y = o.y + Math.sin(g) * (r - e); if (Y < 2) p.dot(o.x + Math.cos(g) * (r - e), Y, P[e < 1 ? 4 : 2], 1.2 - u); } }
    for (const b of this.bolts) { const P = C.bolt, u = b.t / b.T, q = Math.floor(b.t * 34), a = 1.25 - u; const go = (x0, y0, x1, y1, n, amp, thick, seed) => { let X = x0, Y = y0; for (let i = 1; i <= n; i++) { const f = i / n, k = i < n ? amp : 0, Xn = lerp(x0, x1, f) + (rand(seed, q, i, 1) - 0.5) * k * 0.7, Yn = Math.min(0, lerp(y0, y1, f) + (rand(seed, q, i, 2) - 0.5) * k * 2); for (let e = -thick; e <= thick; e++) p.line(X, Y + e, Xn, Yn + e, Math.abs(e) === thick && thick ? P[2] : P[4], a); if (thick && rand(seed, q, i, 3) > 0.62) go(Xn, Yn, Xn + (rand(seed, i, 4) - 0.5) * 34, Yn + (rand(seed, i, 5) - 0.3) * 30, 3, 5, 0, seed + i); X = Xn; Y = Yn; } }; go(b.x0, b.y0, b.x1, b.y1, b.n, 13, u < 0.55 ? 1 : 0, b.seed); p.glowLine(b.x0, b.y0, b.x1, b.y1, 15, P[1], 0.8 * (1 - u)); p.glow(b.x1, b.y1, 26, P[2], 0.8 * (1 - u)); }
    for (const e of this.embers) { const P = e.ice ? C.ice : C.fire, a = 1 - e.t / e.T; p.dot(e.x, e.y, P[a > 0.6 ? 4 : a > 0.3 ? 3 : 2], a * 1.4); if (a > 0.6) p.dot(e.x + 1, e.y, P[2], a); }
    for (const o of this.runes) { const P = C[o.kind], u = o.t / 0.24, r = 11 * ease.outCubic(clamp(u * 1.6)); for (let g = 0; g < TAU; g += 0.09) { p.dot(o.x + Math.cos(g) * r * 0.45, o.y + Math.sin(g) * r, P[3], 1.2 - u); if (Math.floor(g * 3 + this.t * 20) % 3 === 0) p.dot(o.x + Math.cos(g) * r * 0.3, o.y + Math.sin(g) * r * 0.65, P[4], 1.1 - u); } p.glow(o.x, o.y, 22, P[2], 0.7 * (1 - u)); }
  }
}
