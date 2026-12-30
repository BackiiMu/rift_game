// The two great ones, to be used in a game: the black hand and its hole (abyss-hand.js), and the blossom cut (sakura-iaido.js).
// Those files draw them as functions of time; here they are aimed, sized to the screen, and do something to whoever is there.
//
//   const m = new GrandArts({ x: 0, bounds: { x0: -230, x1: 230, y0: -130 } });
//   m.skill = "hole";                // or "bloom"
//   m.strike = (hit) => number; m.marks = () => [{ x, y, ref }];   // as for the others; ref: { x, ly, lvy, held, spin, heavy }
//   m.onSnap = (refs) => {};         // the hole has let these go
//   m.view = [w, h, camX, floorY];   // every frame: the screen, the world x at its left edge, how far down the floor is
//   m.drawFoe = (p, ref) => {};      // draws one that's caught (ref.spin: { ang, k }), before the hole or behind it
//   m.slow                           // 1, or less while the blossom holds the world still: slow everything else by it
import { hex, clamp, lerp, smooth, rand, lerpPose, posed, READY } from "../../core/index.js";
import { SpearArts } from "./spear-arts.js";
import * as hole from "./abyss-hand.js";
import * as bloom from "./sakura-iaido.js";

export const meta = {
  name: "Two great arts",
  desc: "The abyss hand's black hole and the sakura cut, one after the other, as a game would use them.",
  tags: ["black hole", "sakura", "iaido", "gravity", "petals", "ultimate", "screen", "one-shot"],
  size: [320, 180], origin: [100, 150], duration: 12, loop: false, fps: 30, bg: "ground",
  options: { palette: ["#1b2538", "#40557a", "#7f9ac2", "#b7cbe4", "#e4edf8", "#ffffff"], seed: 5 },
};
const WALK = 92, EASY = { ...READY, crouch: 2, lean: 1, fx: 5, fy: -17, bx: 8, by: -18, ffx: 5, fbx: -5 };
const STEPS = [[5, -5, 0, 0], [0, 1, -6, 0], [-5, 6, 0, 0], [1, 0, 0, -6]].map(([ffx, fbx, a, b]) => ({ ffx, fbx, ...(a ? { ffy: a } : {}), ...(b ? { fby: b } : {}) }));
// a game can't wait as long as a film: the wind-up runs faster
const PACE = { hole: (t) => (t < hole.HUNCH ? 2.2 : t < hole.OPEN ? 1.65 : t < hole.SNAP ? 1 : 1.3), bloom: (t) => (t < bloom.GRIP ? 1.8 : t < bloom.CLICK ? 1.5 : 1) };
const HOLE_END = 7.8;

export class GrandArts extends SpearArts {
  constructor(o = {}) {
    super(o);
    Object.assign(this, { skill: "hole", q: { ...EASY }, T: 0, act: null, held_: [], view: [320, 180, this.x - 160, 150], over: null });
    this.marks = () => []; this.drawFoe = () => {};
  }
  get busy() { return this.st !== "idle"; }
  get gauge() { return { n: this.st === "idle" ? 1 : 0, max: 1 }; }
  get slow() { return this.act === "bloom" ? clamp(bloom.RATE(this.T), 0.08, 1) : 1; }
  get disc() { return this.act === "hole" && this.T > hole.BREAK && this.T < hole.REST ? { x: this.x + this.dir * hole.HOLE.x } : null; }
  get shake() {
    const a = this.act === "hole" ? hole.shakeAt(this.T) : this.act === "bloom" && this.T >= bloom.DRAW ? 6 * Math.max(0, 1 - (this.T - bloom.DRAW) / 0.35) + (this.T > bloom.STORM && this.T < bloom.STORM + 0.8 ? 1.4 : 0) : 0, f = Math.floor(this.T * 40);
    return [Math.round(Math.sin(f * 2.4) * a), Math.round(Math.cos(f * 3.7) * a * 0.7)];
  }
  get lingering() { return !!this.over; }
  alt() { return this.press(); }
  foes() { return this.marks().filter((m) => m.ref && !m.ref.pass); }
  letGo() { for (const c of this.held_) { c.ref.held = false; c.ref.spin = null; } this.held_ = []; }
  bang(x0, y0, x1, y1, o) { return this.strike({ x0, y0, x1, y1, r: 8, push: 0, lift: 0, down: false, seen: new Set(), ...o }); }
  start() {
    this.act = this.skill; this.T = this.act === "bloom" ? bloom.FORM - 0.05 : 0.2; this.dir = this.face; this.over = null; this.mark = {}; this.go("act");
    if (this.act === "hole") { // in the thick of them, but on the screen and in the yard
      const far = this.view[0] < 260 ? 92 : 134; let n = 0, sum = 0; for (const m of this.foes()) { const d = (m.x - this.x) * this.dir; if (d > 40 && d < far + 60) { n++; sum += d; } }
      hole.HOLE.x = clamp(n ? sum / n : far, 78, far); const room = this.dir > 0 ? this.b.x1 - this.x : this.x - this.b.x0; if (room < hole.HOLE.x) hole.HOLE.x = Math.max(60, room);
    }
  }
  once(k) { if (this.mark[k]) return false; return (this.mark[k] = true); }

  update(dt) {
    if (this.stop > 0) { this.stop -= dt; return; }
    this.t += dt; this.s += dt; let want = EASY, rate = 18; this.linger(dt);
    if (this.st === "idle") {
      if (this.ax) { this.face = this.ax; this.step += dt * 9; want = { ...EASY, ...STEPS[Math.floor(this.step) & 3] }; rate = 30; this.x += this.ax * WALK * dt; }
      if (this.buf) { const b = this.buf; this.buf = null; if (b.x) this.face = b.x; this.start(); }
    } else { this.buf = null; this.T += dt * PACE[this.act](this.T); if (this.act === "hole") this.pull(dt); else this.cut(dt); }
    this.x = clamp(this.x, this.b.x0, this.b.x1);
    this.q = lerpPose(this.q, want, 1 - Math.exp(-rate * dt)); this.ps.update(dt);
  }
  linger(dt) { if (this.over && (this.over.T += dt) > bloom.meta.duration) this.over = null; }
  // ---- the hole
  pull() {
    const T = this.T, F = this.dir, H = hole.HOLE, hx = this.x + F * H.x;
    if (T >= hole.BREAK && this.once("break")) this.bang(this.x - 10, -24, this.x + 10, -24, { r: 14, push: F * 0.8 });
    if (T >= hole.OPEN && this.once("open")) this.foes().forEach((m, i) => { const l = (m.x - this.x) * F; if (Math.abs(l - H.x) < 270 && !m.ref.held && !m.ref.heavy) this.held_.push({ ref: m.ref, x0: l, y0: m.ref.ly, i }); });
    if (T >= hole.OPEN && T < hole.SNAP) {
      const e = Math.floor((T - hole.OPEN) / 0.26), beat = e !== this.mark.e; this.mark.e = e;
      if (beat) this.bang(hx, H.y, hx, H.y, { r: 40, light: true });
      for (const c of this.held_) { const s = hole.pullAt(T, c.x0, c.i), r = c.ref; r.held = s.held > 0; r.x = this.x + F * s.x; r.ly = s.held > 0 ? s.y + 7 * s.held + c.y0 * (1 - s.held) : r.ly; r.spin = s.held > 0 ? { ang: s.ang * F, k: s.k, front: s.held > 0.5 } : null; if (beat && s.held > 0.6) this.bang(r.x, r.ly - 26, r.x, r.ly - 26, { r: 1, light: true, push: 0.2 }); }
    }
    if (T >= hole.SNAP && this.once("snap")) {
      const c = this.held_; this.letGo(); c.forEach(({ ref }, i) => { ref.x = hx + (i - (c.length - 1) / 2) * 24; ref.ly = Math.min(-20, H.y + 30); });
      this.bang(hx - 30, H.y, hx + 30, H.y, { r: 60, push: 0, lift: 190 }); c.forEach(({ ref }, i) => { ref.lvy = -170 - (i % 3) * 40; ref.omega = (i % 2 ? 1 : -1) * 4; }); this.onSnap?.(c.map((q) => q.ref));
    }
    if (T >= HOLE_END) { this.act = null; this.q = { ...EASY, crouch: 6, lean: 8 }; this.go("idle"); }
  }
  // ---- the cut, and what comes after it
  cut() {
    const T = this.T, F = this.dir;
    if (T >= bloom.DRAW && this.once("draw")) { this.bang(this.x - F * 50, -40, this.x + F * this.view[0], -30, { r: 48, push: F * 2.6, lift: 210 }); this.stop = 0.05; }
    if (T >= bloom.STORM) {
      const head = bloom.front(T); this.mark.s ??= new Map();
      for (const m of this.foes()) { const l = (m.x - this.x) * F, last = this.mark.s.get(m.ref) ?? -1; if (head > l && head - 620 < l && T - last > 0.09) { this.mark.s.set(m.ref, T); this.bang(m.x, m.y, m.x, m.y, { r: 1, light: true, juggle: true, push: F * 0.7, lift: 70 }); if (!m.ref.held && !m.ref.heavy) m.ref.x = clamp(m.ref.x + F * 3.5, this.b.x0, this.b.x1); } }
      if (bloom.passed(T)) { this.over = { T, x: this.x, dir: F }; this.act = null; this.x += F * 9; this.q = { ...EASY, crouch: 5, lean: 4 }; this.go("idle"); }
    }
  }

  // ---- drawing: the painter stands at his feet, turned the way he faces
  frame(p, x, dir) { const [w, h, left, floor] = this.view, sx = Math.round(x) - left; p.tx = Math.round(x); p.ty = 0; p.fx = dir; return [w, h, dir > 0 ? sx : w - sx, floor]; }
  part(p, mod, fn, T, x, dir, extra) { const s = [p.tx, p.ty, p.fx], view = this.frame(p, x, dir); mod[fn](p, T, { ...mod.meta.options, scene: false, zoom: false, view, ...extra }); [p.tx, p.ty, p.fx] = s; }
  mine() { return { enemies: (p, front) => { const s = [p.tx, p.ty, p.fx]; p.tx = 0; p.ty = 0; p.fx = 1; for (const c of this.held_) if (c.ref.spin && c.ref.spin.front === front) this.drawFoe(p, c.ref); [p.tx, p.ty, p.fx] = s; } }; }
  drawBack(p, area) { super.drawBack(p, area); if (this.act) this.part(p, this.act === "hole" ? hole : bloom, "drawBack", this.T, this.x, this.dir); }
  drawOver(p) { if (this.over) this.part(p, bloom, "draw", this.over.T, this.over.x, this.over.dir); }
  draw(p) {
    const gone = this.act === "bloom" && this.T >= bloom.GONE;
    if (!this.act || gone) { const r = posed(gone ? { ...EASY, crouch: 5, lean: 4 } : this.q), s = [p.tx, p.ty, p.fx]; p.tx = Math.round(this.x + (gone ? this.dir * 9 : 0)); p.ty = 0; p.fx = this.act ? this.dir : this.face; for (let i = 0; i < r.n; i++) p.px(r.xs[i], r.ys[i], r.color[i]); [p.tx, p.ty, p.fx] = s; }
    if (this.act) this.part(p, this.act === "hole" ? hole : bloom, "draw", this.T, this.x, this.dir, this.act === "hole" ? this.mine() : null);
    this.drawOver(p); this.ps.draw(p);
  }
}

export function create(o) {
  const m = new GrandArts({ ...o, x: -30, bounds: { x0: -90, x1: 210, y0: -130 } }); m.view = [320, 180, -100, 150]; let t = 0, n = 0;
  return {
    update(dt) { t += dt; if (n === 0 && t > 0.2) { n = 1; m.press(); } if (n === 1 && t > 6.6) { n = 2; m.skill = "bloom"; m.press(); } m.update(dt); },
    drawBack(p) { p.fade *= 1 - smooth(11.6, 11.95, t); m.drawBack(p, [-100, -150, 320, 180]); },
    draw(p) { p.fade *= 1 - smooth(11.6, 11.95, t); m.draw(p); },
  };
}
