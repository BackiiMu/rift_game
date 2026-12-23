// node tools/widen.mjs — game/rooms 틀을 가로 1.5배(한 화면 60칸)로 넓혀 data/rooms_wide/에 만들고,
// 원본 tools/mkrooms.mjs의 도달 가능성 검사를 넓힌 틀에 그대로 돌린다.
// 게임은 한 칸 12px, 점프 -300, 달리기 105라서 칸 단위 이동 거리가 원본(8px, -245, 86)과 같다.
import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";

const here = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const src = path.resolve(here, "../Character_editor");
const out = path.join(here, "data/rooms_wide") + "/";
fs.mkdirSync(out, { recursive: true });

const S = 1.5;
const px = x => Math.round(x * S);            // 점
const end = x1 => Math.round((x1 + 1) * S) - 1; // 끝 칸(포함)

for (const f of fs.readdirSync(src + "/game/rooms").filter(f => /^[A-Z]\d+\.json$/.test(f))) {
  const t = JSON.parse(fs.readFileSync(src + "/game/rooms/" + f, "utf8"));
  // 벽에 붙어 있던 지형은 넓힌 뒤에도 벽에 붙인다.
  const was = t.size[0] * 40, now = t.size[0] * 60;
  t.ops = t.ops.map(o => [o[0], o[1] <= 2 ? o[1] : px(o[1]), o[2], o[3] >= was - 3 ? now - was + o[3] : end(o[3]), o[4], ...o.slice(5)]);
  for (const d of t.doors) if (d.x != null) { d.w = end(d.x + d.w - 1) - px(d.x) + 1; d.x = px(d.x); }
  for (const s of t.spawns) s.x = px(s.x);
  for (const p of t.props) p.x = px(p.x);
  for (const h of t.hazards) {
    if (Array.isArray(h.x)) h.x = h.x.map(px);
    else if (h.x != null) h.x = px(h.x);
    if (h.x0 != null) { h.x0 = px(h.x0); h.x1 = px(h.x1); }
  }
  fs.writeFileSync(out + f, JSON.stringify(t));
}

let check = fs.readFileSync(src + "/tools/mkrooms.mjs", "utf8");
for (const [a, b] of [
  ['const RD = "game/rooms/", UD = "game/rules/";', `const RD = ${JSON.stringify(out)}, UD = ${JSON.stringify(src + "/game/rules/")};`],
  ["SCW = 40", "SCW = 60"],
]) {
  if (!check.includes(a)) throw new Error("mkrooms.mjs가 바뀌었다: " + a);
  check = check.replace(a, b);
}
const tmp = out + "check.mjs";
fs.writeFileSync(tmp, check);
try { execFileSync("node", [tmp], { stdio: "inherit" }); }
finally { fs.rmSync(tmp); }
