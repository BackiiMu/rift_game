// Who stands in the yard, and what a blow does to them. Straw: goes wherever it's sent. Armour: neither moved nor stopped
// until its plates are gone, then helpless for a moment. The statue: never moved at all; it cracks, falls and buries whoever
// is beside it. What can't be done to one of them is worth something else instead: a shock that can't stun eats armour, ice
// that can't freeze leaves a crack for the next heavy blow, and the statue draws lightning.
import { Particles, Rng, hex, mix, clamp, smooth, ease, noise2, rand, WHITE } from "./core/index.js";

export const LIFE = { straw: 900, armour: 1500, statue: 1900 }, PLATES = 100, OPEN = 3.2, RUBBLE = 3.4;
export const TINT = { hit: hex("#fff6e8"), fire: hex("#ffb04a"), bolt: hex("#a8ecff"), ice: hex("#d4f6ff"), crit: hex("#ffe04a"), dull: hex("#a9a3b8") };
// a weapon's bite: on flesh, on plates, and whether its blows count as heavy
export const BITE = { spear: [1, 1], twin: [0.9, 0.8], great: [2, 3, true], sword: [0.75, 0.6], bow: [0.9, 0.7], chain: [1, 1], fist: [0.85, 1.1], echo: [0.7, 0.7], grave: [0.7, 0.8], big: [1.6, 2, true] };
const INK = hex("#0b0a14");

// ---- plates over the straw man, in his own 38x52 picture: 1 helm, 2 breast, 3 near shoulder, 4 far shoulder, 5 skirt
const TW = 38, TH = 52, PLATE = new Uint32Array(TW * TH), PART = new Uint8Array(TW * TH);
(() => {
  const S = ["#eef3fb", "#b4c0d4", "#7a87a3", "#4a5470", "#2c3349"].map(hex), G = hex("#d8a83e"), GD = hex("#8a6420"), put = (x, y, c, n) => { if (x >= 0 && y >= 0 && x < TW && y < TH) { PLATE[y * TW + x] = c; PART[y * TW + x] = n; } };
  const slab = (x0, y0, x1, y1, n, cut = 2) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const ex = Math.min(x - x0, x1 - x), ey = Math.min(y - y0, y1 - y); if (ex + ey < cut) continue; const u = (x - x0) / (x1 - x0), v = (y - y0) / (y1 - y0); put(x, y, ex === 0 || ey === 0 || ex + ey === cut ? INK : S[clamp(Math.round(u * 2.6 + v * 1.1 + (u < 0.16 ? -0.6 : 0.2)), 0, 4)], n); } };
  slab(12, 37, 26, 43, 5, 1); for (const x of [16, 19, 22]) for (let y = 38; y < 43; y++) put(x, y, S[4], 5);
  slab(8, 17, 29, 37, 2, 3); for (let y = 19; y < 36; y++) { put(18, y, S[0], 2); put(19, y, S[3], 2); } for (let x = 10; x < 28; x++) { put(x, 33, G, 2); put(x, 34, GD, 2); } for (let q = 0; q < 6; q++) { put(12 + q, 24 + (q >> 1), S[3], 2); put(25 - q, 24 + (q >> 1), S[3], 2); }
  slab(1, 15, 11, 25, 3, 3); slab(26, 15, 36, 25, 4, 3); for (const x0 of [2, 27]) for (let x = x0 + 1; x < x0 + 8; x++) put(x, 21, S[3], x0 < 9 ? 3 : 4);
  slab(9, 0, 28, 17, 1, 4); for (let x = 12; x < 26; x++) { put(x, 7, INK, 1); put(x, 8, hex("#1a0c12"), 1); } for (let y = 2; y < 16; y++) if (y < 6 || y > 9) { put(18, y, G, 1); put(19, y, GD, 1); } for (const [x, y] of [[13, 11], [15, 12], [13, 13], [22, 11], [24, 12], [22, 13]]) put(x, y, INK, 1); put(15, 7, hex("#ff5a3c"), 1); put(23, 7, hex("#ff5a3c"), 1);
})();
// ---- a stone saint at prayer, on a plinth
const SW = 50, SH = 92, STONE = new Uint32Array(SW * SH), CRACK = new Uint8Array(SW * SH);
(() => {
  const S = ["#cfc9d6", "#a09aac", "#77718a", "#524d66", "#332f45"].map(hex), put = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < SW && y < SH) STONE[y * SW + x] = c; };
  const grain = (x, y, t) => S[clamp(Math.round(t + (rand(x, y, 3) > 0.87 ? 0.8 : 0) - (rand(x, y, 5) > 0.93 ? 0.7 : 0)), 0, 4)], C = 25;
  for (let y = 4; y < 34; y++) for (let x = 8; x < 42; x++) { const d = Math.hypot(x - C, y - 18); if (d < 13.6 && d > 8.4) put(x, y, d > 12.7 || d < 9.2 ? INK : grain(x, y, 1.6 + (x - C) * 0.09 + (Math.floor(Math.atan2(y - 18, x - C) * 5) & 1 ? 0.7 : 0))); }
  for (let y = 26; y < 76; y++) { const u = (y - 26) / 50, w = y < 34 ? 5 + (y - 26) * 0.75 : 11 + u * 3.5 + Math.sin(u * 5) * 0.8; for (let x = -Math.round(w); x <= Math.round(w); x++) put(C + x, y, Math.abs(x) >= Math.round(w) ? INK : grain(x + 30, y, 1.7 + x * 0.12 + (y > 44 ? Math.sin(x * 1.15 + u * 2) * 0.95 : 0) + u * 0.5)); }
  for (let y = 9; y < 28; y++) for (let x = -8; x <= 8; x++) { const d = (x / 7.4) ** 2 + ((y - 18) / 9) ** 2; if (d < 1.18) put(C + x, y, d > 0.92 ? INK : grain(x + 9, y, 1.2 + x * 0.16)); const f = (x / 4.3) ** 2 + ((y - 19.5) / 5.6) ** 2; if (f < 1) put(C + x, y, f > 0.72 ? S[4] : grain(x, y + 40, 1 + x * 0.22)); }
  for (const x of [-3, -2, 2, 3]) put(C + x, 19, S[4]); // eyes shut put(C, 21, S[2]); put(C, 22, S[3]);
  for (let q = 0; q <= 9; q++) for (const s of [-1, 1]) for (let k = 0; k < 5; k++) put(C + s * (10 - q), 40 + q * 0.1 + k - q * 0.25 + 3, k === 0 || k === 4 ? INK : grain(q, k, 1.4 + s * 0.6 + k * 0.3)); // sleeves
  for (let y = 31; y < 45; y++) for (let x = -3; x <= 3; x++) { const w = y < 34 ? 1 : 3 - (y > 42 ? 1 : 0); if (Math.abs(x) <= w) put(C + x, y, Math.abs(x) === w ? INK : x === 0 ? S[3] : S[x < 0 ? 0 : 1]); }
  for (const [y0, y1, w] of [[75, 79, 17], [79, 87, 14], [87, 91, 19]]) for (let y = y0; y <= y1; y++) for (let x = -w; x <= w; x++) put(C + x, y, Math.abs(x) === w || y === y0 || y === y1 ? INK : grain(x + 40, y, 1.5 + x * 0.08 + (y - y0) * 0.2));
  for (let i = 0; i < 11; i++) { let x = C + (rand(i, 1) - 0.5) * 22, y = 12 + rand(i, 2) * 70, a = rand(i, 3) * 6.28; const lv = 1 + (i % 4); for (let q = 0; q < 26; q++) { const k = (Math.round(y) * SW + Math.round(x)) | 0; if (STONE[k] && !CRACK[k]) CRACK[k] = lv; if (rand(i, q, 4) > 0.7) a += (rand(i, q, 5) - 0.5) * 2.2; x += Math.cos(a) * 0.9; y += Math.sin(a) * 0.9; } }
})();

const FLAME = ["#5a1408", "#b8300c", "#f06a18", "#ffb03a", "#fff0a8"].map(hex);
/** A body on fire. */
export function flames(p, x, y, w, h, t, k = 1, C = FLAME) {
  p.shade(x - w - 3, y - h - 8, x + w + 3, y + 1, (X, Y, out) => { const v = (y - Y) / (h + 6), u = Math.abs(X - x) / (w * (1 - v * 0.5)), n = noise2(X * 0.22, Y * 0.13 + t * 7, 3) * 0.7 + noise2(X * 0.5, Y * 0.27 + t * 11, 4) * 0.4, d = (n - 0.5) * 2.4 + 1.2 - u * 0.95 - v * 0.8; if (d * k < 0.12) return; out.c = C[clamp(Math.floor(d * 4.1), 0, 4)]; out.a = clamp(0.35 + d * 0.8); });
  p.glow(x, y - h * 0.4, w + 20, C[2], 0.42 * k);
}

export class Foes {
  constructor(stage) { this.s = stage; this.R = new Rng(77); this.nums = []; this.bits = []; this.ps = new Particles({ rng: this.R, ground: () => 0, sparks: ["#ffffff", "#ffe9b0", "#ffb35a", "#c8d4ea"] }); this.shakeT = 0; this.amp = 0; this.t = 0; this.bars = true; }
  enlist(g, kind) {
    Object.assign(g, { kind, hp: LIFE[kind], max: LIFE[kind], lag: LIFE[kind], arm: kind === "armour" ? PLATES : 0, broken: 0, burn: 0, tick: 0, shock: 0, freeze: 0, crack: 0, charge: 0, spill: 0, down: 0, seen: 9, fly: 0, flash: 0 });
    Object.defineProperty(g, "heavy", { get() { return this.kind === "statue" || (this.kind === "armour" && this.broken <= 0); } });
    return g;
  }
  jolt(a, s) { if (this.shakeT <= 0 || a >= this.amp) { this.amp = a; this.shakeT = s; } }
  get shake() { const f = Math.floor(this.t * 40), k = this.shakeT > 0 ? this.amp * Math.min(1, this.shakeT / 0.14) : 0; return [Math.round(Math.sin(f * 2.4) * k), Math.round(Math.cos(f * 3.7) * k * 0.7)]; }
  top(g) { return g.kind === "statue" ? 92 : g.kind === "armour" ? 54 : 52; }
  say(g, str, c, big) { const y0 = g.ly - this.top(g) - (g.kind === "armour" ? 21 : 18) - (big ? 4 : 0); let y = y0, x = g.x; for (let k = 0; k < 5 && this.nums.some((n) => Math.abs(n.x - x) < 24 && Math.abs(n.y - y) < (big || n.big ? 10 : 7)); k++) y -= big ? 10 : 7; if (y < y0 - 34) { y = y0; x += this.R.sign() * 20; } // above its head, and never one on another
    this.nums.push({ x, y, s: str, c, big, t: 0, g: null, vx: 0 }); if (this.nums.length > 22) this.nums.shift(); }
  count(g, d, c, big) { // blows that fall together are read together
    const last = this.nums.find((n) => n.g === g && n.c === c && n.t < 0.13); if (last) { last.n += d; last.s = String(Math.round(last.n)); last.big ||= big; return; }
    this.say(g, String(Math.round(d)), c, big); const n = this.nums[this.nums.length - 1]; n.g = g; n.n = d;
  }
  chips(g, x, y, dir, n, stone) { for (let i = 0; i < n; i++) this.bits.push({ x, y, vx: dir * this.R.range(10, 90) + this.R.range(-60, 60), vy: this.R.range(-150, -20), t: 0, T: this.R.range(0.5, 1), w: this.R.int(1, 3), c: stone === "ice" ? hex(i & 1 ? "#e8fbff" : "#7fd0ee") : stone ? hex(i & 1 ? "#a09aac" : "#524d66") : hex(i & 1 ? "#b4c0d4" : "#4a5470") }); }
  /** o: { dmg, plates (how it bites on armour), heavy, tint, dir, y, silent }. Everything that hurts goes through here. */
  hurt(g, o) {
    if (g.down > 0) return; const might = this.s.curse.might; if (might > 1) o = { ...o, dmg: o.dmg * might }; let d = o.dmg, crit = false; const dir = o.dir ?? 1, y = o.y ?? g.ly - 26; g.seen = 0;
    if (o.heavy && g.freeze > 0) { g.freeze = 0; d += 150; crit = true; this.shatter(g, dir); }
    if (g.kind === "armour" && g.broken <= 0) {
      const a = o.dmg * 0.2 * (o.plates ?? 1) * (g.crack > 0 ? 2 : 1); g.arm -= a; d *= 0.35; if (!o.silent) { this.spark(g, g.x - dir * 11, y, -dir, 5); g.flash = 0.05; }
      if (g.arm <= 0) this.breakOpen(g, dir);
    } else if (g.kind === "statue") {
      if (o.heavy && g.crack > 0) { d *= 2.6; g.crack = 0; crit = true; this.chips(g, g.x - dir * 12, y, -dir, 16, "ice"); this.jolt(4, 0.2); }
      if (!o.silent) { this.chips(g, g.x - dir * 12, y, -dir, o.heavy ? 6 : 2, true); g.flash = 0.04; }
      if (g.charge > 0 && g.spill <= 0 && !o.silent) { g.spill = 0.45; this.s.magic.spill(g); }
    }
    g.hp -= d; this.s.curse.drink(g, d, dir); this.count(g, d, crit ? TINT.crit : o.tint ?? (might > 1 ? hex("#ff6a6a") : null) ?? (g.heavy ? TINT.dull : TINT.hit), crit);
    if (g.hp <= 0) this.fall(g, dir);
  }
  spark(g, x, y, dir, n) { for (let i = 0; i < n; i++) this.ps.spawn(0, x, y + this.R.range(-5, 5), dir * this.R.range(20, 190), this.R.range(-130, 60), this.R.range(0.1, 0.26)); }
  shatter(g, dir) { this.chips(g, g.x, g.ly - 26, dir, 26, "ice"); this.jolt(4, 0.2); this.s.magic.ring(g.x, g.ly - 26, 46, "ice"); }
  breakOpen(g, dir) { g.arm = 0; g.broken = OPEN; g.shock = Math.max(g.shock, 0.35); this.say(g, "BREAK", TINT.crit, true); this.jolt(5, 0.28); this.chips(g, g.x, -30, dir, 22, false); this.spark(g, g.x, -30, dir, 18); for (let n = 1; n <= 5; n++) this.bits.push({ plate: n, x: g.x, y: g.ly, vx: dir * this.R.range(20, 110) + this.R.range(-70, 70), vy: this.R.range(-260, -110), t: 0, T: 1.4, a: 0, w: this.R.range(-9, 9) }); this.s.magic.ring(g.x, -28, 54, "hit"); }
  fall(g, dir) {
    if (g.kind !== "statue") { this.say(g, "KO", hex("#ff6a4a"), true); g.hit({ push: dir * 2.5, straw: 34, flash: 0, y: g.ly - 26 }); if (!g.heavy) g.lvy = Math.min(g.lvy, -230), (g.ly = Math.min(g.ly, -0.1)); g.hp = g.lag = g.max; g.burn = g.freeze = g.shock = 0; this.jolt(3, 0.18); return; }
    g.hp = 0; g.down = RUBBLE; g.burn = g.charge = g.crack = 0; this.jolt(8, 0.5); this.say(g, "CRUSH", TINT.crit, true);
    for (let i = 0; i < 40; i++) this.bits.push({ x: g.x + this.R.range(-14, 14), y: -this.R.range(4, 84), vx: this.R.range(-170, 170), vy: this.R.range(-190, 30), t: 0, T: this.R.range(0.8, 1.5), w: this.R.int(2, 6), c: hex(["#a09aac", "#77718a", "#524d66"][i % 3]) });
    for (let i = 0; i < 30; i++) this.ps.spawn(5, g.x + this.R.range(-24, 24), -this.R.range(0, 40), this.R.range(-130, 130), this.R.range(-50, 0), this.R.range(0.5, 1.1), hex("#8d879c"), this.R.range(4, 8));
    for (const e of this.s.targets) if (e !== g && Math.abs(e.x - g.x) < 92 && !(e.down > 0)) { const s = Math.sign(e.x - g.x) || 1; this.hurt(e, { dmg: 170, plates: 2.2, heavy: true, dir: s }); this.shove(e, s, 3, 260); }
  }
  /** Push and lift, for those who can be. */
  shove(g, dir, push, lift, juggle) { if (g.heavy) { g.omega += dir * (g.kind === "armour" ? 0.5 : 0); return; } g.omega += dir * push; const up = g.ly < -3; if (lift && (!juggle || up)) g.lvy = -lift * clamp(1 + (g.ly + 30) / 90, 0.25, 1); }
  /** Sent flying at the statue, if it's that way. */
  hurl(g, dir) { const w = this.s.targets.find((e) => e.kind === "statue" && !(e.down > 0)); if (!w || g.heavy || g.held || (w.x - g.x) * dir < 20 || Math.abs(w.x - g.x) > 130) return; g.fly = dir * 230; if (g.ly > -2) { g.ly = -0.1; g.lvy = -170; } }
  step(g, dt) {
    const s = this.s; g.seen += dt; g.lag += (g.hp - g.lag) * (1 - Math.exp(-5 * dt)); if (g.flash > 0) g.flash -= dt; if (g.spill > 0) g.spill -= dt; if (g.charge > 0) g.charge -= dt; if (g.crack > 0) g.crack -= dt;
    if (g.kind === "statue") { g.theta = g.omega = 0; g.x = g.home; g.ly = g.lvy = 0; }
    if (g.down > 0) { if ((g.down -= dt) <= 0) { g.down = 0; g.hp = g.lag = g.max; } return; }
    if (g.broken > 0 && !g.held && (g.broken -= dt) <= 0) { g.broken = 0; g.arm = PLATES; g.flash = 0.12; g.freeze = 0; g.fly = 0; this.spark(g, g.x, -30, 1, 10); }
    if (g.burn > 0) { g.burn -= dt; if ((g.tick -= dt) <= 0) { g.tick = 0.4; this.hurt(g, { dmg: g.kind === "statue" ? 26 : 15, plates: 1.2, tint: TINT.fire, silent: true }); } if (this.R.chance(dt * 16)) this.ps.spawn(7, g.x + this.R.range(-10, 10), g.ly - this.R.range(10, 40), this.R.range(-14, 14), this.R.range(-90, -40), 0.4, FLAME[3]); }
    if (g.seen > 5 && g.hp < g.max && g.burn <= 0) g.hp = Math.min(g.max, g.hp + g.max * dt * 0.7); // left alone, they mend
    if (g.seen > 5 && g.kind === "armour" && g.broken <= 0) g.arm = Math.min(PLATES, g.arm + 60 * dt);
    if (g.fly) { if (g.heavy || g.held || g.ly >= 0) g.fly = 0; else { g.x = clamp(g.x + g.fly * dt, -236, 236); const w = s.targets.find((e) => e.kind === "statue" && !(e.down > 0) && Math.abs(e.x - g.x) < 25 && (e.x - g.x) * g.fly > 0); if (w) { const d = Math.sign(g.fly); g.x = w.x - d * 25; g.fly = 0; g.lvy = -120; this.jolt(5, 0.22); this.say(g, "SLAM", TINT.crit, true); this.hurt(g, { dmg: 95, heavy: true, dir: -d }); this.hurt(w, { dmg: 95, dir: d }); this.chips(w, w.x - d * 14, g.ly - 26, -d, 12, true); s.tally(1); } } }
  }
  /** Stiff: a shock, or ice. Returns true if the spring and gravity should wait. */
  stiff(g, dt) { if (g.freeze > 0) { g.freeze -= dt; g.omega = 0; if (g.freeze <= 0) this.chips(g, g.x, g.ly - 26, 0, 10, "ice"); return false; } if (g.shock > 0) { g.shock -= dt; g.omega = 0; if (g.ly < -2 && !g.held) { g.lvy = 0; return true; } } return false; }
  update(dt) {
    this.t += dt; if (this.shakeT > 0) this.shakeT -= dt; this.ps.update(dt);
    for (const n of this.nums) { n.t += dt; n.y -= 15 * dt; n.x += n.vx * dt; } this.nums = this.nums.filter((n) => n.t < (n.big ? 0.95 : 0.7));
    for (const b of this.bits) { b.t += dt; b.vy += 620 * dt; b.x += b.vx * dt; b.y += b.vy * dt; if (b.a !== undefined) b.a += b.w * dt; const floor = b.plate ? 14 : 0; if (b.y > floor && b.vy > 0) { b.y = floor; b.vy *= -0.3; b.vx *= 0.55; if (b.w && b.a !== undefined) b.w *= 0.4; } } this.bits = this.bits.filter((b) => b.t < b.T);
  }

  // ---- drawing
  draw(p, g) {
    const f = p.frame, x = Math.round(g.x), y = Math.round(g.ly), plain = g.kind === "straw" || (g.kind === "armour" && g.broken > 0), jig = g.shock > 0 ? (Math.floor(this.t * 34) & 1 ? 1 : -1) : 0;
    if (plain) { const x0 = g.x, sk = g.skin; g.skin = g.freeze > 0 ? "ice" : g.shock > 0 && Math.floor(this.t * 24) & 1 ? "shock" : g.burn > 0 ? "char" : null; if (g.skin === "char") g.skin = null; g.x = x + jig; g.draw(f.color, f.w, f.h, -f.ox, -f.oy + y, false); g.x = x0; g.skin = sk; }
    else if (g.kind === "armour") this.knight(p, g, x + jig, y); else this.saint(p, g, x);
    if (g.freeze > 0) this.block(p, x, y, g.freeze);
    if (g.burn > 0) flames(p, x, y - (g.kind === "statue" ? 14 : 8), g.kind === "statue" ? 15 : 13, g.kind === "statue" ? 60 : 40, this.t + g.home, Math.min(1, g.burn * 1.6));
    if (g.charge > 0 || g.shock > 0) { const H = this.top(g), n = g.kind === "statue" ? 4 : 2; for (let i = 0; i < n; i++) { const q = Math.floor(this.t * 18) + i * 7, y0 = y - 6 - rand(q, i, 1) * (H - 14), s = rand(q, i, 2) > 0.5 ? 1 : -1; let X = x + s * 13, Y = y0; for (let k = 0; k < 4; k++) { const X1 = X - s * (3 + rand(q, k, 3) * 5), Y1 = Y + (rand(q, k, 4) - 0.5) * 11; p.line(X, Y, X1, Y1, k & 1 ? WHITE : TINT.bolt); X = X1; Y = Y1; } } p.glow(x, y - H / 2, 34, TINT.bolt, 0.3); }
  }
  tone(g, c, frost) { if (g.flash > 0) return mix(c, WHITE, 0.55); if (frost > 0) c = mix(c, hex("#a8e8ff"), 0.42); if (g.burn > 0) c = mix(c, hex("#ff7a2a"), 0.2); if (g.shock > 0 && Math.floor(this.t * 24) & 1) c = mix(c, TINT.bolt, 0.5); return c; }
  knight(p, g, x, y) {
    const tan = Math.tan(g.theta), k = g.arm / PLATES, gone = (n) => (n === 4 && k < 0.7) || (n === 3 && k < 0.42) || (n === 5 && k < 0.2), x0 = g.x; g.x = x; g.draw(p.frame.color, p.frame.w, p.frame.h, -p.frame.ox, -p.frame.oy + y, false); g.x = x0;
    for (let r = 0; r < TH; r++) { const o = Math.round((TH - 1 - r) * tan * 0.8); for (let q = 0; q < TW; q++) { const c = PLATE[r * TW + q], n = PART[r * TW + q]; if (!c || gone(n)) continue; const worn = k < 0.8 && rand(q >> 1, r >> 1, 9) > 0.62 + k * 0.42; p.px(x + q - 19 + o, y - TH + r, this.tone(g, worn ? mix(c, hex("#20263a"), 0.6) : c, g.crack)); } }
    if (g.crack > 0) this.rime(p, x, y, 13, 44, g.home);
  }
  saint(p, g, x) {
    if (g.down > 0) { // rubble, and then up it comes again
      const up = g.down < 0.8 ? 1 - g.down / 0.8 : 0; for (let i = 0; i < 16; i++) { const X = x + (rand(i, 1, 8) - 0.5) * 50, w = 3 + rand(i, 2, 8) * 7, H = (2 + rand(i, 3, 8) * 7) * (1 - Math.abs(X - x) / 40) * (1 - up); if (H > 1) { p.rect(X - w / 2 - 1, -H - 1, w + 2, H + 1, INK); p.rect(X - w / 2, -H, w, H, hex(["#77718a", "#524d66", "#a09aac"][i % 3])); p.rect(X - w / 2, -H, w, 1, hex("#a09aac")); } }
      if (!up) return; this.stone(p, g, x, SH * (1 - ease.outCubic(up))); if (this.R.chance(0.4)) this.ps.spawn(5, x + this.R.range(-20, 20), -1, this.R.range(-40, 40), -20, 0.5, hex("#8d879c"), 4); return;
    }
    this.stone(p, g, x, 0); if (g.crack > 0) this.rime(p, x, 0, 16, 78, 3);
  }
  stone(p, g, x, sink) { const lv = 4.99 * (1 - g.hp / g.max); for (let r = 0; r < SH; r++) for (let q = 0; q < SW; q++) { const c = STONE[r * SW + q], Y = r - SH + 1 + sink; if (!c || Y > 0.5) continue; const cr = CRACK[r * SW + q]; p.px(x + q - 25, Y, cr && cr <= lv && !sink ? (g.crack > 0 ? hex("#8fe0ff") : INK) : this.tone(g, c, g.crack)); } }
  rime(p, x, y, w, h, seed) { for (let i = 0; i < 22; i++) { const X = x + (rand(i, seed, 1) - 0.5) * 2 * w, Y = y - 4 - rand(i, seed, 2) * h; p.px(X, Y, WHITE); if (i & 1) { p.px(X + 1, Y + 1, hex("#a8e8ff")); p.px(X - 1, Y + 1, hex("#7fd0ee")); } } p.glow(x, y - h / 2, w + 16, hex("#7fd0ee"), 0.2); }
  block(p, x, y, left) {
    const C = ["#ffffff", "#c8f2ff", "#7fd0ee", "#3f8fc0"].map(hex), sh = left < 0.5 ? (Math.floor(left * 30) & 1 ? 1 : 0) : 0;
    for (const [dx, h, w, a] of [[-15, 30, 5, -0.2], [14, 36, 6, 0.16], [-8, 20, 5, -0.4], [9, 22, 5, 0.42], [0, 16, 6, 0.05]]) for (let d = 0; d < h; d += 0.6) { const W = w * (1 - (d / h) ** 1.5); for (let e = -W; e <= W; e += 0.6) { const X = x + sh + dx + Math.sin(a) * d + e, Y = y - Math.cos(a) * d; if (Math.abs(e) > W - 0.9 || ((X + Y * 2) | 0) % 7 === 0 || d < 7) p.px(X, Y, C[Math.abs(e) > W - 0.9 ? (e < 0 ? 0 : 3) : e < 0 ? 1 : 2]); } }
    p.glow(x, y - 24, 36, C[2], 0.3);
  }
  drawOver(p) {
    this.ps.draw(p);
    for (const b of this.bits) { const a = 1 - smooth(b.T * 0.7, b.T, b.t); if (b.plate) { const c = Math.cos(b.a), s = Math.sin(b.a); let mx = 0, my = 0, n = 0; for (let i = 0; i < PART.length; i++) if (PART[i] === b.plate) { mx += i % TW; my += (i / TW) | 0; n++; } mx /= n; my /= n; const cy = b.y - TH + my; for (let i = 0; i < PART.length; i++) if (PART[i] === b.plate) { const dx = (i % TW) - mx, dy = ((i / TW) | 0) - my, Y = cy + dx * s + dy * c; if (Y < 1) p.dot(b.x + mx - 19 + dx * c - dy * s, Y, PLATE[i], a); } } else p.rect(b.x - b.w / 2, b.y - b.w, b.w, b.w, b.c, a); }
    if (this.bars) for (const g of this.s.targets) if (!(g.down > 0) && !g.spin && (g.seen < 3 || (g.kind !== "straw" && g.seen < 8))) this.bar(p, g);
    for (const n of this.nums) { const a = 1 - smooth(0.45, n.big ? 0.95 : 0.7, n.t), k = n.big && n.t < 0.08 ? 2 : 1, w = n.s.length * (n.big ? 6 : 4) * k; p.text(n.s, Math.round(n.x - w / 2), Math.round(Math.max(p.frame.oy + 2, n.y)), n.c, { font: n.big ? "big" : "mini", scale: k, a, shadow: INK, outline: INK }); }
  }
  bar(p, g) {
    const w = 30, x = Math.round(g.x) - 15, y = Math.max(p.frame.oy + 3, Math.round(g.ly) - this.top(g) - (g.kind === "armour" ? 11 : 8)); p.rect(x - 1, y - 1, w + 2, 4, INK); p.rect(x, y, w, 2, hex("#3a2434")); p.rect(x, y, w * clamp(g.lag / g.max), 2, hex("#fff1c8")); p.rect(x, y, w * clamp(g.hp / g.max), 2, hex(g.burn > 0 ? "#ff8a3a" : g.kind === "statue" ? "#a09aac" : "#e2414a"));
    if (g.kind === "armour") { p.rect(x - 1, y + 3, w + 2, 4, INK); if (g.broken > 0) p.rect(x, y + 4, w * clamp(g.broken / OPEN), 2, Math.floor(this.t * 10) & 1 ? TINT.crit : hex("#b8862a")); else for (let i = 0; i < 5; i++) { const v = clamp(g.arm / PLATES * 5 - i); p.rect(x + i * 6, y + 4, 5, 2, hex("#2c3349")); if (v > 0) p.rect(x + i * 6, y + 4, Math.max(1, Math.round(5 * v)), 2, g.crack > 0 ? hex("#a8e8ff") : hex("#b4c0d4")); } }
    let i = 0; for (const [on, c] of [[g.burn, TINT.fire], [g.shock > 0 || g.charge > 0, TINT.bolt], [g.freeze > 0 || g.crack > 0, hex("#7fd0ee")]]) if (on > 0 || on === true) { p.rect(x + w + 3 + i * 5, y - 1, 4, 4, INK); p.rect(x + w + 4 + i * 5, y, 2, 2, c); i++; }
  }
}
