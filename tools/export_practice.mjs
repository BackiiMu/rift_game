// Node 22.15+ — sample the attached practice room's pixel renderer into Godot atlases.
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { registerHooks } from "node:module";
import { deflateSync } from "node:zlib";

const source = new URL("./weapon_practice_source/", import.meta.url);
const output = new URL("../assets/practice/", import.meta.url);
const heroSource = new URL("./hero.mjs", import.meta.url).href;
const EDGE = "#4d7fd0", BLUE = "#9fd4ff", LIGHT = "#f2fbff", DARK = "#294e98";

// Recolor the weapons before compositing so the effect ramps and particles retain their original colours.
function palette(code, from, to, colors) {
  const a = code.indexOf(from), b = code.indexOf(to, a + from.length);
  if (a < 0 || b < 0) throw new Error(`Weapon section not found: ${from}`);
  return code.slice(0, a) + code.slice(a, b).replace(/#[0-9a-f]{6}/gi, (hex) => colors[hex] ?? hex) + code.slice(b);
}
const metal = {
  "#ffffff": LIGHT, "#e8edf6": BLUE, "#ccd6e6": BLUE, "#dfe8f6": BLUE,
  "#a4afc6": BLUE, "#8f9cb8": EDGE, "#68748f": EDGE, "#7a87a6": EDGE,
  "#7f8cab": EDGE, "#5a6684": EDGE, "#2c3348": DARK,
  "#ffd84a": BLUE, "#b8862a": EDGE, "#c99a3a": BLUE, "#d8a83c": BLUE,
  "#7a3a2a": EDGE, "#4a2018": DARK, "#8a5a32": EDGE, "#5a3820": DARK, "#4f321f": DARK,
  "#4a2a2a": EDGE, "#2c181c": DARK, "#a8323c": EDGE, "#5e1a26": DARK,
  "#3a3448": EDGE, "#231e30": DARK, "#262033": DARK, "#58663f": EDGE, "#7d8c58": BLUE,
  "#3a4529": DARK, "#a07a4c": EDGE, "#f2ece0": BLUE, "#3c4258": EDGE,
  "#c3cde0": BLUE, "#6d7893": EDGE, "#e4edf8": LIGHT,
  "#2a1430": DARK, "#6a2f5c": EDGE, "#efe2ea": BLUE, "#5b2340": EDGE,
};

function replace(code, before, after) {
  if (!code.includes(before)) throw new Error(`Original draw site not found: ${before}`);
  return code.replace(before, after);
}

function addRiftRig(code) {
  code = `import { drawHero, CELL_W, CELL_H, FOOT_X, FOOT_Y } from ${JSON.stringify(heroSource)};\n${code}`;
  code = replace(code, "function finish(S, restFrames) {", "function finish(S, restFrames, riftHero) {");
  code = code.replaceAll("if (Mat[i] === 2) continue;", "if (Mat[i] >= 2) continue;");
  code = replace(code, "if (Part[j] === 0 || Part[j] === Part[i]) continue;", "if (Part[j] === 0 || Part[j] === Part[i] || (Mat[i] === 3 && Mat[j] === 3)) continue;");
  code = replace(code, "if (Part[i] === PART.chest) Col[i] = MARK;", "if (!riftHero && Part[i] === PART.chest) Col[i] = MARK;");
  code = replace(code, "for (const i of list) for (const d of", "for (const i of list) if (Mat[i] !== 3) for (const d of");
  code = replace(code, "function render(pose) {", "function render(pose, riftHero = false) {");
  code = replace(code, "  drawBody(S);\n  clipBody = false;", "  drawBody(S);\n  if (riftHero) drawRiftBody(pose);\n  clipBody = false;");
  code = replace(code, "return finish(S, REST_FRAMES);", "return finish(S, REST_FRAMES, riftHero);");
  return code + `

// Replace the practice mannequin at its draw site. Its joints and depth still place the original weapon.
function drawRiftBody(pose) {
  const pixels = drawHero(skeleton, pose, { rigAligned: true, wind: 0.48, phase: pose.lean ?? 0 });
  const depth = new Map(touched.map((i) => [i, [Zb[i], Part[i]]]));
  for (const i of touched) Part[i] = 0;
  touched.length = 0;
  curFrameIndex = -1;
  for (let y = 0; y < CELL_H; y++) for (let x = 0; x < CELL_W; x++) {
    const p = (y * CELL_W + x) * 4;
    if (!pixels[p + 3]) continue;
    const wx = x - FOOT_X, wy = FOOT_Y - y;
    const i = (OY - wy) * BW + OX + wx;
    const [z, part] = depth.get(i) ?? [-6, PART.head];
    plot(i, z, 1, part, 3, wx, wy, pixels.readUInt32LE(p));
  }
}
export function posedHero(pose) {
  const key = "rift:" + keyOf(pose);
  if (!CACHE.has(key)) {
    if (CACHE.size > 6000) CACHE.clear();
    CACHE.set(key, render(pose, true));
  }
  return CACHE.get(key);
}
export function posedHeroHand(pose) {
  const pixels = drawHero(skeleton, pose, { rigAligned: true, handOnly: true });
  const xs = [], ys = [], color = [];
  for (let y = 0; y < CELL_H; y++) for (let x = 0; x < CELL_W; x++) {
    const p = (y * CELL_W + x) * 4;
    if (!pixels[p + 3]) continue;
    xs.push(x - FOOT_X); ys.push(y - FOOT_Y); color.push(pixels.readUInt32LE(p));
  }
  return { n: xs.length, xs, ys, color };
}
`;
}

function splitHole(code) {
  code = replace(code, "  if (hero) p.rect(L, T, W, H, BL[2]);", `
  if (o.riftPass === "flash") {
    if (hero || white) p.rect(L, T, W, H, hero ? BL[2] : C[4]);
    return;
  }
  if ((o.riftPass === "local" || o.riftPass === "tail") && white) {
    p.circle(HOLE.x, HOLE.y, 9, hex("#020104"));
    return;
  }
  if (hero && !o.riftPass) p.rect(L, T, W, H, BL[2]);`);
  return replace(code, "const r = posed(q);", "const r = q._riftHero ? posedHero(q) : posed(q);")
    .replace("body(p, q, tremble, 0, {", "body(p, { ...q, _riftHero: true }, tremble, 0, {");
}

function splitBloom(code) {
  code = replace(code, "  if (hero) p.rect(L, T, W, H, C[5]);", `
  if (o.riftPass === "flash") {
    if (hero) p.rect(L, T, W, H, C[5]);
    return;
  }
  if (o.riftPass === "screen_fx") {
    if (t >= DRAW && t < GONE) slash(p, t - DRAW, C, hero);
    if (!hero) falling(p, t, S, C, 1);
    storm(p, t, S, C);
    last(p, t, S, C);
    return;
  }
  if (hero && !o.riftPass) p.rect(L, T, W, H, C[5]);`);
  code = replace(code, "      slash(p, u, C, hero);", "      if (!o.riftPass) slash(p, u, C, hero);");
  return replace(code, "  if (!hero) falling(p, t, S, C, 1);\n  storm", "  if (o.riftPass === \"local\") return;\n  if (!hero) falling(p, t, S, C, 1);\n  storm");
}

registerHooks({
  load(url, context, nextLoad) {
    if (!url.startsWith(source.href) || !url.endsWith(".js")) return nextLoad(url, context);
    let code = readFileSync(new URL(url), "utf8");
    if (url.endsWith("/rig.js")) code = addRiftRig(palette(code, "const STEEL =", "function blade", metal));
    if (url.endsWith("/great-arts.js")) code = palette(code, "const TIP", "const WALK", metal);
    if (url.endsWith("/twin-arts.js")) {
      code = palette(code, "const TIP", "const WALK", metal);
      code = palette(code, "    const c = Math.cos(d.a), n = Math.sin(d.a);", "    p.glow(d.x, d.y", metal);
    }
    if (url.endsWith("/chain-arts.js")) {
      code = palette(code, "const S =", "const WALK", metal);
      code = palette(code, "  links(p)", "  fx(p)", metal);
    }
    if (url.endsWith("/katana-arts.js")) code = palette(code, "const K =", "const WALK", metal);
    if (url.endsWith("/_katana.js")) code = palette(code, "const INK", "export const SAYA", metal);
    if (url.endsWith("/sakura-iaido.js")) {
      code = palette(code, "const INK = ", "// ---- the close-up", metal);
      code = code.replace("...P(len, -3), 9, C[4], 0.35", `...P(len, -3), 9, hex("${BLUE}"), 0.35`);
      code = splitBloom(code);
    }
    if (url.endsWith("/abyss-hand.js")) code = splitHole(code);
    if (url.endsWith("/spear-arts.js")) code = palette(code, "  drawSpear(p)", "export const STRING", metal);
    if (url.endsWith("/bow-arts.js")) code = palette(code, "  arrow(p, a)", "  draw(p)", metal);
    if (url.endsWith("/katana-arts.js")) {
      code = replace(code, "    const q = this.q, r = posed(q)", "    if (!p.tailOnly) {\n    const q = this.q, r = posed(q)");
      code = replace(code, "    if (this.st === \"wind\") { const u", "    }\n    if (this.st === \"wind\") { const u");
    }
    if (url.endsWith("/iaido-dash.js")) {
      code = replace(code, "if (this.showBody) this.at(", "if (this.showBody && !p.tailOnly) this.at(");
    }
    if (/\/(fist|spear|twin)-arts\.js$/.test(url)) {
      code = replace(code, "for (let i = 0; i < r.n; i++) p.px(r.xs[i], r.ys[i], r.color[i]);",
        "if (!p.tailOnly) for (let i = 0; i < r.n; i++) p.px(r.xs[i], r.ys[i], r.color[i]);");
    }
    if (url.includes("/fx/moves/") && /\bposed(?:Hero)?\(/.test(code)) {
      code = 'import { posedHero, posedHeroHand } from "../../core/rig.js";\n' + code;
      if (url.endsWith("/grave-legion.js")) {
        code = replace(code, "const r = posed(this.q)", "const r = posedHero(this.q)");
      } else if (!url.endsWith("/abyss-hand.js")) {
        code = code.replace(/\bposed\(/g, "posedHero(");
        code = code.replace('posedParts(q).find((r) => r.name === "handN")', "posedHeroHand(q)");
      }
    }
    return { format: "module", source: code, shortCircuit: true };
  },
});

const { createFrame, clearFrame, painterFor, composite } = await import(new URL("core/fx.js", source));
const move = (path) => import(new URL(`fx/moves/${path}.js`, source));
const [
  { SpearArts }, { TwinArts }, { GreatArts }, { KatanaArts }, { BowArts }, { ChainArts },
  { FistArts }, { IaidoDash }, { GraveArts }, hole, bloom,
  { Magic }, { Curse },
] = await Promise.all([
  move("spear-arts"), move("twin-arts"), move("great-arts"), move("katana-arts"), move("bow-arts"),
  move("chain-arts"), move("fist-arts"), move("iaido-dash"), move("grave-legion"),
  move("abyss-hand"), move("sakura-iaido"), import(new URL("magic.js", source)), import(new URL("curse.js", source)),
]);

const FPS = 30, STEP = 1 / 120;
const bounds = { x0: -380, x1: 380, y0: -180 };
const project = readFileSync(new URL("../project.godot", import.meta.url), "utf8");
const width = Number(project.match(/^window\/size\/viewport_width=(\d+)$/m)?.[1]);
const height = Number(project.match(/^window\/size\/viewport_height=(\d+)$/m)?.[1]);
if (!width || !height) throw new Error("Missing Godot viewport size");
const view = [width, height, Math.round(width * 0.33), Math.round(height * 0.756)];
const screen = { x: -view[2], y: -view[3], w: width, h: height };
const strip = { ...screen, w: 1 };
const canvas = createFrame(Math.max(530, width + 50), Math.max(314, height + 44), Math.min(-196, screen.x), Math.min(-245, screen.y));
const pixels = Buffer.alloc(canvas.w * canvas.h * 4);
const clips = Object.create(null), sheets = [];
const packed = new Map();
let shelf;

function trim(area) {
  composite(canvas, pixels);
  let x0 = canvas.w, y0 = canvas.h, x1 = 0, y1 = 0;
  const left = area ? Math.max(0, area.x - canvas.ox) : 0;
  const right = area ? Math.min(canvas.w, area.x + area.w - canvas.ox) : canvas.w;
  const top = area ? Math.max(0, area.y - canvas.oy) : 0;
  const bottom = area ? Math.min(canvas.h, area.y + area.h - canvas.oy) : canvas.h;
  for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) {
    if (!pixels[(y * canvas.w + x) * 4 + 3]) continue;
    x0 = Math.min(x0, x); y0 = Math.min(y0, y);
    x1 = Math.max(x1, x + 1); y1 = Math.max(y1, y + 1);
  }
  return x1 > x0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}

const LIMIT = 2048;
function newSheet() {
  shelf = { n: sheets.length, x: 0, y: 0, row: 0, used: 0, width: 0, data: Buffer.alloc(LIMIT * LIMIT * 4) };
  sheets.push(shelf);
}

function pack(area) {
  const box = trim(area);
  if (!box) return [];
  const { x, y, w, h } = box;
  const hash = createHash("sha256");
  for (let row = 0; row < h; row++) {
    const start = ((y + row) * canvas.w + x) * 4;
    hash.update(pixels.subarray(start, start + w * 4));
  }
  const key = `${w}x${h}:${hash.digest("hex")}`;
  const old = packed.get(key);
  if (old) return [...old, x + canvas.ox, y + canvas.oy];
  if (!shelf) newSheet();
  if (shelf.x + w > LIMIT) {
    shelf.x = 0;
    shelf.y += shelf.row;
    shelf.row = 0;
  }
  if (shelf.y + h > LIMIT) newSheet();
  const dx = shelf.x, dy = shelf.y;
  for (let row = 0; row < h; row++) {
    const from = ((y + row) * canvas.w + x) * 4;
    pixels.copy(shelf.data, ((dy + row) * LIMIT + dx) * 4, from, from + w * 4);
  }
  shelf.x += w + 1;
  shelf.row = Math.max(shelf.row, h + 1);
  shelf.width = Math.max(shelf.width, dx + w);
  shelf.used = Math.max(shelf.used, dy + h);
  const rect = [shelf.n, dx, dy, w, h];
  packed.set(key, rect);
  return [...rect, x + canvas.ox, y + canvas.oy];
}

function frame(draw, area) {
  clearFrame(canvas);
  draw(painterFor(canvas));
  return pack(area);
}

function record(id, seconds, tick, draw, { fps = FPS, events = {}, fixed = false, cue = -1, screenLayers = {} } = {}) {
  const layers = { front: [], back: [] };
  for (const layer of Object.keys(screenLayers)) layers[layer] = [];
  const count = Math.ceil(seconds * fps);
  let sim = 0;
  for (let i = 0; i < count; i++) {
    while (sim < Math.round(i * 120 / fps)) {
      tick(STEP, sim * STEP);
      sim++;
    }
    for (const [layer, frames] of Object.entries(layers)) {
      frames.push(frame((p) => draw(p, layer, i / fps), screenLayers[layer]));
    }
  }
  if (!layers.front.some((r) => r.length)) throw new Error(`Empty animation: ${id}`);
  clips[id] = { fps, seconds, cue, fixed, events, ...layers };
}

function tintStrip(m, p) {
  if (!m.drawBack) return;
  const tint = Object.create(p);
  for (const method of ["px", "dot", "line", "glow", "rect", "disc", "shade"]) tint[method] = () => {};
  m.drawBack(tint, [strip.x, strip.y, strip.w, strip.h]);
}

const closeTarget = (x = 45) => ({ x, ly: 0, lvy: 0, heavy: false, pass: false, held: false });
function controller(Ctor, name, setup = () => {}) {
  const m = new Ctor({ x: 0, bounds });
  m.skill = name;
  const foe = closeTarget();
  if (Ctor === ChainArts || Ctor === FistArts) {
    m.marks = () => [{ x: foe.x, y: foe.ly - 25, ref: foe }];
    m.catch = (x, y, r) => Math.abs(x - foe.x) < r + 5 && y < foe.ly - 2 && y > foe.ly - 40 ? foe : null;
  }
  setup(m, foe);
  return m;
}

function capture(id, m, sec, options = {}) {
  const { hold = 0, fixed = false, cue = -1, excludeShot = false, timed = () => {}, drawExtra, marks = {} } = options;
  const events = hold ? { release: hold } : {};
  const tail = /^(sword_rapid|sword_rise|sword_iaido|spear_lift|twin_helix|fist_dragon)(_|$)/.test(id);
  let released = false;
  const tick = (dt, t) => {
    if (!released && hold && t >= hold) {
      released = true;
      m.release();
    }
    timed(m, t);
    m.update(dt);
    for (const [name, test] of Object.entries(marks)) {
      if (!(name in events) && test(m)) events[name] = t + dt;
    }
  };
  record(id, sec, tick, (p, layer) => {
    if (layer === "screen_tint") return tintStrip(m, p);
    // Neutralize the source's actor translation for ordinary attacks: Godot owns player collision and movement.
    const x = fixed ? 0 : Math.round(m.x), y = fixed ? 0 : Math.round(m.y);
    p.tx = -x; p.ty = -y;
    p.tailOnly = layer === "tail";
    if (layer === "back") {
      if (!m.drawBack) return;
      // Keep the original world trails and ground cracks at the actor. Move the wash to the viewport.
      const controllers = m.all ?? [m];
      const dark = controllers.map((move) => move.dark);
      for (const move of controllers) move.dark = 0;
      m.drawBack(p, [canvas.ox + x, canvas.oy + y, canvas.w, canvas.h]);
      for (const [i, move] of controllers.entries()) move.dark = dark[i];
      return;
    }
    if (drawExtra) return drawExtra(m, p);
    if (excludeShot && m instanceof BowArts) {
      const arrows = m.arrows;
      m.arrows = [];
      m.draw(p);
      m.arrows = arrows;
    } else m.draw(p);
  }, { fixed, cue, events, screenLayers: tail ? { screen_tint: strip, tail: null } : { screen_tint: strip } });
}

function special(id, Ctor, name, sec, options = {}) {
  const m = controller(Ctor, name, options.setup);
  if (id === "spear_throw") m.drawSpear = () => {};
  if (id === "twin_disc") m.drawDisc = () => {};
  if (id === "great_wave") m.drawWave = () => {};
  m.aim(...(options.aim ?? [0, 0]));
  m.press();
  if (!options.hold) m.release?.();
  capture(id, m, sec, options);
}

function state(id, Ctor, name, sec, pose, cue, setup, excludeShot = false) {
  const m = controller(Ctor, name, setup);
  m.go(pose);
  capture(id, m, sec, { cue, excludeShot });
}

// Each X combo step is recorded from its own source state.
for (const [i, id] of ["great1", "great2", "great3", "great"].entries())
  state(id, GreatArts, "gcombo", i === 3 ? 0.68 : 0.52, i === 3 ? "over" : "cut", i === 3 ? 0.40 : 0.18, (m) => { m.n = i; });
for (const [i, id] of ["spear", "spear2", "spear3"].entries())
  state(id, SpearArts, "combo", i === 2 ? 0.52 : 0.34, i === 2 ? "pierce" : "thrust", i === 2 ? 0.22 : 0.075, (m) => { m.n = i; });
for (const [i, id] of ["twin1", "twin2", "twin3", "twin4", "twin5"].entries())
  state(id, TwinArts, "tcombo", [0.35, 0.35, 0.35, 0.87, 0.68][i], ["flow", "flow", "flow", "split", "both"][i], i < 3 ? 0.10 : 0.12, (m) => { m.n = i; m.last = 0; m.to = -2.2 + Math.PI * i; });
for (const [i, id] of ["chain1", "chain2", "chain3", "chain4"].entries())
  state(id, ChainArts, "ccombo", [0.31, 0.31, 0.41, 0.52][i], ["cut", "cut", "lash", "orbit"][i], 0.13, (m) => { m.n = i; });
for (const [i, id] of ["punch", "punch2", "fist3", "fist4", "punch3"].entries())
  state(id, FistArts, "fcombo", [0.23, 0.26, 0.29, 0.36, 0.44][i], ["jab", "cross", "hook", "round", "palm"][i], [0.05, 0.06, 0.08, 0.09, 0.17][i], (m) => { m.lv = 0; });
for (const [i, id] of ["sword", "sword2", "sword3"].entries())
  state(id, KatanaArts, "scombo", 0.28, "cut", 0.075, (m) => { m.n = i; m.out = true; m.cutT = 0; });
for (const [i, id] of ["bow", "bow2", "bow_quick", "bow3"].entries()) {
  const m = controller(BowArts, "bcombo");
  const wind = i === 3 ? 0.24 : 0.075;
  m.snap({ n: [1, 2, 3, 1][i], a: 0, gap: 0.085, wind, heavy: i === 3 });
  capture(id, m, i === 3 ? 0.54 : 0.39, { cue: wind, excludeShot: true });
}
const air = (m) => { m.y = -72; };
for (const [family, Ctor, name, st, cue] of [
  ["great", GreatArts, "gcombo", "wheel", 0.13], ["spear", SpearArts, "combo", "thrust", 0.08],
  ["twin", TwinArts, "tcombo", "flow", 0.10], ["chain", ChainArts, "ccombo", "cut", 0.12],
  ["fist", FistArts, "fcombo", "air1", 0.09], ["bow", BowArts, "bcombo", "snap", 0.075],
  ["sword", KatanaArts, "scombo", "cut", 0.08],
]) {
  for (let i = 1; i <= 3; i++) {
    const id = family === "sword" ? `air${i}` : `${family}_air${i}`;
    if (family === "bow") {
      const m = controller(Ctor, name, air);
      m.snap({ a: i === 3 ? 0.5 : 0, n: i, gap: 0.08 });
      capture(id, m, 0.40, { cue, excludeShot: true });
    } else {
      const anim = family === "fist" ? ["air1", "air2", "axe"][i - 1] : (i === 3 ? { spear: "slam", twin: "drill", chain: "plunge", great: "dive" }[family] ?? st : st);
      state(id, Ctor, name, 0.42, anim, cue, (m) => { air(m); m.n = i - 1; m.cutT = 0; m.out = true; });
    }
  }
}

for (const [id, Ctor, name, length, cue, hold = 0] of [
  ["spear_flurry", SpearArts, "flurry", 1.19, 0.08, 0.87], ["spear_spin", SpearArts, "spin", 1.28, 0.13, 1.12],
  ["spear_lift", SpearArts, "launch", 0.43, 0.12],
  ["spear_throw", SpearArts, "throw", 0.43, 0.19], ["twin_both", TwinArts, "both", 0.69, 0.07],
  ["twin_wheel", TwinArts, "wheel", 1.26, 0.09, 0.70], ["twin_helix", TwinArts, "helix", 0.58, 0.12],
  ["twin_disc", TwinArts, "disc", 0.35, 0.13], ["twin_split", TwinArts, "split", 1.09, 0.13],
  ["great_whirl", GreatArts, "whirl", 1.41, 0.14, 0.76], ["great_drag", GreatArts, "drag", 0.88, 0.10],
  ["great_wave", GreatArts, "wave", 0.53, 0.15],
  ["sword_rapid", KatanaArts, "rapid", 1.15, 0.09, 0.98], ["sword_rise", KatanaArts, "rise", 0.45, 0.09],
  ["bow_backstep", BowArts, "backstep", 0.48, 0.17],
  ["bow_ricochet", BowArts, "ricochet", 0.48, 0.16], ["chain_hook", ChainArts, "hook", 0.53, 0.24],
  ["chain_reel", ChainArts, "reel", 0.70, 0.28], ["chain_fling", ChainArts, "fling", 0.73, 0.28],
  ["chain_whirl", ChainArts, "whirl2", 1.32, 0.13, 0.92], ["chain_sweep", ChainArts, "sweep", 0.52, 0.17],
  ["fist_barrage", FistArts, "barrage", 1.24, 0.12, 0.92], ["fist_cyclone", FistArts, "cyclone", 1.24, 0.12, 0.88],
  ["fist_dragon", FistArts, "dragon", 0.54, 0.15], ["fist_grab", FistArts, "grab", 0.66, 0.10],
]) {
  const finish = {
    spear_flurry: (m) => m.st === "pierce" && m.did,
    twin_wheel: (m) => m.st === "both" && m.did === 3,
    twin_split: (m) => m.st === "split" && m.did,
    great_whirl: (m) => m.st === "over" && m.did,
    chain_whirl: (m) => m.st === "lash" && m.did,
    fist_barrage: (m) => m.st === "smash" && m.did,
    fist_cyclone: (m) => m.st === "round" && m.did,
  }[id];
  const held = hold && id !== "spear_flurry";
  const recovery = { twin_wheel: 0.84, great_whirl: 0.95, chain_whirl: 0.62, fist_barrage: 0.70, fist_cyclone: 0.65 }[id] ?? 0.37;
  const marks = finish ? { finish } : {};
  if (id === "sword_rapid") marks.recover = (m) => !m.held && m.st !== "cut";
  if (id === "spear_spin") marks.recover = (m) => !m.held && m.st === "idle";
  const options = { hold, cue, excludeShot: Ctor === BowArts, marks };
  special(id, Ctor, name, held ? Math.max(length, hold + recovery) : length, options);
  if (held) {
    for (const [suffix, release] of [["tap", 0.10], ["short", 0.40], ["medium", 0.65]]) {
      if (release >= hold) break;
      special(id + "_" + suffix, Ctor, name, Math.max(release, 0.52, id === "great_whirl" ? 0.76 : 0) + recovery,
        { ...options, hold: release });
    }
  }
}
special("sword_moon", KatanaArts, "moon", 2.42, { cue: 1.00, marks: { echo: (m) => m.swept } });
special("bow_still", BowArts, "still", 4.10, { excludeShot: true,
  marks: { lower: (m) => m.st === "drop", loose: (m) => m.st === "away" } });
special("bow_rain", BowArts, "rain", 1.55, { excludeShot: true,
  marks: { signal: (m) => !!m.rain, rain: (m) => m.rain?.falling } });
special("great_leap", GreatArts, "leap", 0.58, { cue: 0.10, marks: { dive: (m) => m.st === "dive" } });
special("spear_vault", SpearArts, "vault", 0.78, { cue: 0.13, marks: { dive: (m) => m.st === "slam" } });
const dragFinish = controller(GreatArts, "drag");
dragFinish.go("rise");
dragFinish.s = 0.12;
capture("great_drag_finish", dragFinish, 0.68, { cue: 0.10, marks: { hit: (m) => !!m.did } });
for (const [suffix, y] of [["", 0], ["_up", -1], ["_down", 1]]) {
  special("sword_iaido" + suffix, IaidoDash, "", 2.10, {
    cue: 0.325, aim: [1, y],
    setup(m) { m.quick = true; m.sword = 1; if (y > 0) m.y = -76; },
  });
}
special("fist_sweep", FistArts, "fcombo", 0.42, { cue: 0.10, aim: [0, 1] });
special("bow_slide", BowArts, "bcombo", 0.48, { cue: 0.16, aim: [0, 1], excludeShot: true });
special("bow_slide_air", BowArts, "bcombo", 0.72, { cue: 0.13, aim: [0, 1], setup: air, excludeShot: true });
special("bow_up", BowArts, "bcombo", 0.49, { cue: 0.13, aim: [0, -1], excludeShot: true });
special("great_up", GreatArts, "gcombo", 0.45, { cue: 0.13, aim: [0, -1] });
special("chain_up", ChainArts, "ccombo", 0.42, { cue: 0.13, aim: [0, -1] });
const aliases = { launch: "sword_rise", fist_up: "fist_dragon", spear_up: "spear_lift", twin_up: "twin_helix", glaive: "twin_wheel", rise: "spear_lift" };
for (const [style, Ctor, name, dive] of [
  ["great", GreatArts, "leap", "dive"], ["spear", SpearArts, "launch", "slam"], ["chain", ChainArts, "ccombo", "plunge"],
  ["glaive", TwinArts, "helix", "drill"], ["punch", FistArts, "dragon", "axe"],
]) {
  state("plunge_" + style, Ctor, name, 0.32, dive, 0.12, air);
  const m = controller(Ctor, name, air);
  m.go(dive);
  for (let i = 0; i < 160 && m.st !== "land"; i++) m.update(STEP);
  capture("land_" + style, m, style === "great" ? 0.70 : style === "spear" ? 0.52 : 0.27);
}
state("dive_great", GreatArts, "leap", 0.30, "dive", 0.14, (m) => { m.y = -141; });
state("dive_spear", SpearArts, "vault", 0.30, "slam", 0.13, (m) => { m.y = -141; });
const swordPlunge = controller(KatanaArts, "scombo", air);
swordPlunge.dash({ x: 1, y: 1 }, true);
capture("plunge_sword", swordPlunge, 0.35, { cue: 0.09 });
aliases.land_sword = "land_spear";

for (const [id, Ctor, skill, release, cue, sec] of [
  ["great_heavy", GreatArts, "heavy", 1.22, 0.25, 0.65],
  ["bow_charge", BowArts, "charge", 1.12, 0.03, 0.36],
  ["fist_palm", FistArts, "palm", 1.16, 0.16, 0.56],
]) {
  const make = () => {
    const m = controller(Ctor, skill);
    if (Ctor === GreatArts) m.drawWave = () => {};
    m.press();
    return m;
  };
  capture(id + "_wind", make(), release, { excludeShot: true });
  for (let level = 0; level < 3; level++) {
    const m = make(), start = [0.14, 0.65, release][level];
    for (let i = 0; i < Math.ceil(start / STEP); i++) m.update(STEP);
    m.release();
    capture(id + "_" + level, m, sec, { cue, excludeShot: true });
  }
}

// Grand moves sample the film's own fields and render at their actual anchor.
const sections = {
  hole: {
    mod: hole, start: 0.20, end: 7.8,
    pace: (t) => t < hole.HUNCH ? 2.2 : t < hole.OPEN ? 1.65 : t < hole.SNAP ? 1 : 1.3,
    marks: { open: hole.OPEN, snap: hole.SNAP },
  },
  bloom: {
    mod: bloom, start: 0.30, end: bloom.meta.duration,
    pace: (t) => t < bloom.GRIP ? 1.8 : t < bloom.CLICK ? 1.5 : 1,
    marks: { cut: bloom.DRAW, storm: bloom.STORM, body_end: bloom.GONE },
  },
};
for (const [id, { mod, start, end, pace, marks }] of Object.entries(sections)) {
  const clock = [start], events = {};
  while (clock.at(-1) < end) clock.push(clock.at(-1) + STEP * pace(clock.at(-1)));
  for (const [key, mark] of Object.entries(marks)) events[key] = clock.findIndex((t) => t >= mark) * STEP;
  const opts = { ...mod.meta.options, scene: false, enemies: false, zoom: false, view };
  record(id, clock.length * STEP, () => {}, (p, layer, t) => {
    const time = clock[Math.round(t / STEP)];
    if (layer === "back") return;
    if (layer === "screen_back") return mod.drawBack(p, time, opts);
    if (id === "bloom" && layer === "tail") return;
    const riftPass = { front: "local", tail: "tail", screen_flash: "flash", screen_front: "screen_fx" }[layer];
    mod.draw(p, time, { ...opts, riftPass, body: layer === "tail" ? false : opts.body });
  }, { fixed: true, events, screenLayers: {
    screen_back: screen,
    screen_flash: screen,
    tail: null,
    ...(id === "bloom" ? { screen_front: screen } : {}),
  } });
}

const grave = controller(GraveArts, "grave");
grave.press(); grave.release();
capture("grave", grave, 2.25, { cue: 0.98, drawExtra(m, p) {
  const spirits = m.legion;
  m.legion = [];
  m.drawLegion(p);
  m.draw(p, false);
  m.legion = spirits;
} });
const graveKinds = ["saint", "crawler", "heap", "priest", "hanged"];
for (const [i, kind] of graveKinds.entries()) {
  const m = controller(GraveArts, "grave");
  m.raise(kind, 0, 0, i);
  const target = closeTarget(kind === "priest" ? 72 : 31);
  m.marks = () => [{ x: target.x, y: -25, ref: target }];
  record(`spirit_${i}`, 2.7, (dt) => m.tick(dt), (p, layer) => {
    const spirit = m.legion[0];
    if (!spirit) return;
    p.tx = -Math.round(spirit.x);
    if (layer === "back") m.drawPools(p);
    else m.drawLegion(p);
  });
  const death = controller(GraveArts, "grave");
  death.raise(kind, 0, 0, i);
  const spirit = death.legion[0];
  spirit.st = "dying"; spirit.s = 0; spirit.life = 0;
  record(`spirit_${i}_die`, 0.61, (dt) => death.tick(dt), (p, layer) => {
    if (layer === "front") death.one(p, spirit);
  });
}
const dying = controller(GraveArts, "grave");
dying.raise("crawler", 0, 0, 0);
dying.boom(dying.legion[0]);
record("grave_burst", 0.75, (dt) => dying.tick(dt), (p, layer) => layer === "back" ? dying.drawPools(p) : dying.drawLegion(p));

// Reuse the source's projectile renderers at the Godot projectile's live position.
const spear = controller(SpearArts, "throw");
spear.spear = { x: 0, y: 0, a: 0, st: "fly" };
const twin = controller(TwinArts, "disc");
const great = controller(GreatArts, "wave");
const bow = controller(BowArts, "bcombo");
const chain = controller(ChainArts, "hook");
chain.rope = Array.from({ length: 15 }, (_, i) => ({ x: 120 * i / 14, y: 0 }));
chain.w = { x: 120, y: 0, hot: true };
record("chain_link", 1, () => {}, (p, layer) => {
  if (layer === "front") chain.links(p);
}, { fps: 1 });
record("projectile_spear", 1, () => {}, (p, layer) => { if (layer === "front") spear.drawSpear(p); }, { fps: 1 });
record("projectile_disc", 0.4, (dt) => { twin.t += dt; }, (p, layer, t) => {
  if (layer !== "front") return;
  twin.disc = { x: 0, y: 0, a: t * 36, st: "out", pts: [], dir: 1 };
  twin.drawDisc(p);
});
record("projectile_wave", 0.62, (dt) => { great.t += dt; }, (p, layer) => {
  if (layer === "front") great.drawWave(p, { x: 0, t: 0, dir: 1 });
});
for (const [id, keep, wide, speed, level] of [
  ["projectile_arrow", 0.35, 1.4, 360, 0], ["projectile_charge", 0.60, 7, 590, 2],
]) {
  record(id, keep + 1 / FPS, () => {}, (p, layer, t) => {
    if (layer !== "front") return;
    bow.t = t;
    const pts = Array.from({ length: Math.floor(t * 120) + 1 }, (_, i) => [(i / 120 - t) * speed, 0, i / 120]);
    pts.push([0, 0, t]);
    const arrow = { x: 0, y: 0, an: 0, pts, keep, wide, lv: level };
    bow.trail(p, arrow);
    bow.arrow(p, arrow);
  });
}
record("projectile_held", 1, () => {}, (p, layer, t) => {
  if (layer !== "front") return;
  bow.t = t;
  bow.arrow(p, { x: 0, y: 0, an: 0, hang: true });
});

const stage = { move: { x: 0, y: 0, face: 1, st: "idle" }, surge: { reach: 1 }, targets: [], lanterns: [], foes: { jolt() {} } };
for (const [id, kind, sec] of [["ice", "ice", 1.02], ["magic_bolt", "bolt", 0.26], ["magic_fire", "fire", 0.72]]) {
  const m = new Magic(stage);
  if (kind === "bolt") m.jagged(0, 0, 90, 0);
  else m.cast(kind, 1);
  record(id, sec, (dt) => m.update(dt, false), (p, layer) => {
    if (layer !== "front") return;
    if (kind === "fire" && m.balls.length) p.tx = -Math.round(m.balls[0].x), p.ty = -Math.round(m.balls[0].y);
    m.draw(p);
  });
}
const impact = new Magic(stage);
impact.burst({ x: 0, y: -18, F: 1 });
record("fire_burst", 0.65, (dt) => impact.update(dt, false), (p, layer) => {
  if (layer === "front") { p.ty = 18; impact.draw(p); }
});
const pact = new Curse(stage);
pact.cast();
record("blood_pact", 1.20, (dt) => pact.update(dt), (p, layer) => {
  if (layer === "front") pact.draw(p);
  else if (layer === "screen_tint") tintStrip(pact, p);
  else {
    const ground = Object.create(p);
    ground.blend = () => {};
    pact.drawBack(ground, [-112, -103, 224, 129]);
  }
}, { screenLayers: { screen_tint: strip } });

const crcTable = Array.from({ length: 256 }, (_, i) => {
  for (let j = 0; j < 8; j++) i = (i & 1 ? 0xedb88320 : 0) ^ (i >>> 1);
  return i >>> 0;
});
function chunk(type, content) {
  const out = Buffer.alloc(12 + content.length);
  out.writeUInt32BE(content.length);
  out.write(type, 4);
  content.copy(out, 8);
  let crc = 0xffffffff;
  for (const b of out.subarray(4, -4)) crc = crcTable[(crc ^ b) & 255] ^ (crc >>> 8);
  out.writeUInt32BE((crc ^ 0xffffffff) >>> 0, out.length - 4);
  return out;
}
function png(sheet) {
  const { width, used, data } = sheet;
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width); head.writeUInt32BE(used, 4); head.set([8, 6], 8);
  const stride = width * 4 + 1, raw = Buffer.alloc(stride * used);
  for (let y = 0; y < used; y++) data.copy(raw, 1 + y * stride, y * LIMIT * 4, (y * LIMIT + width) * 4);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}
mkdirSync(output, { recursive: true });
for (const sheet of sheets) writeFileSync(new URL(`atlas_${sheet.n}.png`, output), png(sheet));
for (const file of readdirSync(output)) {
  const match = /^atlas_(\d+)\.png(?:\.import)?$/.exec(file);
  if (match && Number(match[1]) >= sheets.length) rmSync(new URL(file, output));
}
writeFileSync(new URL("clips.json", output), JSON.stringify({ clips, aliases, view }, null, 0) + "\n");
console.log(`Exported ${Object.keys(clips).length} animations in ${sheets.length} atlases`);
