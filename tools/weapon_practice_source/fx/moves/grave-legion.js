// The dead of the ossuary. Blood gathers in his hand into a small dagger; he drives it into the floor, and the floor bleeds.
// Out of the pool climb five of them, grey and wine-red, some with a ring of bone behind the head. Each knows one thing and
// does it over and over until it drops, and when it drops it bursts.
//
//   const m = new GraveArts({ x: 0, bounds: { x0: -230, x1: 230, y0: -130 } });
//   m.press();                       // the rite; pressed again while they stand, they all burst at once
//   m.strike = (hit) => number;      // as for the spear
//   m.marks = () => [{ x, y, ref }]; // whom they go for (y about chest height); ref.x is moved by the hands
//   m.update(dt); m.drawBack(p); m.draw(p);
// They don't need him once they're up: while he does something else, call m.tick(dt), m.drawPools(p) and m.drawLegion(p).
//
// saint: prays, and bone comes up under them. crawler: runs, leaps, claws. priest: a torrent of blood. hanged: swings on its
// chain. heap: hands out of the floor that drag everyone to it.
import { P, Rng, hex, clamp, lerp, smooth, ease, lerpPose, posed, skeleton, sparkle, noise2, rand, WHITE, READY, STAND, TAU } from "../../core/index.js";
import { SpearArts } from "./spear-arts.js";
import { KatanaArts } from "./katana-arts.js";

const W = 320, H = 180, OX = 100, OY = 150;
export const meta = {
  name: "Ossuary legion",
  desc: "A dagger of blood driven into the floor calls up five of the dead: bone spikes, claws, a torrent of blood, a swinging chain, grasping hands. When they fall, they burst.",
  tags: ["summon", "undead", "corpse", "blood", "bone", "minions", "explosion", "ritual", "dark", "ultimate", "one-shot"],
  size: [W, H], origin: [OX, OY], duration: 11.5, loop: false, fps: 30, bg: "ground",
  options: { palette: ["#2e0510", "#5a0a1a", "#8e1224", "#c8283a", "#ff6b66", "#ffe0d8"], seed: 21 },
};

const WALK = 92, G = 900, INK = hex("#070508");
const pal = (a) => a.map(hex);
// lit, plain, shade, deep: muted, the way they lie in the crypt, a little up so that they read on a night stage
const GREY = pal(["#a497a6", "#7d7080", "#574a58", "#332b38"]), BONE = pal(["#c0b0a4", "#978881", "#6b5d5d", "#3d3338"]), RED = pal(["#a83c50", "#7e2a3c", "#561d2c", "#33121c"]), RAG = pal(["#544a58", "#3d3543", "#2a2430", "#1b171f"]), HALO = pal(["#a5958b", "#7c6d6a", "#54484c", "#332b31"]);
const TORSO = [1, 2, 3], HEAD = [4, 5, 6], ARMS = [7, 8, 9, 10, 11, 12, 13, 14], THIGH = [15, 16, 19, 20];
const LOOK = {
  saint: { skin: BONE, robe: RED, halo: true, on: (n) => TORSO.includes(n) || THIGH.includes(n) || n === 7 || n === 11, skirt: 1 },
  crawler: { skin: GREY, robe: RAG, on: (n) => n === 1 || n === 15 || n === 19 },
  priest: { skin: BONE, robe: RED, halo: true, on: (n) => n === 1 || THIGH.includes(n), skirt: 0.72 },
};

// ---- one of them, painted once for every pose it takes: a small picture with feet at (X0, Y0)
const GW = 72, GH = 72, X0 = 36, Y0 = 60, BOOK = new Map();
function picture(q, kind) {
  const r = posed(q); let shelf = BOOK.get(kind); if (!shelf) BOOK.set(kind, (shelf = new WeakMap()));
  let g = shelf.get(r); if (g) return g;
  g = new Uint32Array(GW * GH);
  const L = LOOK[kind], J = skeleton(q).joints, put = (x, y, c) => { x = Math.round(x) + X0; y = Math.round(y) + Y0; if (x >= 0 && y >= 0 && x < GW && y < GH) g[y * GW + x] = c; };
  const [hx, hy] = J.head, [px, py] = J.pelvis;
  if (L.halo) for (let y = -9; y <= 9; y++) for (let x = -9; x <= 9; x++) { const d = Math.hypot(x, y); if (d <= 7.4) put(hx - 1 + x, hy - 0.5 + y, d > 6.6 ? INK : d > 4.6 ? HALO[clamp(Math.floor(1.5 + (x + y) * 0.13 + (d > 5.8 ? 0.6 : 0)), 0, 3)] : HALO[3]); }
  const body = (yes) => { for (let i = 0; i < r.n; i++) { const n = r.part[i]; if (!yes(n)) continue; const x = r.xs[i], y = r.ys[i]; let t = r.tone[i]; if (rand(x, y, 7) > 0.86) t = Math.min(3, t + 1); const cloth = L.on(n); if (cloth && (x * 2 + y + 60) % 5 === 0) t = Math.min(3, t + 1); put(x, y, r.ink[i] ? INK : (cloth ? L.robe : L.skin)[t]); } };
  body(() => true);
  if (L.skirt) { // the shroud hangs from the hips, in folds, and is torn at the hem
    const len = Math.max(4, -py - 1) * L.skirt, fx = (J.ankleN[0] + J.ankleF[0]) / 2;
    for (let j = 0; j <= len; j++) { const u = j / len, cx = lerp(px, lerp(px, fx, 0.6), u), w = lerp(4.2, 7.4, u); for (let x = -Math.round(w); x <= Math.round(w); x++) { const hem = u > 0.8 && rand(x + 9, 3, 5) < (u - 0.8) * 4; if (hem) continue; const edge = Math.abs(x) >= Math.round(w) || j >= len - 0.5, f = Math.sin(x * 1.35 + u * 2) * 0.9; put(cx + x, py + j, edge ? INK : RED[clamp(Math.round(1.2 + x * 0.12 + f + u * 0.5), 0, 3)]); } }
    body((n) => ARMS.includes(n));
  }
  // a face, barely
  const f = 1.6; put(hx + f, hy - 0.4, INK); put(hx + f + 2, hy - 0.4, INK); put(hx + f + 1, hy + 2.2, INK);
  g.eye = [hx + f, hy - 0.4]; g.mouth = [hx + f + 1.5, hy + 2]; shelf.set(r, g); return g;
}

const pose = (fx, fy, bx, by, o = {}) => ({ ...STAND, fx, fy, bx, by, ...o });
const LIMP = pose(9, -14, 13, -17, { lean: 7, crouch: 4, hy: 2, ffx: 5, fbx: -5 });
const STEPS = [[6, -5, 0, 0], [0, 1, -5, 0], [-5, 6, 0, 0], [1, 0, 0, -5]].map(([ffx, fbx, a, b]) => ({ ffx, fbx, ...(a ? { ffy: a } : {}), ...(b ? { fby: b } : {}) }));
const HERO = { ...READY, crouch: 2, lean: 1, fx: 5, fy: -17, bx: 8, by: -18, ffx: 5, fbx: -5 };
const CAST = ["saint", "crawler", "heap", "priest", "hanged"], SLOT = { saint: -58, crawler: 34, heap: 78, priest: -26, hanged: 104 };

export class GraveArts extends SpearArts {
  constructor(o = {}) {
    super({ palette: meta.options.palette, seed: 21, ...o });
    Object.assign(this, { skill: "grave", legion: [], pools: [], drops: [], stains: [], spikes: [], hands: [], booms: [], slashes: [], plant: null, q: { ...HERO }, cue: 0 });
    this.marks = () => [];
  }
  get busy() { return this.st !== "idle"; }
  get alive() { return this.legion.length > 0 || this.pools.length > 0 || this.drops.length > 0 || this.booms.length > 0 || !!this.plant; }
  get gauge() { return { n: this.legion.filter((m) => m.st !== "dying").length, max: 5 }; }
  alt() { return this.press(); }
  // one after another, so that each can be seen; whoever has waited longest is ready first
  turn(m) { if (this.t < this.cue) return false; this.cue = this.t + 0.5; m.hot = 1; return true; }
  foes() { return this.marks().filter((m) => m.ref && !m.ref.pass); }
  near(x, max = 999) { let b = null, bd = max; for (const m of this.foes()) { const d = Math.abs(m.x - x); if (d < bd) { bd = d; b = m; } } return b; }
  blow(x0, y0, x1, y1, o) { return this.strike({ x0, y0, x1, y1, r: 8, push: 0, lift: 0, down: false, ...o }); }
  spray(x, y, n, v = 150, an = -Math.PI / 2, wide = 1.6) { const R = this.R; for (let i = 0; i < n; i++) { const a = an + (R.next() - 0.5) * wide, s = v * (0.25 + 0.95 * R.next() ** 1.4); this.drops.push({ x: x + R.range(-4, 4), y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, z: R.range(0, 7), big: R.next() > 0.65, t: 0 }); } }
  pool(x, w, T = 9) { this.pools.push({ x, w, T, t: 0, seed: this.R.int(1, 9999) }); }

  // ---- him
  update(dt) {
    if (this.shakeT > 0) this.shakeT -= dt;
    if (this.stop > 0) { this.stop -= dt; return; }
    this.s += dt; const s = this.s, F = this.face, R = this.R; let want = HERO, rate = 18, dark = this.legion.length ? 0.2 : 0;
    if (this.st === "idle") {
      if (this.ax) { this.face = this.ax; this.step += dt * 9; want = { ...HERO, ...STEPS[Math.floor(this.step) & 3] }; rate = 30; this.x += this.ax * WALK * dt; }
      if (this.buf) { const b = this.buf; this.buf = null; if (b.x) this.face = b.x; if (!this.legion.length) this.go("rite"); else if (this.legion.every((m) => m.st !== "rise")) this.legion.forEach((m, i) => { m.life = Math.min(m.life, i * 0.13); }); }
    } else if (this.st === "rite") {
      dark = 0.5 * smooth(0, 0.4, s); this.buf = null;
      if (s < 0.5) { // blood out of the air, into a blade
        want = { ...HERO, fx: 15, fy: -28, bx: 4, by: -17, lean: -1, crouch: 2 }; rate = 16; const j = skeleton(this.q).joints.handN; this.gem = [this.x + F * j[0], this.y + j[1]];
        if (R.chance(dt * 90)) { const g = R.range(0, TAU), d = R.range(14, 34); this.ps.spawn(P.SPARK, this.gem[0] + Math.cos(g) * d, this.gem[1] + Math.sin(g) * d, -Math.cos(g) * d * 3.6, -Math.sin(g) * d * 3.6, 0.26, this.C[3]); }
      } else if (s < 0.86) want = { ...HERO, weapon: "dagger", sa: lerp(-0.3, -1.5, smooth(0.5, 0.7, s)), fx: 12, fy: lerp(-28, -44, smooth(0.5, 0.75, s)), bx: 9, by: -26, lean: -4, crouch: 0, ffx: 7, fbx: -6 }, (rate = 26);
      else { want = { ...READY, weapon: s < 1.75 ? "dagger" : undefined, sa: 1.5, fx: 15, fy: s < 1.75 ? -9 : -14, bx: 9, by: -11, lean: 11, crouch: 12, ffx: 9, fbx: -11, toeB: true }; rate = s < 1.75 ? 90 : 16; }
      if (s >= 0.5 && this.beat !== 1) { this.beat = 1; this.gemAt = this.t; }
      if (s >= 0.9 && !this.did) {
        this.did = true; const x = this.x + F * 15; this.plant = { x, t: 0 }; this.jolt(5, 0.35); this.stop = 0.07; this.cracks.push({ x, t: this.t, seed: R.int(1, 1e6) }); this.spray(x, -2, 90, 330, -Math.PI / 2, 1.1); this.pool(x, 34, 11); this.line(x - 60, -2, x + 60, -2, 5, 0.4); this.dust(10, 1, x); this.dust(10, -1, x);
        CAST.forEach((k, i) => this.raise(k, clamp(this.x + F * SLOT[k], this.b.x0, this.b.x1), 0.25 + i * 0.14, i));
      }
      if (s > 2.15) { this.beat = 0; this.go("idle"); }
    }
    this.x = clamp(this.x, this.b.x0, this.b.x1);
    this.q = rate > 50 ? { ...want } : lerpPose(this.q, want, 1 - Math.exp(-rate * dt)); this.q.weapon = want.weapon;
    this.dark += (dark - this.dark) * (1 - Math.exp(-8 * dt));
    this.tick(dt);
  }

  // ---- them
  raise(k, x, wait, i) { this.legion.push({ k, x, y: 0, f: this.face, st: "wait", s: -wait, life: 7.2 + i * 0.45, cd: 0.15 + i * 0.12, n: 0, step: 0, q: { ...LIMP }, rot: 0, seen: new Set(), swing: 0, hot: 0, i }); }
  tick(dt) {
    this.t += dt; const R = this.R;
    for (const m of this.legion) this.mind(m, dt);
    this.legion = this.legion.filter((m) => !m.gone);
    if (this.plant) { this.plant.t += dt; if (!this.legion.length && this.plant.t > 2 && !this.plant.end) this.plant.end = this.t; if (this.plant.end && this.t - this.plant.end > 0.5) this.plant = null; }
    for (const o of this.pools) { o.t += dt; if (!this.legion.length) o.T = Math.min(o.T, o.t + 1.1); }
    this.pools = this.pools.filter((o) => o.t < o.T);
    for (const d of this.drops) { d.t += dt; d.vy += 520 * dt; d.x += d.vx * dt; d.y += d.vy * dt; if (d.y > d.z && d.vy > 0) { d.dead = true; if (this.stains.length < 260) this.stains.push({ x: d.x, y: d.z, w: d.big ? 2 : 1, t: this.t }); } }
    this.drops = this.drops.filter((d) => !d.dead); this.stains = this.stains.filter((d) => this.t - d.t < 2.6);
    for (const h of this.spikes) if (!h.hit && this.t >= h.t) { h.hit = true; this.spray(h.x, -1, 5, 170, -Math.PI / 2, 1); this.blow(h.x, -30, h.x, -4, { r: 6, push: h.f * 0.4, lift: 215, seen: h.seen }); this.jolt(1.5, 0.1); }
    this.spikes = this.spikes.filter((h) => this.t - h.t < 0.75);
    for (const h of this.hands) { const u = this.t - h.t; if (u > 0.12 && u < 0.95 && !h.ref.held && !h.ref.heavy) { const dx = h.to - h.ref.x; h.ref.x += clamp(dx, -1, 1) * Math.min(Math.abs(dx), 74 * dt); h.x = h.ref.x; if (u - h.b > 0.27) { h.b = u; this.blow(h.x - 3, -14, h.x + 3, -14, { r: 4, light: true, push: 0.1, seen: new Set() }); } } }
    this.hands = this.hands.filter((h) => this.t - h.t < 1.15);
    const live = (l) => this.t - l.t < l.T; this.lines = this.lines.filter(live); this.slashes = this.slashes.filter(live); this.booms = this.booms.filter(live); this.cracks = this.cracks.filter((c) => this.t - c.t < 1.8);
    this.ps.update(dt);
  }
  mind(m, dt) {
    const R = this.R; m.s += dt; m.hot = Math.max(0, m.hot - dt * 2);
    const go = (st) => { m.st = st; m.s = 0; m.did = false; m.seen = new Set(); };
    if (m.st === "wait") { if (m.s < 0) return; this.pool(m.x, m.k === "heap" ? 26 : 17, 10); go("rise"); this.spray(m.x, -1, 22, 210, -Math.PI / 2, 1); }
    const foe = this.near(m.x), s = m.s, dx = foe ? foe.x - m.x : 0; let want = LIMP, rate = 12;
    if (m.st === "rise") {
      const u = s / (m.k === "hanged" ? 0.5 : 0.75); want = u < 0.55 ? pose(4, -44, 11, -43, { lean: 0, crouch: 2 }) : pose(13, -10, 15, -12, { lean: 12, crouch: 9, hy: 3 }); if (s < 0.05) m.q = { ...want };
      if (R.chance(dt * 30)) this.spray(m.x + R.range(-8, 8), -1, 1, 90);
      if (u >= 1) go("act"); return void (m.q = lerpPose(m.q, want, 1 - Math.exp(-14 * dt)));
    }
    if (m.st !== "dying") { m.life -= dt; if (m.life <= 0 && (m.st === "act" || this.legion.every((q) => q.life < 0.7))) { go("dying"); return; } }
    if (m.st === "dying") { // it has nothing left, and goes to them with that
      const T = 0.62; want = Math.floor(s * 16) & 1 ? pose(-9, -34, 14, -33, { lean: -5, crouch: 4 }) : pose(-4, -39, 11, -28, { lean: -8, crouch: 6 }); rate = 40; m.hot = s / T;
      if (foe && m.k !== "hanged" && m.k !== "heap") { m.f = Math.sign(dx) || m.f; const g = Math.max(0, Math.abs(dx) - 8); m.x += Math.sign(dx) * Math.min(g, 170 * dt); m.y = -12 * Math.sin(Math.PI * clamp(s / T)); }
      if (m.k === "hanged") { m.y = 150 * (s / T) ** 2 * 0.2; m.swing *= Math.exp(-3 * dt); }
      if (R.chance(dt * 50)) this.spray(m.x + R.range(-5, 5), m.y - R.range(8, 30), 1, 80);
      if (s >= T) this.boom(m);
    } else if (m.k === "saint") {
      m.f = Math.sign(dx) || m.f;
      if (m.st === "act") { want = pose(7, -27, 9, -27, { lean: 3, crouch: 2, hy: 2 }); m.y = -2 - 1.6 * Math.sin(this.t * 3); if ((m.cd -= dt) <= 0 && foe && this.turn(m)) { go("pray"); m.at = foe.x; } }
      else { want = s < 0.32 ? pose(6, -25, 8, -25, { lean: 7, crouch: 5, hy: 3 }) : pose(1, -44, 13, -44, { lean: -5, hy: -2 }); rate = 24; m.hot = 1; m.y = -4 - 5 * smooth(0.25, 0.45, s);
        if (!m.did && s > 0.36) { m.did = true; const seen = new Set(); for (let i = 0; i < 7; i++) { const o = i - 3; this.spikes.push({ x: m.at + o * 8 + R.range(-2, 2), L: 40 - Math.abs(o) * 7 + R.range(-3, 5), a: o * 0.13, t: this.t + 0.05 + Math.abs(o) * 0.035, f: Math.sign(o) || m.f, seen, w: 3 - Math.abs(o) * 0.3 }); } }
        if (s > 0.85) { go("act"); m.cd = 1.5; } }
    } else if (m.k === "crawler") {
      if (m.st === "act") {
        if (dx) m.f = Math.sign(dx); m.step += dt * 13; const far = Math.abs(dx) > 40;
        want = { ...pose(15, -12, 17, -15, { lean: 13, crouch: 8, hy: -2 }), ...(far ? STEPS[Math.floor(m.step) & 3] : { ffx: 6, fbx: -6 }) }; rate = 26; if (far) m.x += m.f * 128 * dt;
        if ((m.cd -= dt) <= 0 && foe && !far && this.turn(m)) { go("leap"); m.sx = m.x; m.tx = foe.x - m.f * 15; }
      } else if (m.st === "leap") { const u = clamp(s / 0.2); m.x = lerp(m.sx, m.tx, u); m.y = -20 * Math.sin(Math.PI * u); want = pose(2, -42, 12, -40, { lean: 8, crouch: 2, ffx: -4, ffy: -9, fbx: -8, fby: -5 }); rate = 60; if (u >= 1) { m.y = 0; m.n = 0; go("claw"); } }
      else { const odd = m.n & 1; want = s < 0.05 ? (odd ? pose(12, -14, -6, -38, { lean: 3, crouch: 6 }) : pose(-6, -40, 13, -18, { lean: 3, crouch: 6 })) : odd ? pose(4, -18, 19, -13, { lean: 14, crouch: 9, ffx: 8, fbx: -9 }) : pose(18, -12, 5, -20, { lean: 14, crouch: 9, ffx: 8, fbx: -9 }); rate = 60;
        if (!m.did && s >= 0.05) { m.did = true; m.x += m.f * 2; for (const e of [-5, 0, 5]) this.slashes.push({ tilt: odd ? -0.5 : 0.55, sy: 0.55, back: !!odd, x: m.x + m.f * 3, y: -21 + e, f: m.f, t: this.t, R: 27, w: 3, T: 0.22 }); this.blow(m.x + m.f * 3, -22, m.x + m.f * 24, -20, { r: 11, push: m.f * 0.3, light: true, seen: m.seen }); if (foe) this.spray(foe.x, -24, 6, 130, m.f > 0 ? -0.6 : -2.5, 1.4); }
        if (s > 0.16) { if (++m.n < 4) go("claw"); else { go("act"); m.cd = 1.1; } } }
    } else if (m.k === "priest") {
      const gap = 78;
      if (m.st === "act") { m.f = Math.sign(dx) || m.f; const off = Math.abs(dx) - gap, mv = Math.abs(off) > 14; m.step += dt * 6; want = { ...LIMP, ...(mv ? STEPS[Math.floor(m.step) & 3] : {}) }; if (mv) m.x += m.f * Math.sign(off) * 38 * dt; if ((m.cd -= dt) <= 0 && foe && Math.abs(dx) < 120 && this.turn(m)) go("gorge"); }
      else if (m.st === "gorge") { want = pose(-1, -22, 8, -24, { lean: -9, crouch: 3, hy: -3 }); rate = 14; m.hot = s / 0.4; if (s > 0.4) go("pour"); }
      else { want = pose(-7, -17, 6, -15, { lean: 12, crouch: 6, hy: -2, ffx: 8, fbx: -8 }); rate = 40; m.hot = 1; m.len = Math.min(m.len ?? 0, 0) + 0;
        const g = clamp(s / 0.12), L = clamp(Math.abs(dx) + 10, 30, 130) * g; m.reach = L; const beat = Math.floor(s / 0.11);
        if (beat !== m.b) { m.b = beat; const x = m.x + m.f * L; this.blow(m.x + m.f * 12, -28, x, -20, { r: 7, push: m.f * 0.22, light: true, seen: new Set() }); this.spray(x, -18, 9, 150, m.f > 0 ? -0.9 : -2.2, 2); }
        if (s > 0.85) { m.reach = 0; go("act"); m.cd = 1.4; } }
    } else if (m.k === "hanged") {
      const p0 = m.swing; m.swing = 0.62 * Math.sin((m.ph = (m.ph ?? 0) + dt * 3.3)) * smooth(0, 1, 7.6 + m.i * 0.45 - m.life); if (foe) m.x += clamp(dx, -1, 1) * 16 * dt;
      const v = (m.swing - p0) / dt, [bx, by] = this.bob(m); if (Math.sign(v) !== m.dir) { m.dir = Math.sign(v); m.seen = new Set(); }
      if (Math.abs(v) > 0.7) this.blow(bx, by, bx - Math.sin(m.swing) * 20, by + 26, { r: 7, push: Math.sign(v) * 1.5, lift: 120, seen: m.seen }); m.v = v; return;
    } else if (m.k === "heap") {
      if ((m.cd -= dt) <= 0 && foe && this.turn(m)) { m.cd = 2.6; m.hot = 1; let i = 0; for (const e of this.foes()) if (Math.abs(e.x - m.x) < 210 && e.ref.ly > -30) this.hands.push({ x: e.x, ref: e.ref, to: m.x + (i++ - 1) * 15 * (e.x < m.x ? -1 : 1), t: this.t, b: 0, seed: R.int(1, 999) }); if (i) this.jolt(1.5, 0.12); }
    }
    m.q = lerpPose(m.q, want, 1 - Math.exp(-rate * dt)); m.x = clamp(m.x, this.b.x0, this.b.x1);
  }
  bob(m) { const L = 128 + (m.st === "rise" ? -90 * (1 - ease.outBack(clamp(m.s / 0.5))) : 0) + m.y, py = -176; return [m.x + Math.sin(m.swing) * L, py + Math.cos(m.swing) * L]; }
  boom(m) {
    const R = this.R, [bx, by] = m.k === "hanged" ? this.bob(m) : [m.x, m.y - 18], y = Math.min(-8, by + (m.k === "hanged" ? 16 : 0)); m.gone = true;
    this.booms.push({ x: bx, y, t: this.t, T: 0.62, seed: R.int(1, 9999) }); this.jolt(6, 0.32); this.spray(bx, y, 90, 330, -Math.PI / 2, 4.4); this.pool(bx, 15, 3); this.cracks.push({ x: bx, t: this.t, seed: R.int(1, 1e6) });
    for (let i = 0; i < 14; i++) this.ps.spawn(P.DUST, bx + R.range(-14, 14), y + R.range(-6, 10), R.range(-120, 120), R.range(-70, 0), R.range(0.3, 0.7), hex(i % 2 ? "#5a2a34" : "#6b5d5d"), R.range(3, 6));
    this.blow(bx - 32, y, bx + 32, y, { r: 28, push: 0, lift: 250, seen: new Set() });
    for (const e of this.foes()) if (Math.abs(e.x - bx) < 60) this.blow(e.x, e.y, e.x, e.y, { r: 1, push: Math.sign(e.x - bx) * 2, light: true, juggle: true, seen: new Set() });
  }

  // ---- drawing
  drawPools(p) {
    const C = this.C;
    for (const o of this.pools) { const g = o.w * ease.outCubic(clamp(o.t / 0.6)) * (1 - smooth(o.T - 1, o.T, o.t)), h = 2 + g * 0.16;
      for (let y = 0; y <= h; y++) { const w = g * Math.sqrt(1 - (y / (h + 0.5)) ** 2) + 2.5 * noise2(y * 0.8, o.seed, 3); for (let x = -w; x <= w; x++) { const s = noise2((o.x + x) * 0.16 + this.t * 0.5, y * 0.7, 5); p.px(o.x + x, y + 1, Math.abs(x) > w - 1.5 ? C[0] : s > 0.66 ? C[3] : s > 0.5 ? C[2] : C[1]); } } }
    for (const d of this.stains) { const a = 1 - smooth(1.6, 2.6, this.t - d.t); for (let x = -d.w; x <= d.w; x++) p.dot(d.x + x, d.y + 1, this.t - d.t < 0.12 ? C[3] : C[1], a); }
  }
  drawBack(p, area) { super.drawBack(p, area); this.drawPools(p); }
  one(p, m) {
    if (m.st === "wait") return;
    if (m.k === "hanged") return this.hang(p, m); if (m.k === "heap") return this.heap(p, m);
    const g = picture(m.q, m.k), sink = m.st === "rise" ? 46 * (1 - ease.outCubic(clamp(m.s / 0.62))) : 0, bx = Math.round(m.x), by = Math.round(m.y + sink), f = m.f, sw = m.st === "dying" ? 1 + 0.22 * smooth(0.25, 0.62, m.s) : 1, hot = m.st === "dying" ? m.s / 0.62 : 0, blink = hot > 0.35 && Math.floor(m.s * 22) & 1;
    p.glow(bx, by - 20, 34, this.C[2], 0.1 + 0.55 * hot);
    p.shade(bx - 40, by - 62 * sw, bx + 40, 1, (X, Y, out) => {
      if (Y > 0.5) return; const i = Math.round(((X - bx) * f) / sw) + X0, j = Math.round((Y - by) / sw) + Y0; if (i < 0 || j < 0 || i >= GW || j >= GH) return; const c = g[j * GW + i]; if (!c) return;
      out.c = blink && c !== INK ? this.C[4] : c; out.a = 1; });
    if (sink < 4 && !blink) { const e = m.hot > 0.05 || (this.t * 0.7 + m.i) % 2 < 1.8; if (e) for (const k of [0, 2]) p.px(bx + f * (Math.round(g.eye[0]) + k), by + Math.round(g.eye[1]), m.hot > 0.3 ? this.C[4] : this.C[3]); if (m.hot > 0.2) p.glow(bx + f * g.eye[0], by + g.eye[1], 9, this.C[3], 0.6 * Math.min(1, m.hot)); }
    if (m.k === "saint" && m.st === "pray") this.ring(p, bx - f, by + g.eye[1], 11 + 4 * Math.sin(m.s * 9), 0.8);
    if (m.k === "priest" && m.st === "pour" && m.reach) this.torrent(p, m, bx + f * g.mouth[0], by + g.mouth[1]);
  }
  ring(p, x, y, r, a) { for (let g = 0; g < TAU; g += 0.09) if (Math.floor(g * 5 + this.t * 6) % 3) p.dot(x + Math.cos(g) * r, y + Math.sin(g) * r, this.C[4], a); p.glow(x, y, r * 2.2, this.C[3], 0.35 * a); }
  torrent(p, m, x0, y0) {
    const C = this.C, L = Math.abs(m.x + m.f * m.reach - x0), fall = 14, thin = 1 - smooth(0.7, 0.85, m.s);
    for (let d = 0; d < L; d += 0.7) { const u = d / Math.max(40, L), y = y0 - 5 * Math.sin(Math.PI * u) + fall * u * u, w = (1.5 + 3.4 * Math.sqrt(u)) * thin; for (let e = -w; e <= w; e += 0.6) { const n = noise2(d * 0.13 - this.t * 24, e * 0.5 + 9, 4), q = Math.abs(e) / w; if (q > 0.55 && n < 0.42) continue; p.px(x0 + m.f * d, y + e + Math.sin(d * 0.2 - this.t * 30) * 0.7, q > 0.8 ? C[0] : n > 0.62 ? C[4] : n > 0.45 ? C[3] : C[2]); } }
    p.glow(x0 + m.f * L * 0.5, y0, 30, C[3], 0.35 * thin);
  }
  // wrapped from crown to heel, and hung
  hang(p, m) {
    const [bx, by] = this.bob(m), a = m.swing, c = Math.cos(a), s = Math.sin(a), hot = m.st === "dying" ? m.s / 0.62 : 0, blink = hot > 0.35 && Math.floor(m.s * 22) & 1, D = [hex("#aa9cb0"), hex("#82748a"), hex("#5a4d62"), hex("#382f40")];
    const at = (i, k) => [bx - s * i * -1 + c * k, by + c * i + s * k * -1 * -1 * 1 - 0];
    for (let d = -170; d < 0; d += 0.5) { const X = bx + s * d, Y = by + c * d; if (Y < -175) continue; const l = ((d % 8) + 8) % 8, side = l < 4.5; for (const k of side ? [-1.4, 1.4] : [0]) p.px(X + c * k, Y - s * k, hex(side ? "#7d5f62" : "#50393f")); }
    const lit = Math.abs(m.v ?? 0) > 1.2 && m.st === "act"; if (lit) for (let i = 1; i < 9; i++) { const q = a - (m.v * i) * 0.011, L = Math.hypot(bx - m.x, by + 176); for (let k = 8; k < 34; k += 1.5) p.dot(m.x + Math.sin(q) * (L + k), -176 + Math.cos(q) * (L + k), this.C[i < 3 ? 4 : i < 6 ? 3 : 2], 0.6 - i * 0.06); }
    p.glow(bx + s * 18, by + c * 18, 32, this.C[2], 0.08 + 0.6 * hot);
    for (let i = -0.5; i <= 42; i += 0.5) {
      const w = i < 9 ? 4.4 * Math.sqrt(Math.max(0, 1 - ((i - 4.6) / 5.2) ** 2)) + 0.4 : i < 12 ? lerp(3.4, 6.6, (i - 9) / 3) : lerp(7, 2.4, ((i - 12) / 30) ** 1.4), W1 = w * (1 + 0.25 * hot);
      for (let k = -W1 - 1; k <= W1 + 1; k += 0.5) { const e = Math.abs(k) > W1 || i > 41 || i < 0, band = (i + Math.abs(k) * 0.45) % 4.6, t = band < 0.9 ? 3 : clamp(Math.round(1 + k * 0.22 + (band > 3.6 ? -1 : 0)), 0, 2), rope = Math.abs(i - 10 - k * 0.1) < 0.6 || Math.abs(i - 26 - k * 0.12) < 0.6; const X = bx + s * i + c * k, Y = by + c * i - s * k; if (Y < 1) p.px(X, Y, e ? INK : blink ? this.C[4] : rope ? hex("#7a4a35") : D[t]); } }
    const ex = bx + s * 5, ey = by + c * 5; for (const k of [-1.6, 1.6]) p.px(ex + c * k, ey - s * k, this.C[3]); void at;
  }
  // a limb with a hand on the end, from the ground up
  limb(p, x, y, a, L, C, seed, open = 1) {
    const wob = Math.sin(this.t * 4 + seed) * 0.16, pts = []; let X = x, Y = y, g = a; for (let i = 0; i <= L; i++) { g = a + wob * (i / L) * 2 + (i > L * 0.5 ? 0.35 * Math.sin(seed) : 0); pts.push([X, Y, i / L, g]); X += Math.cos(g); Y += Math.sin(g); }
    const tips = [-0.85, -0.3, 0.2, 0.75].map((e, i) => [g + e * open, 4.6 - (i === 3 ? 1 : 0)]);
    for (const pass of [1, 0]) {
      for (const [px, py, u] of pts) { const w = lerp(2.5, 1.6, u) + pass; for (let k = -w; k <= w; k += 0.5) for (let j = -w; j <= w; j += 0.5) if (k * k + j * j <= w * w && py + j < 1) p.px(px + k, py + j, pass ? INK : C[clamp(Math.round(1.2 + (k + j) * 0.35), 0, 3)]); }
      for (const [h, l] of tips) for (let d = 0; d <= l; d += 0.5) { const w = 0.5 + pass; for (let k = -w; k <= w; k += 0.5) if (Y + Math.sin(h) * d < 1) p.px(X + Math.cos(h) * d - Math.sin(h) * k, Y + Math.sin(h) * d + Math.cos(h) * k, pass ? INK : C[d > 2.5 ? 0 : 1]); }
    }
  }
  heap(p, m) {
    const up = m.st === "rise" ? ease.outBack(clamp(m.s / 0.7)) : 1, hot = m.st === "dying" ? m.s / 0.62 : 0, k = 1 + 0.25 * hot, blink = hot > 0.35 && Math.floor(m.s * 22) & 1, x = m.x, T = [GREY, BONE, RED], red = pal(["#ff6b66", "#ff6b66", "#c8283a", "#8e1224"]);
    p.glow(x, -12, 40, this.C[2], 0.1 + 0.5 * hot + 0.2 * m.hot);
    const lump = (cx, cy, rx, ry, C, sd) => { cx = x + cx * k; cy = cy * up * k; rx *= k; ry *= k * up; for (let j = -ry - 1; j <= ry + 1; j++) for (let i = -rx - 1; i <= rx + 1; i++) { const d = (i / rx) ** 2 + (j / ry) ** 2, Y = cy + j; if (Y > 0) continue; if (d <= 1) p.px(cx + i, Y, (blink ? red : C)[clamp(Math.round(1.3 + (i / rx) * 0.8 + (j / ry) * 1.1 + ((i * 2 + j + sd) % 6 === 0 ? 0.8 : 0) + (rand(i | 0, j | 0, sd) > 0.85 ? 0.7 : 0)), 0, 3)]); else if (((i) / (rx + 1)) ** 2 + (j / (ry + 1)) ** 2 <= 1) p.px(cx + i, Y, INK); } };
    const arm = (dx, dy, a, L, c, sd) => this.limb(p, x + dx * k, dy * up, a, L * up * (1 + 0.25 * m.hot), blink ? red : T[c], sd, 1);
    arm(-9, -10, -2.2, 17, 0, 1); arm(3, -16, -1.75, 19, 1, 2); arm(11, -9, -0.95, 17, 2, 3);
    lump(-10, -5, 11, 7, RED, 3); lump(10, -5, 12, 7, GREY, 5); lump(0, -12, 10, 7, BONE, 8);
    lump(-3, -18, 4.4, 4.6, GREY, 1); if (up > 0.9) for (const e of [-4.5, -1.5]) p.px(x + e * k, -18.5 * k, this.C[m.hot > 0.2 ? 4 : 3]);
    lump(13, -10, 4, 4, BONE, 2); lump(-2, -3, 12, 5, RED, 6);
    arm(-14, -4, -2.75, 14, 1, 4); arm(6, -7, -1.3, 13, 0, 5); arm(16, -3, -0.35, 12, 0, 6);
  }
  drawLegion(p) {
    const C = this.C, t = this.t;
    if (this.plant) { // the dagger, still standing where he left it
      const o = this.plant, e = o.end ? clamp((t - o.end) / 0.5) : 0, x = Math.round(o.x); if (o.t > 0.86 || this.st !== "rite") for (let y = -13; y <= 0; y++) for (let k = -2; k <= 2; k++) { if (e && rand(k + 3, y + 20, 2) < e * 1.2) continue; const c = y < -11 ? (Math.abs(k) < 2 ? "#c9a24a" : 0) : y < -6 ? (Math.abs(k) < 1 ? "#5a2a30" : Math.abs(k) === 1 ? "#2c1016" : 0) : y === -6 ? "#c9a24a" : k === 0 ? "#ffe0d8" : k === 1 ? "#c8283a" : 0; if (c) p.px(x + k, y, hex(c)); } p.glow(x, -5, 20 + 4 * Math.sin(t * 6), C[3], 0.4 * (1 - e)); }
    const order = { hanged: 0, heap: 1, saint: 2, priest: 3, crawler: 4 };
    for (const m of [...this.legion].sort((a, b) => order[a.k] - order[b.k])) this.one(p, m);
    for (const h of this.spikes) { const u = t - h.t; if (u < 0) continue; const L = h.L * ease.outBack(clamp(u / 0.09)) * (1 - smooth(0.5, 0.75, u)), c = Math.sin(h.a), s = -Math.cos(h.a); for (const pass of [1, 0]) for (let d = 0; d <= L; d += 0.5) { const w = h.w * (1 - (d / L) ** 1.6) + pass; for (let k = -w; k <= w; k += 0.5) { const Y = s * d + c * k; if (Y < 1) p.px(h.x + c * d - s * k, Y, pass ? INK : d < L * 0.3 ? C[k < 0 ? 2 : 1] : BONE[k < -w * 0.2 ? 0 : k < w * 0.4 ? 1 : 2]); } } if (u < 0.15) p.glow(h.x, -L * 0.5, 16, C[4], 0.5); }
    for (const h of this.hands) { const u = t - h.t, g = smooth(0, 0.12, u) * (1 - smooth(0.95, 1.15, u)); for (let i = 0; i < 4; i++) this.limb(p, h.x + (i - 1.5) * 6, 0, -Math.PI / 2 + (1.5 - i) * 0.26, (13 + rand(h.seed, i) * 11) * g, [GREY, BONE, RED, GREY][(h.seed + i) % 4], h.seed + i * 2, 0.7); for (let i = 0; i < 5; i++) p.dot(h.x + (i - 2) * 6, -rand(i, Math.floor(t * 20)) * 5, C[3], g); }
    for (const l of this.lines) this.lens(p, l);
    for (const c of this.slashes) KatanaArts.prototype.crescent.call(this, p, c);
    for (const d of this.drops) { p.line(d.x - d.vx * 0.02, d.y - d.vy * 0.02, d.x, d.y, (q) => (q > 0.6 ? C[3] : C[2]), 1); if (d.big) { p.px(d.x + 1, d.y, C[2]); p.px(d.x, d.y + 1, C[1]); p.px(d.x + 1, d.y + 1, C[1]); } }
    for (const b of this.booms) this.burst(p, b);
    this.ps.draw(p);
  }
  burst(p, b) {
    const C = this.C, u = (this.t - b.t) / b.T, e = ease.outCubic(u), a = 1 - u;
        const r = 20 + 44 * e; if (u < 0.75) p.shade(b.x - r, b.y - r, b.x + r, Math.min(2, b.y + r), (X, Y, out) => { const dx = X - b.x, dy = Y - b.y, d = Math.hypot(dx, dy) / r, n = noise2(dx * 0.12 + b.seed, dy * 0.12 - u * 4, 6), v = 1.25 - d - u * 1.15 + (n - 0.5) * 0.9; if (d > 1 || v < 0.12) return; out.c = v > 1.05 ? WHITE : v > 0.85 ? C[5] : v > 0.62 ? C[4] : v > 0.4 ? C[3] : v > 0.24 ? C[2] : C[1]; out.a = 1; });
    const R = 76 * e; for (let g = 0; g < TAU; g += 0.5 / R) { const y = b.y + Math.sin(g) * R * 0.72; if (y < 2) for (let k = 0; k < 3 * a; k++) p.dot(b.x + Math.cos(g) * (R - k), y, C[k ? 3 : 4], a * 1.2); }
    for (let i = 0; i < 13; i++) { const g = rand(b.seed, i, 1) * TAU, v = 60 + 130 * rand(b.seed, i, 2), T = u * b.T, x = b.x + Math.cos(g) * v * T, y = b.y - Math.abs(Math.sin(g)) * v * T + 210 * T * T, h = g + T * 14 * (i & 1 ? 1 : -1), L = 2 + 3 * rand(b.seed, i, 3); if (y < 1) for (let d = -L; d <= L; d += 0.5) { p.px(x + Math.cos(h) * d, y + Math.sin(h) * d, BONE[Math.abs(d) > L - 1 ? 0 : 1]); } }
    p.glow(b.x, b.y, 80, C[4], 0.9 * a * a);
  }
  draw(p, alone = true) {
    if (alone) this.drawLegion(p);
    const r = posed(this.q), tx = p.tx, ty = p.ty, fx = p.fx;
    p.tx = Math.round(p.toX(this.x, this.y)); p.ty = Math.round(p.toY(this.x, this.y)); p.fx = fx * this.face;
    for (let i = 0; i < r.n; i++) p.px(r.xs[i], r.ys[i], r.color[i]);
    p.tx = tx; p.ty = ty; p.fx = fx;
    if (this.st === "rite" && this.gem) { const [gx, gy] = this.gem, u = this.s; if (u < 0.5) { const rr = 4.5 * smooth(0.05, 0.45, u); for (let y = -rr; y <= rr; y += 0.5) for (let x = -rr; x <= rr; x += 0.5) if (x * x + y * y <= rr * rr) p.px(gx + x + this.face * 2, gy + y + Math.sin(u * 40) * 0.5, x + y < -rr * 0.5 ? this.C[4] : this.C[2]); p.glow(gx, gy, 26 * smooth(0, 0.5, u), this.C[3], 0.7); } else if (u < 0.75) sparkle(p, gx + this.face * 4, gy - 8, 15 * (1 - (u - 0.5) / 0.25), WHITE, this.C[4], 0.8); }
  }
}

export function create(o) {
  const m = new GraveArts({ ...o, x: -30, bounds: { x0: -90, x1: 210, y0: -130 } }), T = meta.duration, foe = [40, 96, 150].map((x) => ({ x, ly: 0 }));
  m.marks = () => foe.map((f) => ({ x: f.x, y: -27, ref: f }));
  let t = 0, on = false;
  return {
    update(dt) { t += dt; if (!on && t > 0.3) { on = true; m.press(); } m.update(dt); },
    drawBack(p) { p.fade *= 1 - smooth(T - 0.35, T - 0.03, t); m.drawBack(p, [-OX, -OY, W, H]); },
    draw(p) { p.fade *= 1 - smooth(T - 0.35, T - 0.03, t); m.draw(p); },
  };
}
