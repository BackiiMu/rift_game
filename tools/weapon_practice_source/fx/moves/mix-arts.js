// Every blow a different weapon. One button: spear, bow, chain, fists, sword, double blade, greatsword, bare hands too, round and round, each doing what suits the moment:
// on the floor or off it, with the arrows up, down or left alone. Holding always ends in the greatsword; alt runs a whole string.
//
//   const m = new MixArts({ x: 0, bounds: { x0: -230, x1: 230, y0: -130 } });
//   m.foes = () => [{ x, y, ref }];  // where they are (feet): he turns to the nearest and steps in
//   m.onSwap = (weapon, x, y, face) => {};   // he has just put this one away (if anyone wants to know)
//   m.aim(x, y); m.press(); m.release(); m.alt(); m.update(dt); m.drawBack(p); m.draw(p);
// and give its weapons (m.spear, m.great, m.twin, m.chain, m.fist: strike; m.chain, m.fist: catch, marks; m.bow: touch, marks; m.sword: onCut, onEcho) their callbacks.
import { hex, clamp, smooth, sparkle, WHITE } from "../../core/index.js";
import { SpearArts } from "./spear-arts.js";
import { GreatArts } from "./great-arts.js";
import { TwinArts } from "./twin-arts.js";
import { ChainArts } from "./chain-arts.js";
import { FistArts } from "./fist-arts.js";
import { BowArts } from "./bow-arts.js";
import { IaidoDash } from "./iaido-dash.js";

const W = 320, H = 180, OX = 110, OY = 150;
export const meta = {
  name: "Seven weapons",
  desc: "Every blow a different weapon: spear, bow, chain, fists, sword, double blade, greatsword, on the floor and in the air, ending on a cut that lands after he has sheathed.",
  tags: ["combo", "weapon switch", "spear", "bow", "katana", "greatsword", "ultimate", "trail", "one-shot"],
  size: [W, H], origin: [OX, OY], duration: 7.6, loop: false, fps: 30, bg: "ground",
  options: { palette: ["#1b2538", "#40557a", "#7f9ac2", "#b7cbe4", "#e4edf8", "#ffffff"], seed: 11 },
};


export const ORDER = ["spear", "bow", "chain", "fist", "sword", "twin", "great"];
// alt: the whole string, weapon and move
const RUSH = [["spear", "thrusts"], ["bow", "hop"], ["chain", "hook"], ["fist", "barrage"], ["sword", "dash"], ["twin", "split"], ["great", "turn"], ["spear", "launch"], ["bow", "fan"], ["sword", "dash"], ["twin", "flow"], ["great", "wheel"], ["fist", "air2"], ["twin", "drill"], ["great", "over"], ["chain", "orbit"], ["fist", "palm"], ["twin", "helix"], ["sword", "dash"], ["sword", "dash"]];

export class MixArts {
  constructor(o = {}) {
    this.spear = new SpearArts(o); this.great = new GreatArts(o); this.twin = new TwinArts(o); this.chain = new ChainArts(o); this.fist = new FistArts(o); this.bow = new BowArts(o); this.sword = new IaidoDash(o);
    this.spear.skill = "combo"; this.great.skill = "gcombo"; this.twin.skill = "tcombo"; this.chain.skill = "hook"; this.sword.quick = true;
    this.all = [this.spear, this.bow, this.chain, this.fist, this.sword, this.twin, this.great];
    this.m = this.spear; this.w = "spear";
    Object.assign(this, { i: 0, round: 0, queue: [], rush: null, held: false, heldT: 0, ax: 0, ay: 0, t: 0, kind: "", count: 0, pull: null, swapT: 9, rest: 0, skill: "mix" });
    this.foes = () => [];
    for (const m of this.all) if (m !== this.m) this.retire(m);
  }
  // it stands where its weapon stands
  get x() { return this.m.x; } set x(v) { this.m.x = v; }
  get y() { return this.m.y; } set y(v) { this.m.y = v; }
  get face() { return this.m.face; } set face(v) { this.m.face = v; }
  get vy() { return this.m.vy; } set vy(v) { this.m.vy = v; }
  get st() { return this.m.st; }
  get stop() { return this.m.stop; }
  get shake() { return this.m.shake; }
  get ps() { return this.m.ps; }
  get air() { return this.m.y < -1; }
  get busy() { return this.m.st !== "idle" || this.queue.length > 0 || !!this.rush; }
  get gauge() { return { n: (this.i % ORDER.length) + 1, max: ORDER.length }; }
  /** The weapon the next press will bring out. */
  get upNext() { return ORDER[this.i % ORDER.length]; }

  aim(x, y) { this.ax = Math.sign(x); this.ay = Math.sign(y); this.m.aim(this.rush ? 0 : this.ax, this.rush ? 0 : this.ay); }
  press() { this.held = true; this.heldT = 0; if (this.rush) return false; if (this.queue.length < 2) this.queue.push({ x: this.ax, y: this.ay, t: this.t }); return true; }
  release() { this.held = false; this.great.held = false; }
  alt() { if (this.rush) return false; this.queue = []; this.rush = RUSH.slice(); this.aim(0, 0); return true; }

  // put a weapon away: its arrows, cuts and dust finish without him
  retire(m) {
    m.letGo?.();
    m.aim(0, 0); m.held = false; m.buf = null; m.y = 0; m.vy = 0; m.vx = 0; m.stop = 0; m.shakeT = 0; m.asked = 0; m.st = "idle"; m.s = 0; m.showBody = false;
    if (m === this.sword) { m.sword = 0; m.lock = null; }
    if (m.spear) m.spear = { st: "hand" };
  }
  take(w) {
    const a = this.m, b = this[w], was = this.w;
    this.w = w;
    if (a === b) return b;
    const { x, y, face } = a, vy = a.vy || 0;
    this.onSwap?.(was, x, y, face);
    this.retire(a);
    Object.assign(b, { x, y, face, vy, showBody: true, dark: Math.max(b.dark, a.dark) });
    a.dark = 0;
    this.m = b; this.swapT = 0;
    return b;
  }
  nearest(range = 190) {
    let best = null, bd = range;
    for (const f of this.foes()) { const d = Math.hypot(f.x - this.x, (f.y - this.y) * 0.7); if (d < bd) { bd = d; best = f; } }
    return best;
  }
  // which move suits: [on the floor, up, down] and [in the air, up, down]
  choose(w, b) {
    const odd = this.round % 2;
    if (this.air) return { spear: ["thrusts", "launch", "slam"], bow: ["fan", "fan", "fandown"], chain: ["cut", "reap", "plunge"], fist: ["air2", "dragon", "axe"], sword: ["dash", "dash", "dash"], twin: ["flow", "helix", "drill"], great: ["wheel", "wheel", "dive"] }[w][b.y < 0 ? 1 : b.y > 0 ? 2 : 0];
    return { spear: [odd ? "whirl" : "thrusts", "launch", "vault"], bow: [odd ? "fan" : "hop", "hopup", "fan"], chain: [odd ? "orbit" : "hook", "reap", "sweep"], fist: [odd ? "palm" : "barrage", "dragon", "sweep"], sword: ["dash", "dash", "dash"], twin: [odd ? "both" : "split", "helix", "roll"], great: [odd ? "over" : "turn", "rise", "wave"] }[w][b.y < 0 ? 1 : b.y > 0 ? 2 : 0];
  }
  begin(w, kind, b = { x: 0, y: 0 }) {
    const m = this.take(w), foe = this.nearest();
    m.aim(b.x, b.y);
    if (b.x) m.face = b.x; else if (foe && Math.abs(foe.x - m.x) > 3) m.face = Math.sign(foe.x - m.x);
    this.kind = kind; this.count = 0; this.pull = null; m.stop = 0;
    // step in to where the blow will land
    const want = { thrusts: 40, whirl: 26, launch: 32, turn: 30, over: 42, rise: 30, wheel: 22, slam: 16, dive: 30, flow: 28, split: 32, both: 34, helix: 12, drill: 18, roll: 46, cut: 28, reap: 26, barrage: 22, palm: 22, dragon: 18, sweep: w === "fist" ? 22 : 0, air2: 20, axe: 14 }[kind];
    if (want && foe && Math.sign(foe.x - m.x) === m.face) {
      const dx = foe.x - m.face * want - m.x, dy = this.air && foe.y < -12 ? clamp(foe.y + 6 - m.y, -34, 34) : 0;
      if (Math.abs(dx) < 130) this.pull = { dx: Math.sign(dx) === m.face || Math.abs(dx) > 14 ? dx : 0, dy, t: 0.08 };
    }
    m.seen = new Set(); m.did = false; m.n = 0; m.s = 0;
    if (w === "spear") m.go({ thrusts: "thrust", whirl: "spin", launch: "launch", vault: "vault", slam: "slam" }[kind]);
    else if (w === "chain") { m.rope = null; m.w.x = m.x; m.w.y = m.y - 24; m.w.pts = []; if (kind === "hook") m.cast(b); else if (kind === "reap") { m.rise = 0; m.reap(); } else m.go(kind); }
    else if (w === "fist") { m.slide = null; m.lv = kind === "palm" ? 1 : 0; m.rise = 0; if (kind === "dragon") m.uppercut(); else m.go(kind); m.slide = null; }
    else if (w === "twin") { m.last = -9; if (kind === "helix") m.rise = 0; m.go(kind); }
    else if (w === "great") { m.yaw = 0; if (kind === "turn") m.n = 2; m.go({ turn: "cut", over: "over", rise: "rise", wave: "wave", wheel: "wheel", dive: "dive", charge: "charge" }[kind]); if (kind === "charge") { m.level = 0; m.held = true; } }
    else if (w === "bow") {
      m.asked = 1;
      if (kind === "hop" || kind === "hopup") { m.aim(b.x ? -b.x : 0, kind === "hopup" ? -1 : 0); m.done = 2; m.hop(); if (kind === "hopup") m.hx = -m.face * 30; m.aim(0, 0); }
      else {
        // straight at them if they are up there
        let a = kind === "fandown" ? 0.8 : foe && !b.y ? Math.atan2(foe.y - 26 - (m.y - 28), Math.max(20, Math.abs(foe.x - m.x))) : b.y < 0 ? -0.7 : 0;
        m.fan = { a: clamp(a, -1.2, 1), n: this.air ? 5 : 3, gap: this.air ? 0.09 : 0.12 }; m.shot = false; m.go("snap");
      }
    } else {
      // through the nearest, wherever they are, or the way the arrows say
      let v;
      if (!b.x && !b.y && foe) { const gx = foe.x - m.x || m.face, dx = Math.sign(gx) * Math.max(46, Math.abs(gx)), dy = this.air || foe.y < -20 ? clamp(foe.y - m.y, -0.6 * Math.abs(dx), 0.6 * Math.abs(dx)) : 0, l = Math.hypot(dx, dy) || 1; v = [dx / l, dy / l]; m.reach = clamp(l + 52, 80, 170); }
      else { let y = b.y; if (y > 0 && !this.air) y = 0; const x = b.x || (y ? m.face : m.face), l = Math.hypot(x, y); v = [x / l, y / l]; m.reach = 118; }
      if (m.y > -26 && v[1] >= 0) { m.y = 0; v = [Math.sign(v[0]) || m.face, 0]; }
      m.lock = v; m.asked = m.done = 0; m.asked = 1; m.sword = 1; m.go("ready");
    }
  }
  // may the next weapon cut in now?
  open() {
    const m = this.m, s = m.s, st = m.st;
    if (st === "idle" || st === "air") return true;
    switch (this.w) {
      case "spear": return st === "thrust" ? this.count >= 2 && s > 0.1 : st === "spin" ? s > 0.38 : st === "over" ? s > 0.08 : st === "land" ? s > 0.1 : false;
      case "chain": return st === "cut" ? s > 0.14 : st === "orbit" ? s > 0.36 : st === "home" || st === "arrive" ? s > 0.04 : st === "back" ? s > 0.08 : st === "reap" ? s > 0.17 : st === "sweep" ? s > 0.36 : st === "land" ? s > 0.12 : false;
      case "fist": return st === "smash" ? s > 0.2 : st === "palm" ? s > 0.24 : st === "dragon" ? s > 0.18 : st === "air2" ? s > 0.16 : st === "sweep" ? s > 0.17 : st === "land" ? s > 0.11 : false;
      case "twin": return st === "flow" ? this.count >= 1 && s > 0.15 : st === "split" ? s > 0.6 : st === "both" ? s > 0.48 : st === "roll" ? s > 0.36 : st === "helix" ? s > 0.4 : st === "land" ? s > 0.12 : false;
      case "great": return st === "cut" ? s > 0.42 : st === "over" ? s > 0.46 : st === "rise" ? s > 0.3 : st === "wheel" ? s > 0.31 : st === "land" ? s > 0.2 : st === "wave" ? s > 0.34 : st === "cleave" ? s > 0.44 : false;
      case "bow": return st === "hop" ? m.shot && s > 0.27 : st === "land" || (st === "snap" && s > 0.19) || (st === "loose" && s > 0.1);
      default: return (st === "after" && s > 0.09) || (st === "sheathe" && s > 0.05) || st === "rest";
    }
  }
  update(dt) {
    const m = this.m;
    if (m.stop > 0) { m.update(dt); return; } // the blow holds everything
    this.t += dt; this.swapT += dt;
    if (this.held) this.heldT += dt;
    if (this.w === "spear" && m.st === "thrust" && this.count < 2 && m.s > 0.095) { this.count++; m.n++; m.go("thrust"); }
    if (this.w === "twin" && m.st === "flow" && this.count < 1 && m.s > 0.15) { this.count++; m.last = this.t; m.go("flow"); }
    if (this.open()) {
      this.queue = this.queue.filter((b) => this.t - b.t < 0.9);
      if (this.rush) {
        const r = this.rush.shift();
        if (r) this.begin(...r); else { this.rush = null; this.i = 0; this.round = 0; }
      } else if (this.held && this.heldT > 0.3 && !this.air) { this.queue = []; this.begin("great", "charge", { x: this.ax, y: 0 }); this.i = 0; this.heldT = -9; }
      else if (this.queue.length) {
        const b = this.queue.shift(), w = ORDER[this.i % ORDER.length];
        this.begin(w, this.choose(w, b), b);
        if (++this.i % ORDER.length === 0) this.round++;
        this.rest = 0;
      } else if (m.st === "idle") { if ((this.rest += dt) > 1.6 && this.i) { this.i = 0; this.round = 0; } } // a pause starts the round again
    }
    if (this.pull) { const q = this.pull, k = Math.min(dt, q.t) / 0.08; this.m.x += q.dx * k; this.m.y = Math.min(this.m.y + q.dy * k, this.air ? -2 : 0); if ((q.t -= dt) <= 0) this.pull = null; }
    for (const a of this.all) a.update(dt);
  }
  drawBack(p, area) { for (const a of this.all) a.drawBack(p, area); }
  draw(p) {
    for (const a of this.all) {
      if (a === this.m) continue;
      if (a === this.bow) { for (const r of a.arrows) { a.trail(p, r); a.arrow(p, r); } a.ps.draw(p); }
      else if (a === this.sword) a.draw(p);
      else if (a === this.chain || a === this.fist) a.fx(p);
      else { a.drawTrails(p); if (a.waves) for (const w of a.waves) a.drawWave(p, w); a.ps.draw(p); }
    }
    this.m.draw(p);
    if (this.swapT < 0.16) { const u = this.swapT / 0.16; sparkle(p, this.x + this.face * 12, this.y - 24, 9 * (1 - u), WHITE, hex("#b7cbe4"), 0.5); } // one weapon for another
  }
}

export function create(o) {
  const m = new MixArts({ ...o, x: -60, bounds: { x0: -95, x1: 195, y0: -130 } }), D = meta.duration;
  let t = 0, gone = false;
  m.foes = () => [{ x: 30, y: 0 }];
  return {
    update(dt) { t += dt; if (!gone && t > 0.3) { gone = true; m.alt(); } m.update(dt); },
    drawBack(p) { p.fade *= 1 - smooth(D - 0.35, D - 0.03, t); m.drawBack(p); },
    draw(p) { p.fade *= 1 - smooth(D - 0.35, D - 0.03, t); m.draw(p); },
  };
}
