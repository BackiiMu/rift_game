// 주인공 그림. 리그에서는 관절 좌표(skeleton)만 가져오고 몸, 옷, 머리는 여기서 직접 그린다.
// 디자인 원칙: 전신이 검은 가는 몸, 작은 머리, 길게 휘날리는 머리카락, 빛나는 눈. 위·앞의 빛 한 줄로 형태를 드러낸다.
// 큰 무기가 잘리지 않게 칸을 넉넉히 잡는다. scripts/player.gd의 CELL, player.tscn의 offset과 맞춘다.
export const CELL_W = 128, CELL_H = 96, FOOT_X = 64, FOOT_Y = 80;
const SCALE = 1.16, LEG = 1.08; // LEG: 다리를 더 길게
const K = 0.78; // 전체 축소. 방 틀(8px 칸)에 맞춰 키 34px 안팎

const C = {
  black: "#050408", far: "#14111c", // far: 뒤쪽 팔다리와 머리카락. 겹침이 보일 만큼만 다르다.
  edge: "#1d1929", eye: "#f4f0ff", rim: "#8d82b8",
};
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

export function drawHero(skeleton, pose, { wind = 0.2, phase = 0, weapon, offWeapon, angle = 0, swing, arc, streak, flip, rigAligned = false, handOnly = false } = {}) {
  const raw = skeleton(pose).joints;
  const hipY = raw.pelvis[1];
  const J = {};
  for (const [name, [x, y]] of Object.entries(raw)) {
    // 골반 아래는 늘리되 발은 바닥에 둔다.
    const yy = y > hipY ? y * LEG : y + hipY * (LEG - 1);
    J[name] = rigAligned ? [x / K, y / K] : [x * SCALE, /^(ankle|toe)/.test(name) ? Math.min(yy * SCALE, -1.2) : yy * SCALE];
  }

  const canvas = new Array(CELL_W * CELL_H).fill(null);
  // 한 겹을 그린다. 이미 그려진 것 위에는 어두운 선을 둘러 겹이 갈라져 보이게 한다.
  const layer = (paint, separate = true) => {
    const own = new Array(CELL_W * CELL_H).fill(null);
    const set = (x, y, c) => { if (x >= 0 && y >= 0 && x < CELL_W && y < CELL_H) own[y * CELL_W + x] = c; };
    const each = (test, color) => {
      for (let y = 0; y < CELL_H; y++) for (let x = 0; x < CELL_W; x++)
        if (test((x - FOOT_X) / K, (y - FOOT_Y) / K)) set(x, y, color);
    };
    paint({
      // 양 끝 굵기가 다른 막대
      limb: (a, b, ra, rb, color) => each((px, py) => {
        const dx = b[0] - a[0], dy = b[1] - a[1];
        const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy || 1)));
        return Math.hypot(px - a[0] - dx * t, py - a[1] - dy * t) <= Math.max(0.62 / K, ra + (rb - ra) * t);
      }, color),
      poly: (pts, color) => each((px, py) => {
        let inside = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const [xi, yi] = pts[i], [xj, yj] = pts[j];
          if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
        }
        return inside;
      }, color),
      dot: (p, color) => set(Math.round(p[0] * K) + FOOT_X, Math.round(p[1] * K) + FOOT_Y, color),
    });
    for (let y = 0; y < CELL_H; y++) for (let x = 0; x < CELL_W; x++) {
      const i = y * CELL_W + x;
      if (own[i]) canvas[i] = own[i];
      else if (separate && canvas[i] && (own[i - 1] || own[i + 1] || own[i - CELL_W] || own[i + CELL_W])) canvas[i] = C.edge;
    }
  };

  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const off = (p, x, y) => [p[0] + x, p[1] + y];
  // 몸통 축: 위(up)와 앞(fw)
  const spine = [J.neck[0] - J.pelvis[0], J.neck[1] - J.pelvis[1]];
  const sl = Math.hypot(...spine) || 1;
  const up = [spine[0] / sl, spine[1] / sl], fw = [-up[1], up[0]];
  const at = (p, f, u) => [p[0] + fw[0] * f + up[0] * u, p[1] + fw[1] * f + up[1] * u];

  // 흩날리는 가닥: 뿌리에서 끝으로 갈수록 가늘어지고 물결친다.
  const strand = (poly, root, { length, width, droop, lift = 0, shift = 0, color }) => {
    const top = [], bottom = [];
    for (let i = 0; i <= 12; i++) {
      const u = i / 12;
      const x = root[0] - u * length * (0.45 + 0.55 * wind);
      const y = root[1] + u * u * droop * (1 - wind * 0.9) + u * droop * 0.5 * (1 - wind) - u * lift * wind + Math.sin(phase + shift + u * 5) * 2.4 * u;
      const w = Math.max(0.9, width * (1 - u));
      top.push([x, y - w / 2]); bottom.unshift([x, y + w / 2]);
    }
    poly([...top, ...bottom], color);
  };

  const h = off(J.head, 0.5, 0.3);
  // 뒷머리: 길게 흘러내린 가닥
  if (!handOnly) layer(({ poly }) => {
    strand(poly, off(h, -1, -1), { length: 22, width: 6, droop: 22, lift: -1, shift: 0.7, color: C.far });
    strand(poly, off(h, -1, 1), { length: 14, width: 5, droop: 22, lift: -3, shift: 1.2, color: C.far });
  }, false);

  const arm = (side, far) => {
    const s = J["shoulder" + side], e = J["elbow" + side], h = J["hand" + side];
    const color = far ? C.far : C.black;
    layer(({ limb }) => {
      limb(s, e, 1.25, 0.8, color);
      limb(e, h, 0.8, 0.75, color);
      limb(h, mix(e, h, 1.1), 1.2, 0.8, color);
    });
  };
  const leg = (side, far) => {
    const hip = J["hip" + side], k = J["knee" + side], a = J["ankle" + side], t = J["toe" + side];
    const color = far ? C.far : C.black;
    layer(({ limb }) => {
      limb(hip, k, 1.7, 0.9, color);
      limb(k, a, 0.9, 0.7, color);
      limb(mix(k, a, 0.55), a, 1.15, 0.8, color); // 부츠
      limb(a, t, 1.1, 0.65, color);
    });
  };

  if (!handOnly) {
    arm("F", true);
    leg("F", true);
  }

  if (!handOnly) layer(({ poly, limb }) => {
    limb(J.pelvis, J.waist, 1.5, 1.05, C.black);
    poly([at(J.waist, -1.1, -0.5), at(J.chest, -2.6, 1.5), at(J.neck, -1.8, 0), at(J.neck, 1.3, 0), at(J.chest, 2.8, 1), at(J.waist, 1.1, -0.5)], C.black);
    limb(J.neck, h, 0.9, 0.9, C.black);
  }, false);

  if (!handOnly) leg("N", false);

  // 찢어진 옷자락 두 갈래
  if (!handOnly) layer(({ poly }) => {
    const sway = Math.sin(phase) * 1.8, trail = 5 + wind * 11;
    const hem = at(J.pelvis, -1.5, 0);
    poly([at(J.waist, -1.3, 0), at(J.waist, 1, 0), at(J.pelvis, 0, -2), [hem[0] - trail * 0.5, hem[1] + 11 - wind * 6], [hem[0] - trail * 0.45, hem[1] + 6 - wind * 3], [hem[0] - trail, hem[1] + 9 - wind * 7 + sway], [hem[0] - trail * 0.4, hem[1] + 1 - wind]], C.black);
  }, false);

  // 머리와 휘날리는 머리카락
  if (!handOnly) layer(({ limb, poly, dot }) => {
    limb(off(h, 0, -0.5), off(h, 0.5, 0.9), 2.7, 2, C.black);
    strand(poly, off(h, 0, -2.2), { length: 27, width: 7, droop: 17, lift: 4, shift: 0, color: C.black });
    strand(poly, off(h, -1, 0), { length: 21, width: 6, droop: 19, lift: 0, shift: 0.5, color: C.black });
    strand(poly, off(h, -0.5, -3), { length: 14, width: 4, droop: 9, lift: 6, shift: 0.3, color: C.black });
    // 앞머리
    poly([off(h, -2, -2.6), off(h, 1, -4), off(h, 3.6, -2.2), off(h, 3.8, 1), off(h, 1.8, -1.4), off(h, -1, -0.5)], C.black);
    dot(off(h, 1.8, 0), C.eye); dot(off(h, 2.8, 0), C.eye);
  }, false);

  if (handOnly) {
    layer(({ limb }) => {
      const hand = J.handN;
      limb(hand, mix(J.elbowN, hand, 1.1), 1.2, 0.8, C.black);
    }, false);
  } else {
    arm("N", false);
  }

  // 바깥 테두리: 위와 앞은 빛, 나머지는 어두운 선
  for (let pass = 0; pass < 2; pass++) {
    const holes = [];
    for (let y = 1; y < CELL_H - 1; y++) for (let x = 1; x < CELL_W - 1; x++) {
      const i = y * CELL_W + x;
      if (!canvas[i] && ((canvas[i - 1] && canvas[i + 1]) || (canvas[i - CELL_W] && canvas[i + CELL_W]))) holes.push(i);
    }
    for (const i of holes) canvas[i] = C.far;
  }

  const px = Buffer.alloc(CELL_W * CELL_H * 4);
  const has = (x, y) => x >= 0 && y >= 0 && x < CELL_W && y < CELL_H && canvas[y * CELL_W + x];
  for (let y = 0; y < CELL_H; y++) for (let x = 0; x < CELL_W; x++) {
    let color = canvas[y * CELL_W + x];
    if (!color) {
      if (has(x, y + 1) || (has(x - 1, y) && y - FOOT_Y < J.neck[1] * K)) color = C.rim;
    }
    if (color) px.set([...hex(color), 255], (y * CELL_W + x) * 4);
  }
  if (arc) drawArc(px, J.handN, arc);
  if (streak) drawStreak(px, J.handN, angle, streak);
  if (offWeapon) drawWeapon(px, offWeapon, J.handF, -angle, undefined);
  if (weapon) drawWeapon(px, weapon, J.handN, angle, swing, flip);
  return px;
}

// 기억에서 빌려 온 무기. 몸과 섞이지 않게 푸른 빛으로 그린다.
const GHOST = { core: "#f2fbff", body: "#9fd4ff", edge: "#4d7fd0" };
const REACH = { sword: 21, short: 15, axe: 26, hammer: 28, spear: 32, glaive: 25, chain: 36, great: 40, bow: 0 };

function plot(px, x, y, color, alpha) {
  const X = Math.round(x * K) + FOOT_X, Y = Math.round(y * K) + FOOT_Y;
  if (X >= 0 && Y >= 0 && X < CELL_W && Y < CELL_H) px.set([...hex(color), alpha], (Y * CELL_W + X) * 4);
}

// 검이 지나간 초승달. a0(시작) → a1(칼날이 지금 있는 곳). 앞으로 갈수록 두껍고 밝다.
function drawArc(px, hand, { a0, a1, r = 30, w = 13, alpha = 1, dx = -5, dy = 0, sq = 1 }) {
  const cx = hand[0] + dx, cy = hand[1] + dy, steps = Math.ceil(Math.abs(a1 - a0) * r * 1.6);
  for (let i = 0; i <= steps; i++) {
    const u = i / steps, a = a0 + (a1 - a0) * u;
    const thick = w * Math.pow(u, 1.3) * (u > 0.93 ? (1 - u) / 0.07 * 0.6 + 0.4 : 1);
    for (let k = 0; k <= thick; k += 0.6) {
      const f = thick ? k / thick : 0;
      const color = f < 0.3 && u > 0.35 ? GHOST.core : f < 0.7 ? GHOST.body : GHOST.edge;
      plot(px, cx + Math.cos(a) * (r - k), cy + Math.sin(a) * (r - k) * sq, color, Math.round(alpha * 255 * Math.min(1, 0.25 + u) * (1 - f * 0.45)));
    }
  }
}

// 찌르기의 빛줄기: 손에서 칼끝 너머까지
function drawStreak(px, hand, angle, { len = 46, w = 4, alpha = 1 }) {
  const d = [Math.cos(angle), Math.sin(angle)], n = [-d[1], d[0]];
  const at = (t, s) => [hand[0] + d[0] * t + n[0] * s, hand[1] + d[1] * t + n[1] * s];
  for (let t = -6; t <= len; t += 0.5) {
    const u = (t + 6) / (len + 6), half = w * Math.sin(Math.PI * Math.min(1, u * 0.85 + 0.1));
    for (let s = -half; s <= half; s += 0.6) {
      const f = Math.abs(s) / Math.max(half, 0.1);
      plot(px, ...at(t, s), f < 0.3 ? GHOST.core : f < 0.7 ? GHOST.body : GHOST.edge, Math.round(alpha * 255 * u * (1 - f * 0.5)));
    }
  }
  for (const s of [-1, 1]) for (let t = len * 0.15; t < len * 0.7; t += 0.6) plot(px, ...at(t, s * (w + 3)), GHOST.body, Math.round(alpha * 150));
}

function drawWeapon(px, type, hand, angle, swing, flip = 1) {
  const put = (x, y, color, alpha = 255) => {
    const X = Math.round(x * K) + FOOT_X, Y = Math.round(y * K) + FOOT_Y;
    if (X >= 0 && Y >= 0 && X < CELL_W && Y < CELL_H) px.set([...hex(color), alpha], (Y * CELL_W + X) * 4);
  };
  const d = [Math.cos(angle), Math.sin(angle)], n = [-d[1], d[0]];
  const pt = (along, side = 0) => [hand[0] + d[0] * along + n[0] * side, hand[1] + d[1] * along + n[1] * side];
  const line = (from, to, color, side = 0) => {
    for (let t = from; t <= to; t += 0.5) put(...pt(t, side), color);
  };
  const blade = (from, to, half) => {
    const dir = Math.sign(to - from), len = Math.abs(to - from);
    for (let i = 0; i <= len; i += 0.5) {
      const w = half * Math.min(1, (len - i) / 5);
      for (let k = -w; k <= w; k += 0.5) put(...pt(from + dir * i, k), Math.abs(k) >= w - 0.5 && w > 0.6 ? GHOST.edge : GHOST.body);
      put(...pt(from + dir * i), GHOST.core);
    }
  };
  // 휘두른 자리의 잔상
  if (swing !== undefined && type !== "bow") {
    const r = REACH[type];
    for (let i = 0; i <= 60; i++) {
      const u = i / 60, a = swing + (angle - swing) * u;
      for (let k = 0; k < 2 + u * 7; k += 0.7) put(hand[0] + Math.cos(a) * (r - k), hand[1] + Math.sin(a) * (r - k), k < 1.5 ? GHOST.core : GHOST.body, Math.round(40 + u * 150));
    }
  }
  if (type === "sword") { line(-4, 2, GHOST.edge); for (let k = -3; k <= 3; k += 0.5) put(...pt(3, k), GHOST.edge); blade(4, 26, 1.8); }
  if (type === "great") { line(-10, 3, GHOST.edge); for (let k = -7; k <= 7; k += 0.5) { put(...pt(4, k), GHOST.edge); put(...pt(5, k), GHOST.body); } blade(6, 40, 4.4); line(8, 30, GHOST.edge); }
  if (type === "short") { line(-3, 2, GHOST.edge); for (let k = -2; k <= 2; k += 0.5) put(...pt(3, k), GHOST.edge); blade(4, 16, 1.7); }
  if (type === "axe") {
    for (const s of [0, 0.8]) line(-7, 25, GHOST.edge, s);
    for (let t = 15; t <= 27; t += 0.5) { // 한쪽으로 벌어진 초승달 날
      const w = 3 + 9 * Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 14) / 14)));
      for (let k = 0; k <= w; k += 0.5) put(...pt(t, k * flip), k > w - 1.6 ? GHOST.core : k > w - 4 ? GHOST.body : GHOST.edge);
      for (let k = 0; k <= 2.5; k += 0.5) put(...pt(t, -k * flip), GHOST.edge);
    }
  }
  if (type === "hammer") {
    for (const s of [0, 0.8]) line(-9, 22, GHOST.edge, s);
    for (let t = 20; t <= 31; t += 0.5) for (let k = -9; k <= 9; k += 0.5)
      put(...pt(t, k), Math.abs(k) > 7.5 ? GHOST.core : t < 21.5 || t > 29.5 ? GHOST.edge : Math.abs(t - 25.5) < 1 ? GHOST.edge : GHOST.body);
  }
  if (type === "spear") { line(-13, 24, GHOST.body); blade(24, 33, 2.2); }
  if (type === "glaive") { line(-14, 14, GHOST.body); blade(14, 26, 2.4); blade(-14, -26, 2.4); }
  if (type === "chain") {
    line(-4, 8, GHOST.edge);
    for (let i = 8; i <= 39; i += 0.5)
      put(...pt(i, Math.sin((i - 8) * Math.PI / 31) * 5), i % 3 < 1 ? GHOST.core : GHOST.edge);
    blade(37, 43, 2.7);
    for (let i = 0; i <= 14; i += 0.4)
      put(...pt(6 + i * 0.48, -Math.sin(i * Math.PI / 20) * i * 0.8), i > 4 ? GHOST.core : GHOST.body);
  }
  if (type === "bow") {
    for (let k = -12; k <= 12; k += 0.5) put(...pt(3 - (k * k) / 26, k), GHOST.body);
    const pull = swing === undefined ? 0 : swing; // 활은 swing 값을 시위를 당긴 거리로 쓴다
    for (let k = -12; k <= 12; k += 0.5) put(...pt(-2.5 - pull * (1 - Math.abs(k) / 12), k), GHOST.edge);
    if (pull > 0) line(-2.5 - pull, 12, GHOST.core);
  }
}

// ---- 주인공 자세. 관절의 목표 위치만 새로 잡았다.
const idle = Array.from({ length: 8 }, (_, i) => {
  const b = Math.sin((i / 8) * Math.PI * 2);
  return [{ crouch: 3 + b * 0.6, lean: 3, fx: 5, fy: -16.5 + b * 0.5, bx: -5, by: -17 + b * 0.5, ffx: 6, fbx: -6 }, { wind: 0.5, phase: (i / 8) * Math.PI * 2 }];
});
// 낮게 숙이고 두 팔을 뒤로 뻗은 달리기
const stride = [
  { crouch: 6, ffx: 12, ffy: -3, fbx: -11, fby: -7 },
  { crouch: 8, ffx: 5, ffy: -4, fbx: -8, fby: -13 },
  { crouch: 6, ffx: -3, ffy: -4, fbx: 3, fby: -12 },
];
const run = [...stride, ...stride.map((p) => ({ crouch: p.crouch, ffx: p.fbx, ffy: p.fby, fbx: p.ffx, fby: p.ffy }))]
  .map((p, i) => [{ lean: 12, fx: -11, fy: -20 + (i % 3), bx: -8, by: -23 - (i % 3), ...p }, { wind: 1, phase: (i / 6) * Math.PI * 2 }]);
const guard = { crouch: 4, lean: 2, fx: 8, fy: -25, bx: 4, by: -23, ffx: 8, fbx: -8 };
const wind_up = { crouch: 7, lean: -1, fx: 0, fy: -23, bx: 10, by: -26, ffx: 9, fbx: -9 };
const extend = { crouch: 5, lean: 9, x: 1, fx: 21, fy: -23.5, bx: -6, by: -22, ffx: 12, fbx: -11 };
const punchKeys = [guard, wind_up, extend, { ...extend, crouch: 6, lean: 8, fx: 20 }];
const punch = Array.from({ length: 8 }, (_, i) => {
  const t = Math.min(i / 2, punchKeys.length - 1), k = Math.floor(t), a = punchKeys[k], b = punchKeys[Math.min(k + 1, punchKeys.length - 1)];
  const pose = {};
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) pose[key] = (a[key] ?? 0) + ((b[key] ?? 0) - (a[key] ?? 0)) * (t - k);
  return [pose, { wind: [0.2, 0.2, 0.3, 0.5, 0.9, 0.9, 0.7, 0.6][i], phase: i * 0.7 }];
});

const stance = { crouch: 4, lean: 3, ffx: 9, fbx: -9 };
function skill(weapon, count, keys, { trail = [], wind = 0.6, pull } = {}) {
  const lerp = (a, b, u) => a + ((b ?? a) - a) * u;
  const at = (i) => {
    const t = (i / (count - 1)) * (keys.length - 1), k = Math.min(Math.floor(t), keys.length - 2), u = t - k;
    const [a, angleA] = keys[k], [b, angleB] = keys[k + 1];
    const pose = {};
    for (const key of new Set([...Object.keys(stance), ...Object.keys(a), ...Object.keys(b)]))
      pose[key] = lerp(a[key] ?? stance[key] ?? 0, b[key] ?? stance[key] ?? 0, u);
    return [pose, lerp(angleA, angleB, u)];
  };
  return Array.from({ length: count }, (_, i) => {
    const [pose, angle] = at(i);
    const swing = pull ? pull[i] : trail.includes(i) ? at(i - 1)[1] : undefined;
    return [pose, { weapon, angle, swing, wind, phase: i * 0.7 }];
  });
}

const swordFrames = (frames) => frames.map(([pose, angle, extra = {}], i) =>
  [{ ...stance, ...pose }, { weapon: "sword", angle, wind: 0.5, phase: i * 0.8, ...extra }]);
// 1타 내려베기: 뽑기 → 뒤로 젖혀 모으기(멈춤) → 한 번에 내려긋기 → 낮게 버티기 → 일어서기
const READY = { fx: 9, fy: -21, bx: -1, by: -22, lean: 3, crouch: 4 };
const HIGH = { fx: -7, fy: -34, bx: 10, by: -28, lean: -6, crouch: 6, ffx: 7, fbx: -10 };
const LOW = { fx: 19, fy: -14, bx: -12, by: -25, lean: 14, crouch: 11, ffx: 17, fbx: -15 };
const sword = swordFrames([
  [READY, 0.35],
  [{ fx: 2, fy: -32, bx: 7, by: -26, lean: -2, crouch: 5 }, -1.8],
  [HIGH, -2.7, { wind: 0.3 }],
  [{ ...HIGH, fx: -8, lean: -7, crouch: 7, ffx: 10, ffy: -4 }, -2.85, { wind: 0.3 }],
  [{ fx: 15, fy: -33, bx: -2, by: -27, lean: 7, crouch: 5, ffx: 16, ffy: -3, fbx: -12 }, -0.7, { wind: 1, arc: { a0: -2.8, a1: -0.6, r: 33, w: 12 } }],
  [LOW, 0.85, { wind: 1, arc: { a0: -2.3, a1: 0.95, r: 36, w: 17, dx: -9, dy: -6 } }],
  [{ ...LOW, fx: 18, fy: -12, crouch: 12 }, 1.2, { wind: 0.9, arc: { a0: -1.0, a1: 1.25, r: 35, w: 11, alpha: 0.7, dx: -8, dy: -6 } }],
  [{ ...LOW, fx: 18, fy: -12 }, 1.25, { wind: 0.7, arc: { a0: 0.2, a1: 1.3, r: 34, w: 6, alpha: 0.35, dx: -7, dy: -5 } }],
  [{ ...LOW, fx: 17, fy: -13, lean: 12, crouch: 10 }, 1.25],
  [{ fx: 13, fy: -18, bx: -5, by: -23, lean: 8, crouch: 7, ffx: 13, fbx: -12 }, 0.8],
  [READY, 0.4],
]);
// 2타 올려베기: 칼을 뒤 아래로 감았다가 몸을 펴며 쳐올린다
const COIL = { fx: 5, fy: -13, bx: 9, by: -22, lean: 12, crouch: 12, ffx: 13, fbx: -13 };
const TALL = { fx: 9, fy: -39, bx: -11, by: -22, lean: -5, crouch: 1, ffx: 9, fbx: -8 };
const sword2 = swordFrames([
  [{ ...LOW, fx: 14, fy: -13 }, 1.4],
  [COIL, 2.5, { wind: 0.3 }],
  [{ ...COIL, fx: 3, crouch: 13, lean: 13 }, 2.7, { wind: 0.3 }],
  [{ fx: 19, fy: -19, bx: -6, by: -24, lean: 10, crouch: 8, ffx: 14, fbx: -12 }, 0.25, { wind: 1, arc: { a0: 2.6, a1: 0.1, r: 34, w: 14, dx: -8, sq: 0.8 } }],
  [{ fx: 17, fy: -35, bx: -10, by: -23, lean: 0, crouch: 3, ffx: 11, fbx: -9 }, -1.3, { wind: 1, arc: { a0: 2.1, a1: -1.4, r: 35, w: 17, dx: -9, dy: 6 } }],
  [TALL, -2.1, { wind: 1, arc: { a0: 0.6, a1: -2.1, r: 34, w: 11, alpha: 0.7, dy: 5 } }],
  [{ ...TALL, fy: -40 }, -2.2, { wind: 0.8, arc: { a0: -0.8, a1: -2.2, r: 33, w: 6, alpha: 0.35, dy: 4 } }],
  [{ ...TALL, fy: -38, crouch: 2 }, -2.2],
  [{ fx: 10, fy: -30, bx: -5, by: -23, lean: 0, crouch: 4 }, -1.3],
  [READY, -0.2],
]);
// 3타 찌르기: 몸을 깊이 당겨 모은 뒤 길게 파고든다
const DRAW = { fx: -10, fy: -23, bx: 15, by: -26, lean: -7, crouch: 11, ffx: 8, fbx: -12 };
const LUNGE = { fx: 27, fy: -22, bx: -17, by: -25, lean: 17, crouch: 11, x: 3, ffx: 22, fbx: -19 };
const sword3 = swordFrames([
  [{ fx: 2, fy: -26, bx: 7, by: -24, lean: -1, crouch: 6 }, -0.2],
  [DRAW, 0, { wind: 0.3 }],
  [{ ...DRAW, fx: -12, crouch: 12, lean: -8 }, 0, { wind: 0.3 }],
  [{ ...DRAW, fx: -12, crouch: 12, lean: -8 }, 0, { wind: 0.3, streak: { len: 8, w: 6, alpha: 0.6 } }],
  [{ fx: 17, fy: -23, bx: -8, by: -25, lean: 10, crouch: 9, ffx: 20, ffy: -4, fbx: -14 }, 0, { wind: 1, streak: { len: 40, w: 5 } }],
  [LUNGE, 0, { wind: 1, streak: { len: 44, w: 7 } }],
  [{ ...LUNGE, fx: 28 }, 0, { wind: 1, streak: { len: 42, w: 4, alpha: 0.7 } }],
  [{ ...LUNGE, crouch: 12 }, 0.03, { wind: 0.8, streak: { len: 36, w: 2, alpha: 0.35 } }],
  [{ ...LUNGE, fx: 25, lean: 14 }, 0.08],
  [{ fx: 19, fy: -20, bx: -7, by: -23, lean: 9, crouch: 8, ffx: 14, fbx: -13 }, 0.35],
  [READY, 0.35],
]);
const two = (p) => ({ ...p, bx: p.fx - 4, by: p.fy + 2 });
const great = [
  [{ fx: 9, fy: -20, lean: 3, crouch: 5 }, 0.45],
  [{ fx: 1, fy: -17, lean: 7, crouch: 8, ffx: 10, fbx: -10 }, 1.9],
  [{ fx: -5, fy: -16, lean: 10, crouch: 11, ffx: 11, fbx: -12 }, 2.8],
  [{ fx: -6, fy: -16, lean: 11, crouch: 12, ffx: 11, fbx: -12 }, 2.9],
  [{ fx: -7, fy: -27, lean: 2, crouch: 8 }, -2.95],
  [{ fx: -4, fy: -38, lean: -4, crouch: 4, ffx: 8 }, -2.45],
  [{ fx: -2, fy: -41, lean: -9, crouch: 3, ffx: 9, ffy: -6 }, -2.7],
  [{ fx: -3, fy: -41, lean: -10, crouch: 4, ffx: 11, ffy: -8 }, -2.8],
  [{ fx: 12, fy: -38, lean: 6, crouch: 4, ffx: 17, ffy: -6, fbx: -12 }, -0.95, { wind: 1, arc: { a0: -2.9, a1: -0.85, r: 46, w: 18, dx: -8 } }],
  [{ fx: 20, fy: -11, lean: 17, crouch: 14, ffx: 19, fbx: -17 }, 0.36, { wind: 1, arc: { a0: -2.5, a1: 0.55, r: 50, w: 27, dx: -12, dy: -10 } }],
  [{ fx: 20, fy: -10, lean: 18, crouch: 15, ffx: 19, fbx: -17 }, 0.38, { wind: 1, arc: { a0: -1.4, a1: 0.6, r: 49, w: 17, alpha: 0.75, dx: -11, dy: -9 } }],
  [{ fx: 20, fy: -10, lean: 17, crouch: 15, ffx: 19, fbx: -17 }, 0.38, { wind: 0.8, arc: { a0: -0.4, a1: 0.65, r: 47, w: 8, alpha: 0.4, dx: -10, dy: -8 } }],
  [{ fx: 20, fy: -10, lean: 16, crouch: 14, ffx: 19, fbx: -17 }, 0.38],
  [{ fx: 20, fy: -10, lean: 16, crouch: 14, ffx: 19, fbx: -17 }, 0.38],
  [{ fx: 16, fy: -13, lean: 11, crouch: 12, ffx: 15, fbx: -14 }, 0.55],
  [{ fx: 13, fy: -18, lean: 7, crouch: 8, ffx: 12, fbx: -11 }, 0.6],
  [{ fx: 9, fy: -20, lean: 3, crouch: 5 }, 0.45],
].map(([pose, angle, extra = {}], i) => [two({ ...stance, ...pose }), { weapon: "great", angle, wind: 0.5, phase: i * 0.7, ...extra }]);
const glaive = skill("glaive", 16, [
  [{ fx: 8, fy: -26, bx: -4, by: -24 }, -2.4], [{ fx: 14, fy: -28, bx: -6, by: -24, lean: 6 }, 0.7],
  [{ fx: 6, fy: -30, bx: -4, by: -24, lean: 2 }, 3.9], [{ fx: 15, fy: -25, bx: -7, by: -23, lean: 7 }, 7.0],
  [{ fx: 10, fy: -24, bx: -5, by: -23, lean: 4 }, 10.1],
], { trail: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], wind: 0.9 });
const rise = skill("spear", 8, [
  [{ fx: 8, fy: -20, bx: -2, by: -19, lean: 6, crouch: 9 }, -0.75],
  [{ fx: 17, fy: -32, bx: 6, by: -24, lean: 10, crouch: 2, ffx: 4, ffy: -11, fbx: -7, fby: -5 }, -0.8],
  [{ fx: 18, fy: -33, bx: 7, by: -25, lean: 10, crouch: 2, ffx: 4, ffy: -12, fbx: -8, fby: -6 }, -0.8],
  [{ fx: 13, fy: -28, bx: 2, by: -23, lean: 4, ffx: 5, ffy: -9, fbx: -5, fby: -8 }, -0.5],
], { wind: 1 });

// ---- 연속 공격, 띄우기, 공중 공격
const punch2 = punch.map(([p, o]) => [{ ...p, fx: p.bx + 2, fy: p.by - 2, bx: p.fx, by: p.fy, lean: (p.lean ?? 0) + 1 }, o]);
const tween = (keys, count, wind) => Array.from({ length: count }, (_, i) => {
  const t = (i / (count - 1)) * (keys.length - 1), k = Math.min(Math.floor(t), keys.length - 2), u = t - k;
  const pose = {};
  for (const key of new Set([...Object.keys(keys[k]), ...Object.keys(keys[k + 1])])) pose[key] = (keys[k][key] ?? 0) + ((keys[k + 1][key] ?? 0) - (keys[k][key] ?? 0)) * u;
  return [pose, { wind, phase: i * 0.7 }];
});
// 마무리 돌려차기
const punch3 = tween([guard,
  { crouch: 8, lean: -2, fx: 2, fy: -24, bx: 8, by: -25, ffx: 6, ffy: 0, fbx: -8 },
  { crouch: 3, lean: -6, x: 3, fx: -8, fy: -28, bx: 6, by: -30, ffx: 23, ffy: -22, fbx: -4 },
  { crouch: 3, lean: -5, x: 3, fx: -7, fy: -27, bx: 6, by: -29, ffx: 21, ffy: -19, fbx: -4 },
  guard], 10, 0.9);
const launch = skill("sword", 8, [
  [{ fx: 10, fy: -12, bx: -4, by: -22, lean: 8, crouch: 10 }, 1.3], [{ fx: 12, fy: -11, bx: -5, by: -22, lean: 9, crouch: 11 }, 1.2],
  [{ fx: 17, fy: -29, bx: -6, by: -22, lean: 3, crouch: 2 }, -0.8], [{ fx: 6, fy: -39, bx: -7, by: -23, lean: -3, crouch: 0 }, -1.8],
  [{ fx: 5, fy: -38, bx: -7, by: -23, lean: -2, crouch: 1 }, -1.9],
], { trail: [3, 4, 5], wind: 0.9 });
const AIR = { crouch: 2, ffx: 7, ffy: -13, fbx: -7, fby: -7 };
const air = (keys, trail) => skill("sword", 8, keys.map(([p, a]) => [{ ...AIR, ...p }, a]), { trail, wind: 1 });
const air1 = air([[{ fx: -2, fy: -33, bx: 8, by: -26 }, -2.3], [{ fx: 18, fy: -26, bx: -5, by: -22, lean: 6 }, -0.3], [{ fx: 15, fy: -15, bx: -7, by: -22, lean: 7 }, 1.2]], [2, 3, 4, 5]);
const air2 = air([[{ fx: 14, fy: -14, bx: -6, by: -22, lean: 6 }, 1.4], [{ fx: 19, fy: -27, bx: -5, by: -23, lean: 4 }, -0.3], [{ fx: 5, fy: -36, bx: -6, by: -25 }, -2.0]], [2, 3, 4, 5]);
const air3 = air([[{ fx: -4, fy: -36, bx: -6, by: -34, lean: -4 }, -2.6], [{ fx: 6, fy: -37, bx: 3, by: -35 }, -1.6], [{ fx: 17, fy: -16, bx: 13, by: -18, lean: 11 }, 0.8], [{ fx: 15, fy: -13, bx: 11, by: -16, lean: 10 }, 1.3]], [3, 4, 5, 6]);

// 내려찍기: 검을 치켜들었다가 아래로 꽂고, 착지하면 무릎을 꿇는다.
const plunge = skill("great", 6, [
  [{ crouch: 2, lean: -3, fx: 2, fy: -38, bx: -1, by: -37, ffx: 6, ffy: -16, fbx: -6, fby: -10 }, -1.5],
  [{ crouch: 2, lean: 6, fx: 9, fy: -20, bx: 6, by: -22, ffx: 3, ffy: -14, fbx: -9, fby: -18 }, 1.45],
  [{ crouch: 2, lean: 6, fx: 9, fy: -19, bx: 6, by: -21, ffx: 3, ffy: -14, fbx: -9, fby: -18 }, 1.5],
], { wind: 1 });
const plunge_land = skill("great", 6, [
  [{ crouch: 11, lean: 10, fx: 12, fy: -10, bx: 9, by: -12, ffx: 12, fbx: -13 }, 1.35],
  [{ crouch: 10, lean: 9, fx: 12, fy: -11, bx: 9, by: -13, ffx: 12, fbx: -12 }, 1.35],
  [{ crouch: 4, lean: 4, fx: 9, fy: -20, bx: 4, by: -21 }, 0.7],
]);

// ---- 대검 콤보: 1타 횡베기 → 2타 올려치기 → 3타 내려찍기(great)
const greatFrames = (frames) => frames.map(([pose, angle, extra = {}], i) =>
  [two({ ...stance, ...pose }), { weapon: "great", angle, wind: 0.5, phase: i * 0.8, ...extra }]);
const REST = { fx: 9, fy: -20, lean: 3, crouch: 5 };
const BACK = { fx: -7, fy: -23, lean: -4, crouch: 9, ffx: 8, fbx: -12 };
const SWEPT = { fx: 22, fy: -23, lean: 13, crouch: 10, ffx: 19, fbx: -16 };
const great1 = greatFrames([
  [REST, 0.45],
  [{ ...BACK, fx: -3, lean: -2, crouch: 8 }, 3.0],
  [BACK, 3.1, { wind: 0.3 }],
  [{ ...BACK, fx: -9, crouch: 10, lean: -5 }, 3.15, { wind: 0.3 }],
  [{ fx: 14, fy: -21, lean: 6, crouch: 10, ffx: 16, ffy: -3, fbx: -13 }, 1.2, { wind: 1, arc: { a0: 3.2, a1: 1.0, r: 46, w: 17, sq: 0.38 } }],
  [SWEPT, -0.05, { wind: 1, arc: { a0: 3.3, a1: -0.15, r: 50, w: 24, sq: 0.4 } }],
  [{ ...SWEPT, fx: 18, fy: -26 }, -0.7, { wind: 0.9, arc: { a0: 1.8, a1: -0.4, r: 49, w: 14, sq: 0.4, alpha: 0.7 } }],
  [{ ...SWEPT, fx: 11, fy: -29, lean: 8 }, -1.35, { wind: 0.8, arc: { a0: 0.8, a1: -0.5, r: 48, w: 7, sq: 0.4, alpha: 0.35 } }],
  [{ fx: 8, fy: -29, lean: 4, crouch: 7 }, -1.5],
  [{ fx: 9, fy: -24, lean: 3, crouch: 6 }, -0.6],
  [REST, 0.3],
]);
const DIP = { fx: 2, fy: -13, lean: 12, crouch: 13, ffx: 13, fbx: -13 };
const great2 = greatFrames([
  [{ fx: 13, fy: -15, lean: 8, crouch: 10 }, 0.9],
  [DIP, 2.45, { wind: 0.3 }],
  [{ ...DIP, fx: 0, crouch: 14, lean: 13 }, 2.65, { wind: 0.3 }],
  [{ fx: 19, fy: -17, lean: 10, crouch: 9, ffx: 16, fbx: -13 }, 0.35, { wind: 1, arc: { a0: 2.65, a1: 0.25, r: 46, w: 20, dx: -10, sq: 0.8 } }],
  [{ fx: 16, fy: -37, lean: -3, crouch: 2, ffx: 12, fbx: -9 }, -1.35, { wind: 1, arc: { a0: 2.2, a1: -1.45, r: 48, w: 26, dx: -10, dy: 8, sq: 0.85 } }],
  [{ fx: 7, fy: -41, lean: -8, crouch: 2 }, -2.2, { wind: 0.9, arc: { a0: 0.5, a1: -2.2, r: 46, w: 14, alpha: 0.7, dy: 7 } }],
  [{ fx: 6, fy: -41, lean: -8, crouch: 2 }, -2.3, { wind: 0.8, arc: { a0: -1.0, a1: -2.3, r: 45, w: 7, alpha: 0.35, dy: 6 } }],
  [{ fx: 6, fy: -40, lean: -7, crouch: 3 }, -2.3],
  [{ fx: 6, fy: -33, lean: -2, crouch: 5 }, -1.9],
  [{ fx: 9, fy: -26, lean: 1, crouch: 5 }, -0.8],
]);
// 공중: 같은 휘두르기에 다리만 띄운다.
const airborne = (frames) => frames.map(([p, o]) => [{ ...p, ...AIR }, o]);

// ---- 무기별 동작. 프레임 하나씩: [자세, 무기 각도, 효과]
const make = (weapon, frames, hands = 1) => frames.map(([pose, angle, extra = {}], i) => {
  const p = { ...stance, bx: -4, by: -23, ...pose };
  return [hands === 2 ? two(p) : p, { weapon, angle, wind: 0.5, phase: i * 0.8, ...extra }];
});
const P = (fx, fy, lean = 3, crouch = 4, more = {}) => ({ fx, fy, lean, crouch, ...more });
const feet = (ffx, fbx, more = {}) => ({ ffx, fbx, ...more });
const cutArc = (a0, a1, r, w, more = {}) => ({ wind: 1, arc: { a0, a1, r, w, ...more } });
const fade = (a0, a1, r, w, more = {}) => ({ wind: 0.8, arc: { a0, a1, r, w, alpha: 0.45, ...more } });
const stab = (len, w = 5, alpha = 1) => ({ wind: 1, streak: { len, w, alpha } });
const HOP = feet(9, -9, { ffy: -15, fby: -11 });

// 숏소드: 빠르고 짧다. 찌르기 → 교차 베기(2타) → 회전 베기(2타)
const SR = P(10, -22);
const short = make("short", [
  [SR, 0.2], [P(0, -23, -2, 7, { bx: 12, by: -25 }), 0, { wind: 0.3 }], [P(-3, -23, -3, 8, { bx: 13, by: -26 }), 0, { wind: 0.3 }],
  [P(18, -23, 8, 8, feet(15, -12)), 0, stab(22, 4)], [P(25, -23, 13, 9, feet(18, -14)), 0, stab(30, 5)],
  [P(25, -23, 12, 9, feet(18, -14)), 0.02, stab(24, 2, 0.4)], [P(18, -23, 8, 7, feet(13, -11)), 0.15], [SR, 0.25],
]);
const short2 = make("short", [
  [P(14, -15, 8, 7), 1.2], [P(-2, -32, -3, 5), -2.6, { wind: 0.3 }],
  [P(16, -29, 7, 6, feet(14, -11)), -0.4, cutArc(-2.7, -0.3, 25, 9)], [P(19, -15, 11, 9, feet(16, -13)), 1.0, cutArc(-2.2, 1.1, 28, 13)],
  [P(18, -24, 8, 6, feet(16, -13)), -0.2, cutArc(1.4, -0.3, 27, 12)], [P(12, -35, 0, 3, feet(12, -10)), -1.6, cutArc(0.8, -1.7, 27, 13)],
  [P(10, -36, -2, 3), -1.9, fade(-0.4, -1.9, 26, 6)], [P(10, -28, 2, 4), -0.8], [SR, 0.2],
]);
const short3 = make("short", [
  [P(2, -20, 6, 10), 2.3], [P(-6, -20, 8, 12), 3.0, { wind: 0.3 }], [P(-7, -20, 9, 13), 3.1, { wind: 0.3 }],
  [P(18, -23, 10, 9, feet(15, -13)), 0, cutArc(3.2, -0.1, 29, 13, { sq: 0.42 })],
  [P(-9, -25, 0, 8), 3.15, cutArc(0.2, -3.2, 29, 11, { sq: 0.42 })],
  [P(8, -13, 10, 11), 1.6, { wind: 1 }],
  [P(21, -25, 9, 5, { x: 3, ...feet(18, -14) }), -0.5, cutArc(2.6, -0.6, 31, 16)],
  [P(14, -38, -5, 1, { x: 3, ...feet(12, -8, { ffy: -6, fby: -4 }) }), -1.7, cutArc(1.4, -1.8, 31, 17)],
  [P(12, -39, -5, 2, { x: 2 }), -2.0, fade(-0.2, -2.0, 30, 9)],
  [P(10, -33, -1, 5), -1.6], [P(10, -26, 2, 5), -0.6], [SR, 0.2],
]);

// 도끼: 찍기 → 휘감아 올리기 → 뛰어 찍기
const XR = P(9, -21);
const axe = make("axe", [
  [XR, 0.4], [P(1, -33, -2, 5), -1.9], [P(-6, -37, -7, 6, feet(8, -11)), -2.6, { wind: 0.3 }],
  [P(-7, -37, -8, 8, feet(11, -11, { ffy: -4 })), -2.75, { wind: 0.3 }],
  [P(15, -34, 7, 5, feet(17, -12, { ffy: -3 })), -0.7, cutArc(-2.8, -0.6, 38, 15, { dx: -7 })],
  [P(20, -13, 15, 12, feet(18, -16)), 0.8, cutArc(-2.3, 0.9, 41, 22, { dx: -10, dy: -7 })],
  [P(19, -12, 15, 13, feet(18, -16)), 0.9, fade(-0.9, 0.95, 40, 13, { dx: -9, dy: -7 })],
  [P(19, -12, 14, 13, feet(18, -16)), 0.9, fade(0.2, 0.95, 39, 6, { dx: -8, dy: -6 })],
  [P(18, -13, 12, 11, feet(17, -15)), 0.85], [P(13, -18, 7, 7), 0.7], [XR, 0.45],
]);
const axe2 = make("axe", [
  [P(14, -14, 10, 9), 1.3, { flip: -1 }], [P(3, -14, 12, 12, feet(13, -13)), 2.55, { wind: 0.3, flip: -1 }],
  [P(0, -14, 13, 13, feet(13, -13)), 2.7, { wind: 0.3, flip: -1 }],
  [P(19, -19, 10, 8, feet(15, -12)), 0.25, { flip: -1, ...cutArc(2.7, 0.15, 38, 17, { dx: -9, sq: 0.8 }) }],
  [P(15, -36, 0, 3, feet(11, -9)), -1.4, { flip: -1, ...cutArc(2.3, -1.45, 40, 23, { dx: -10, dy: 7 }) }],
  [P(-3, -39, -7, 2), -2.6, { flip: -1, ...cutArc(0.1, -2.65, 39, 17, { dy: 6 }) }],
  [P(-5, -38, -8, 3), -2.75, { flip: -1, ...fade(-1.4, -2.75, 38, 8, { dy: 5 }) }],
  [P(-4, -37, -7, 4), -2.7, { flip: -1 }], [P(2, -31, -2, 5), -2.0, { flip: -1 }], [P(9, -25, 2, 5), -0.8], [XR, 0.3],
]);
const axe3 = make("axe", [
  [XR, 0.4], [P(2, -16, 10, 13, feet(12, -12)), 2.2], [P(-3, -32, -2, 2, HOP), -2.2, { wind: 1 }],
  [P(-6, -40, -9, 1, HOP), -2.8, { wind: 1 }], [P(-7, -40, -10, 2, HOP), -2.9, { wind: 1 }],
  [P(12, -39, 5, 2, HOP), -1.0, cutArc(-3.0, -0.9, 42, 20, { dx: -7 })],
  [P(21, -14, 17, 15, feet(20, -18)), 0.7, cutArc(-2.9, 0.8, 45, 29, { dx: -11, dy: -9 })],
  [P(21, -12, 18, 16, feet(20, -18)), 0.7, fade(-1.5, 0.8, 44, 19, { dx: -10, dy: -8 })],
  [P(21, -12, 18, 16, feet(20, -18)), 0.7, fade(-0.3, 0.8, 42, 9, { dx: -9, dy: -7 })],
  [P(21, -12, 16, 15, feet(20, -18)), 0.7], [P(20, -12, 15, 14, feet(19, -17)), 0.72],
  [P(16, -15, 11, 11, feet(15, -14)), 0.75], [P(12, -19, 6, 7), 0.6], [XR, 0.45],
]);

// 망치: 가장 느리고 가장 세다. 옆으로 후려치기 → 올려치기 → 뛰어올라 내리찍기
const HR = P(9, -20, 3, 5);
const hammer = make("hammer", [
  [HR, 0.55], [P(-3, -21, -2, 9, feet(8, -12)), 2.7],
  [P(-7, -22, -5, 11, feet(8, -13)), 3.1, { wind: 0.3 }], [P(-8, -22, -6, 12, feet(9, -13)), 3.15, { wind: 0.3 }],
  [P(-9, -22, -7, 12, feet(10, -13, { ffy: -4 })), 3.2, { wind: 0.3 }],
  [P(13, -21, 6, 11, feet(17, -13, { ffy: -2 })), 1.25, cutArc(3.2, 1.0, 40, 18, { sq: 0.4 })],
  [P(22, -23, 14, 11, feet(21, -17)), 0, cutArc(3.35, -0.15, 45, 27, { sq: 0.44 })],
  [P(18, -26, 12, 10, feet(21, -17)), -0.75, cutArc(1.8, -0.5, 44, 18, { sq: 0.44, alpha: 0.7 })],
  [P(10, -30, 6, 8, feet(20, -16)), -1.5, fade(0.6, -0.8, 43, 9, { sq: 0.44 })],
  [P(5, -30, 2, 7, feet(17, -13)), -1.9], [P(6, -28, 2, 7, feet(15, -12)), -1.6], [P(9, -23, 3, 6), -0.4], [HR, 0.4],
], 2);
const hammer2 = make("hammer", [
  [P(10, -15, 7, 9), 1.15], [P(-4, -15, 12, 13, feet(13, -14)), 2.45, { wind: 0.3 }],
  [P(-6, -15, 13, 14, feet(13, -14)), 2.55, { wind: 0.3 }], [P(-7, -15, 13, 14, feet(13, -14)), 2.6, { wind: 0.3 }],
  [P(12, -13, 11, 11, feet(16, -13)), 1.0, cutArc(2.65, 1.0, 40, 18, { sq: 0.75 })],
  [P(20, -27, 5, 6, feet(15, -11)), -0.5, cutArc(2.7, -0.5, 44, 27, { dx: -10, dy: 6, sq: 0.85 })],
  [P(10, -40, -9, 1, feet(11, -8, { ffy: -5 })), -1.85, cutArc(1.0, -1.9, 44, 22, { dy: 7 })],
  [P(8, -41, -11, 1, feet(10, -8, { ffy: -4 })), -2.1, fade(-0.5, -2.1, 43, 12, { dy: 6 })],
  [P(7, -40, -10, 2), -2.15], [P(7, -40, -9, 3), -2.15], [P(8, -34, -4, 5), -1.8], [P(9, -27, 0, 6), -1.0], [HR, 0.4],
], 2);
const hammer3 = make("hammer", [
  [HR, 0.55], [P(1, -30, -1, 8, feet(11, -11)), -1.7], [P(-4, -39, -8, 7, feet(10, -11)), -2.5, { wind: 0.3 }],
  [P(-5, -42, -11, 9, feet(11, -12)), -2.8, { wind: 0.3 }], [P(-3, -42, -10, 11, feet(11, -12)), -2.75, { wind: 0.3 }],
  [P(-5, -42, -12, 12, feet(11, -12)), -2.85, { wind: 0.3 }],
  [P(-4, -41, -9, 1, HOP), -2.9, { wind: 1 }], [P(-3, -42, -9, 0, feet(9, -9, { ffy: -19, fby: -16 })), -2.9, { wind: 1 }],
  [P(12, -40, 6, 2, HOP), -1.1, cutArc(-3.0, -1.0, 44, 22, { dx: -7 })],
  [P(22, -13, 19, 17, feet(21, -19)), 0.42, cutArc(-2.8, 0.6, 48, 32, { dx: -12, dy: -10 })],
  [P(22, -12, 20, 18, feet(21, -19)), 0.42, fade(-1.5, 0.6, 47, 22, { dx: -11, dy: -9, alpha: 0.7 })],
  [P(22, -12, 20, 18, feet(21, -19)), 0.42, fade(-0.5, 0.6, 45, 10, { dx: -10, dy: -8 })],
  [P(22, -12, 19, 17, feet(21, -19)), 0.42], [P(22, -12, 18, 17, feet(21, -19)), 0.42],
  [P(21, -12, 17, 16, feet(20, -18)), 0.45], [P(17, -15, 12, 13, feet(16, -15)), 0.6],
  [P(13, -18, 7, 9), 0.65], [HR, 0.55],
], 2);

// 창: 깊은 찌르기 → 세 번 연속 찌르기 → 머리 위로 돌려 후려치기
const PR = P(9, -22);
const spear = make("spear", [
  [PR, 0], [P(-3, -23, -4, 8, { bx: -12, by: -23 }), 0, { wind: 0.3 }], [P(-5, -23, -5, 10, { bx: -14, by: -23 }), 0, { wind: 0.3 }],
  [P(18, -23, 9, 9, { bx: 2, by: -23, ...feet(17, -13) }), 0, stab(38, 5)],
  [P(23, -23, 13, 10, { bx: 8, by: -23, ...feet(20, -16) }), 0, stab(42, 6)],
  [P(23, -23, 12, 10, { bx: 8, by: -23, ...feet(20, -16) }), 0.02, stab(36, 3, 0.45)],
  [P(20, -23, 10, 9, { bx: 5, by: -23, ...feet(17, -14) }), 0.02], [P(14, -23, 5, 6, { bx: 0, by: -23 }), 0], [PR, 0],
]);
const spear2 = make("spear", [
  [P(2, -25, -2, 7, { bx: -10, by: -24 }), -0.1],
  [P(22, -28, 10, 8, { bx: 7, by: -25, ...feet(16, -13) }), -0.24, stab(38, 4)], [P(20, -28, 9, 8, { bx: 6, by: -25, ...feet(16, -13) }), -0.24],
  [P(1, -20, 0, 9, { bx: -11, by: -22 }), 0.1],
  [P(22, -17, 12, 11, { bx: 7, by: -21, ...feet(17, -14) }), 0.26, stab(38, 4)], [P(20, -17, 11, 11, { bx: 6, by: -21, ...feet(17, -14) }), 0.26],
  [P(-4, -23, -3, 9, { bx: -13, by: -23 }), 0, { wind: 0.3 }],
  [P(24, -23, 14, 10, { bx: 9, by: -23, ...feet(21, -17) }), 0, stab(42, 7)], [P(24, -23, 13, 10, { bx: 9, by: -23, ...feet(21, -17) }), 0, stab(36, 3, 0.45)],
  [P(18, -23, 8, 8, { bx: 4, by: -23 }), 0], [PR, 0],
]);
const spear3 = make("spear", [
  [P(-3, -28, -3, 7), -2.8], [P(-1, -37, -6, 6), -3.6, { wind: 0.3 }],
  [P(4, -42, -4, 5), -1.9, cutArc(-3.6, -1.9, 33, 13, { dx: -1, dy: 1, sq: 0.6 })],
  [P(8, -41, 0, 5), 0.1, cutArc(-2.6, 0.2, 34, 14, { dx: -3, sq: 0.55 })],
  [P(3, -40, -2, 5), 2.2, cutArc(-0.4, 2.3, 34, 14, { dx: -1, sq: 0.55 })],
  [P(0, -41, -4, 5), 4.1, cutArc(1.6, 4.2, 34, 14, { dx: 0, sq: 0.55 })],
  [P(2, -42, -6, 6, feet(12, -11, { ffy: -4 })), 5.2, cutArc(3.0, 5.3, 34, 13, { sq: 0.6 })],
  [P(16, -36, 6, 6, feet(17, -13, { ffy: -3 })), 5.9, cutArc(3.6, 6.0, 38, 17)],
  [P(21, -15, 15, 12, feet(20, -17)), 6.95, cutArc(3.9, 7.05, 42, 23, { dx: -10, dy: -7 })],
  [P(20, -14, 14, 13, feet(20, -17)), 7.0, fade(5.4, 7.05, 41, 13, { dx: -9, dy: -7 })],
  [P(19, -14, 13, 12, feet(19, -16)), 7.0, fade(6.3, 7.05, 40, 6, { dx: -8, dy: -6 })],
  [P(17, -16, 10, 10, feet(16, -14)), 6.9], [P(13, -20, 6, 7), 6.6], [PR, 6.28],
]);

// 활: 당겨 쏘기 → 속사 → 무릎 꿇고 모아 쏘기. swing 값이 시위를 당긴 거리다.
const BR = P(13, -26, 0, 4, { bx: 6, by: -25 });
const aim = (bx, lean = -2, crouch = 5, fx = 18, fy = -29, by = -29) => P(fx, fy, lean, crouch, { bx, by });
const pull = (n, more = {}) => ({ swing: n, wind: 0.35, ...more });
const bow = make("bow", [
  [BR, 0.1, pull(0)], [aim(5), 0, pull(3)], [aim(-1), 0, pull(7)], [aim(-6), 0, pull(10)], [aim(-7, -3), 0, pull(11)],
  [aim(-9, -4), 0, pull(0, stab(14, 3))], [aim(-10, -5), -0.08, pull(0)], [aim(-4, -2), -0.02, pull(0)], [BR, 0.1, pull(0)],
]);
const bow2 = make("bow", [
  [aim(3), 0, pull(4)], [aim(-4), 0, pull(9)], [aim(-6, -3), 0, pull(11)],
  [aim(-9, -4), 0, pull(0, stab(14, 3))], [aim(-9, -4), -0.08, pull(0)], [BR, 0.05, pull(0)],
]);
const kneel = feet(12, -14);
const bow3 = make("bow", [
  [BR, 0.1, pull(0)], ...[[2, 3], [-3, 6], [-6, 9], [-8, 11]].map(([bx, n]) => [{ ...aim(bx, -2, 11, 18, -23, -23), ...kneel }, 0, pull(n)]),
  ...[[0.5, 2], [0.8, 4], [1, 6], [1, 7]].map(([alpha, w]) => [{ ...aim(-9, -3, 12, 18, -23, -23), ...kneel }, 0, pull(12, { streak: { len: 10, w, alpha } })]),
  [{ ...aim(-13, -7, 11, 17, -24, -23), ...kneel }, 0, pull(0, stab(40, 7))],
  [{ ...aim(-13, -9, 10, 15, -26, -24), ...kneel }, -0.15, pull(0, stab(34, 3, 0.4))],
  [{ ...aim(-8, -5, 8, 15, -26, -25), ...kneel }, -0.1, pull(0)], [BR, 0.1, pull(0)],
]);
const bow_up = make("bow", [
  [BR, -0.2, pull(2)], [P(9, -36, -7, 9, { bx: 2, by: -28 }), -1.0, pull(7)], [P(10, -38, -9, 11, { bx: -1, by: -24 }), -1.05, pull(11)],
  [P(10, -38, -9, 11, { bx: -2, by: -23 }), -1.05, pull(12, { streak: { len: 10, w: 4 } })],
  [P(11, -39, -10, 6, { bx: -6, by: -19 }), -1.05, pull(0, stab(30, 5))], [P(11, -39, -9, 5, { bx: -5, by: -20 }), -1.15, pull(0)],
  [P(12, -33, -4, 4, { bx: 0, by: -23 }), -0.6, pull(0)], [BR, 0.1, pull(0)],
]);

// 띄우기: 낮게 감았다가 온몸을 펴며 올려 친다.
const riser = (weapon, r, w, hands = 1) => make(weapon, [
  [P(5, -13, 11, 12, feet(13, -13)), 2.4, { wind: 0.3, flip: -1 }], [P(3, -12, 12, 13, feet(13, -13)), 2.55, { wind: 0.3, flip: -1 }],
  [P(19, -20, 9, 8, feet(15, -12)), 0.2, { flip: -1, ...cutArc(2.6, 0.1, r, w - 4, { dx: -8, sq: 0.8 }) }],
  [P(16, -36, -1, 2, feet(11, -9, { ffy: -5 })), -1.4, { flip: -1, ...cutArc(2.2, -1.5, r + 1, w, { dx: -8, dy: 7 }) }],
  [P(8, -40, -7, 1, feet(10, -8, { ffy: -7, fby: -3 })), -2.0, { flip: -1, ...cutArc(0.2, -2.1, r, w - 6, { dy: 6 }) }],
  [P(8, -40, -7, 2), -2.1, { flip: -1, ...fade(-1.0, -2.1, r - 1, 6, { dy: 5 }) }],
  [P(9, -33, -2, 4), -1.6, { flip: -1 }], [P(9, -24, 2, 5), -0.3],
], hands);

const COMBOS = {
  great: [great1, great2, great], short: [short, short2, short3], axe: [axe, axe2, axe3],
  hammer: [hammer, hammer2, hammer3], spear: [spear, spear2, spear3], bow: [bow, bow2, bow3],
};
const UPS = { great: great2, short: riser("short", 26, 15), axe: riser("axe", 40, 22), hammer: riser("hammer", 44, 25, 2), spear: riser("spear", 38, 19), bow: bow_up };
const NEW_WEAPONS = { short, short2, short3, axe, axe2, axe3, hammer, hammer2, hammer3, spear2, spear3, bow2, bow3 };
for (const [name, steps] of Object.entries(COMBOS)) {
  steps.forEach((frames, i) => { NEW_WEAPONS[`${name}_air${i + 1}`] = airborne(frames.slice(1)); });
  NEW_WEAPONS[`${name}_up`] = UPS[name];
}
for (const name of ["sword", "short", "axe", "hammer", "spear", "great", "glaive", "chain"])
  NEW_WEAPONS[`plunge_${name}`] = plunge.map(([p, o]) => [p, { ...o, weapon: name }]);

// 무기 연습장의 자세를 Rift 주인공과 같은 리그, 같은 무기 팔레트로 그린다.
const practiceSweep = (weapon, from, to, reach, weight, pose = {}) => skill(weapon, 8, [
  [P(2, -25, -5, 6, pose), from],
  [P(17, -28, 7, 7, pose), from + (to - from) * 0.43],
  [P(21, -20, 12, 9, { ...pose, ...feet(16, -13) }), to],
  [P(8, -24, 3, 5, pose), to],
], { trail: weapon ? [2, 3, 4, 5, 6] : [], wind: weight }).map(([p, o], i) =>
  [p, { ...o, ...(i >= 3 && i <= 5 ? cutArc(from, o.angle, reach, weight * 12, { sq: 0.63 }) : {}) }]);
const great3 = practiceSweep("great", 2.8, 6.37, 42, 0.95);
const twin1 = practiceSweep("glaive", -0.82, 0.07, 35, 0.64);
const twin2 = practiceSweep("glaive", 0.18, -2.8, 36, 0.7);
const twin3 = practiceSweep("glaive", -2.2, 0.8, 37, 0.7);
const twin4 = practiceSweep("glaive", 0.0, 5.3, 38, 0.81);
const twin5 = practiceSweep("glaive", -1.4, 3.4, 45, 1);
const twin_up = riser("glaive", 36, 18, 2);
const twin_split = practiceSweep("short", -2.4, 0.75, 30, 0.72, { bx: 10, by: -33 })
  .map(([p, o]) => [p, { ...o, offWeapon: "short" }]);
const chain1 = practiceSweep("chain", -1.8, 0.62, 37, 0.64);
const chain2 = practiceSweep("chain", -0.6, 0.08, 41, 0.7);
const chain3 = practiceSweep("chain", 0.2, 5.1, 41, 0.82);
const chain4 = practiceSweep("chain", -0.65, 0.4, 47, 0.94, { crouch: 10 });
const chain_up = riser("chain", 36, 15);
const fist3 = practiceSweep(undefined, -1.2, 0.52, 24, 0.6, { bx: -10, by: -20 });
const fist4 = skill(undefined, 8, [
  [P(4, -22, 0, 4), 0], [P(7, -29, -4, 0, feet(12, -4, { ffy: -15 })), 0],
  [P(0, -26, -6, 4, feet(23, -2, { ffy: -19 })), 0], [P(5, -24, 4, 5), 0],
], { wind: 0.82 });
const fist_up = skill(undefined, 8, [
  [P(4, -13, 5, 12), 0], [P(9, -23, 4, 7), 0],
  [P(13, -44, -3, 0, feet(9, -5, { ffy: -8 })), 0], [P(7, -34, 2, 2), 0],
], { wind: 0.9 });
const bow_quick = [...bow2.slice(1, 4), ...bow2.slice(1)];
const bow_kick = make("bow", [
  [BR, 0.5, pull(0)], [P(7, -29, -5, 4, feet(4, -7, { ffy: -10 })), 0.2, pull(0)],
  [P(1, -27, -6, 2, feet(21, -7, { ffy: -24 })), -0.3, pull(0)],
  [P(2, -29, -5, 1, feet(22, -6, { ffy: -28 })), -0.32, { ...pull(0), ...cutArc(0.7, -1.4, 27, 8, { dy: 8 }) }],
  [P(5, -28, -4, 2, feet(16, -6, { ffy: -22 })), -0.2, pull(0)],
  [BR, 0.15, pull(0)], [BR, 0.15, pull(0)],
]);
const bow_slide_pose = make("bow", [
  [BR, 0, pull(2)], [aim(-4, -4, 13, 17, -20, -20), 0, pull(8)],
  [aim(-9, -8, 16, 18, -17, -17), 0, pull(0, stab(19, 3))], [BR, 0, pull(0)],
]);
const iaido_draw = skill("sword", 8, [
  [P(-5, -16, -4, 9, { bx: 0, by: -17 }), 2.8],
  [P(19, -26, 13, 9, feet(19, -14)), -0.2],
  [P(19, -24, 11, 7), 0.1],
], { trail: [2, 3, 4], wind: 1.0 });
const bloom_draw = [
  ...Array(5).fill([P(-5, -16, -4, 9, { bx: 0, by: -17 }), { weapon: "sword", angle: 2.8 }]),
  ...iaido_draw,
];
const grave_rite = skill("short", 10, [
  [P(9, -28, 0, 5), -0.7], [P(12, -41, -5, 2), -1.4],
  [P(17, -6, 13, 16), 1.55], [P(12, -10, 11, 14), 1.55],
], { wind: 0.6 });
const dark_rite = skill(undefined, 10, [
  [P(5, -19, 6, 11), 0], [P(0, -14, 3, 14), 0],
  [P(19, -30, 7, 6, { bx: -10, by: -24 }), 0], [P(8, -24, 3, 6), 0],
], { wind: 0.7 });

export const HERO = {
  great3, twin1, twin2, twin3, twin4, twin5, twin_up, twin_split,
  chain1, chain2, chain3, chain4, chain_up, fist3, fist4, fist_up, bow_quick, bow_kick, bow_slide_pose,
  iaido_draw, bloom_draw, grave_rite, dark_rite,
  great1, great2, ...NEW_WEAPONS,
  plunge, plunge_land, punch2, punch3, sword2, sword3, spear2, spear3, launch, air1, air2, air3,
  sword, spear, great, glaive, bow, rise,
  idle, run, punch,
  jump: [[{ crouch: 2, lean: 6, fx: -6, fy: -27, bx: 10, by: -30, ffx: 6, ffy: -14, fbx: -6, fby: -6 }, { wind: 0.55, phase: 1 }]],
  fall: [[{ crouch: 1, lean: 2, fx: -9, fy: -30, bx: 9, by: -32, ffx: 7, ffy: -8, fbx: -6, fby: -11 }, { wind: 0.4, phase: 3 }]],
  hurt: [[{ crouch: 3, lean: -6, fx: -8, fy: -29, bx: -3, by: -25, ffx: 7, fbx: -5 }, { wind: 0.8, phase: 2 }]],
};
