// node tools/export_sprites.mjs — Character_editor의 리그로 assets/*.png 시트를 만든다.
// 에디터 위치가 다르면 EDITOR=/path/to/Character_editor 로 지정한다.
import { writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { pathToFileURL, fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { drawHero, HERO, CELL_W, CELL_H } from "./hero.mjs";

const here = fileURLToPath(new URL("../", import.meta.url));
const editor = resolve(process.env.EDITOR_DIR ?? resolve(here, "../Character_editor"));
const { posedParts, skeleton, STAND } = await import(pathToFileURL(resolve(editor, "src/entry.js")));

const CELL = 64, FOOT_X = 32, FOOT_Y = 56;

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

// 한 프레임: 파츠를 z 순서로 칠하고 1px 외곽선을 둘러 어두운 배경에서도 보이게 한다.
function frame(pose, { fill, back, edge }) {
  const px = Buffer.alloc(CELL * CELL * 4);
  const put = (x, y, c) => {
    const at = (y * CELL + x) * 4;
    px[at] = c[0]; px[at + 1] = c[1]; px[at + 2] = c[2]; px[at + 3] = 255;
  };
  for (const part of [...posedParts(pose)].sort((a, b) => a.z - b.z)) {
    if (part.name === "weapon" || part.name === "offWeapon") continue; // 맨손
    const color = part.z < 0 ? back : fill;
    for (let i = 0; i < part.n; i++) {
      const x = FOOT_X + Math.round(part.xs[i]), y = FOOT_Y + Math.round(part.ys[i]);
      if (x >= 0 && y >= 0 && x < CELL && y < CELL) put(x, y, color);
    }
  }
  const solid = (x, y) => x >= 0 && y >= 0 && x < CELL && y < CELL && px[(y * CELL + x) * 4 + 3] === 255;
  const outline = [];
  for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++)
    if (!solid(x, y) && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) outline.push([x, y]);
  for (const [x, y] of outline) put(x, y, edge);
  return px;
}

function writePng(name, width, height, pixels) {
  const table = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const chunk = (type, body) => {
    const tagged = Buffer.concat([Buffer.from(type), body]), out = Buffer.alloc(body.length + 12);
    let c = 0xffffffff;
    for (const b of tagged) c = table[(c ^ b) & 255] ^ (c >>> 8);
    out.writeUInt32BE(body.length, 0); tagged.copy(out, 4); out.writeUInt32BE((c ^ 0xffffffff) >>> 0, body.length + 8);
    return out;
  };
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) pixels.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head[8] = 8; head[9] = 6;
  writeFileSync(resolve(here, "assets", name), Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0)),
  ]));
}

function writeSheet(name, cells, w = CELL, h = CELL) {
  const out = Buffer.alloc(w * cells.length * h * 4);
  cells.forEach((px, f) => {
    for (let y = 0; y < h; y++) px.copy(out, (y * w * cells.length + f * w) * 4, y * w * 4, (y + 1) * w * 4);
  });
  writePng(name, w * cells.length, h, out);
  console.log(name, cells.length, "frames");
}
const sheet = (name, poses, style) => writeSheet(name, poses.map((pose) => frame(pose, style)));

function lerpPose(a, b, u) {
  const from = { ...STAND, ...a }, to = { ...STAND, ...b }, out = { ...from };
  for (const key of new Set([...Object.keys(from), ...Object.keys(to)])) {
    const l = from[key] ?? 0, r = to[key] ?? 0;
    if (typeof l === "number" && typeof r === "number") out[key] = l + (r - l) * u;
  }
  return out;
}
// 키 포즈를 step 간격으로 촘촘히 뽑는다. 마지막 키는 유지한다.
const sample = (keys, count, step) => Array.from({ length: count }, (_, i) => {
  const t = Math.min(i * step, keys.length - 1), k = Math.floor(t);
  return lerpPose(keys[k], keys[Math.min(k + 1, keys.length - 1)], t - k);
});

const body = (pose) => ({ ...STAND, ...pose, thick: 0.72, weapon: undefined });
const mutant = { fill: rgb("#b4525c"), back: rgb("#7a2f45"), edge: rgb("#2a0d18") };

// 주인공은 hero.mjs가 관절 좌표만 받아 직접 그린다.
const selected = process.argv.slice(2);
for (const name of selected) if (!Object.hasOwn(HERO, name)) throw new Error(`Unknown animation: ${name}`);
for (const [anim, frames] of Object.entries(HERO)) {
  if (!selected.length || selected.includes(anim))
    writeSheet(`player_${anim}.png`, frames.map(([pose, motion]) => drawHero(skeleton, { ...STAND, ...pose }, motion)), CELL_W, CELL_H);
}
if (selected.length) process.exit(0);

// 변이 인간: 구부정하게 걷고, 팔을 뒤로 크게 당긴 뒤 휘두른다.
const hunch = { crouch: 5, lean: 8, fx: 9, fy: -10, bx: 6, by: -9 };
sheet("mutant_walk.png", [
  { ...hunch, ffx: 6, fbx: -6 }, { ...hunch, crouch: 4, ffx: 2, ffy: -6, fbx: -2 }, { ...hunch, ffx: -5, fbx: 6 },
  { ...hunch, crouch: 4, ffx: -2, fbx: 2, fby: -6 },
].map(body), mutant);
sheet("mutant_windup.png", [body({ crouch: 4, lean: -3, fx: -9, fy: -32, bx: -5, by: -28, ffx: 7, fbx: -7 })], mutant);
sheet("mutant_strike.png", [
  body({ crouch: 6, lean: 9, x: 2, fx: 19, fy: -24, bx: 12, by: -20, ffx: 11, fbx: -9 }),
  body({ crouch: 8, lean: 11, x: 3, fx: 16, fy: -9, bx: 11, by: -10, ffx: 11, fbx: -9 }),
], mutant);
sheet("mutant_hurt.png", [body({ crouch: 4, lean: -6, fx: -5, fy: -25, bx: -2, by: -21, ffx: 5, fbx: -5 })], mutant);
