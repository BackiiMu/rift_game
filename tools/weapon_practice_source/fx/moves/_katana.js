// The katana the draw-cut moves share. Local space: the hilt points along +x, the scabbard trails along -x.
import { hex, mix, clamp, WHITE } from "../../core/index.js";

const INK = hex("#0c0810"), GOLD = hex("#ffd84a"), GOLDD = hex("#b8862a"), WRAP = hex("#f2ece0"), STEEL = hex("#dfe8f6"), STEELD = hex("#7f8cab");
export const SAYA = 36, TSUKA = 12;
const curve = (s) => -0.0042 * s * s; // the bend, away from the edge
export function along(x, y, a) {
  const c = Math.cos(a), s = Math.sin(a);
  return (i, k) => [x + c * i - s * k, y + s * i + c * k];
}
function plot(p, P, i, k, c, heat, a) {
  const [x, y] = P(i, k);
  p.dot(x, y, heat > 0.66 ? WHITE : heat > 0.33 ? mix(c, WHITE, 0.6) : c, a);
}
/** The scabbard. (x, y): its mouth; a: which way the hilt points; k: 0..1 how much has formed, tip first; col: { lac, lacL, wrap }. */
export function saya(p, x, y, a, k, col, fade = 1) {
  const P = along(x, y, a), end = -SAYA + k * (SAYA + TSUKA + 3), hot = (i) => (k >= 1 ? 0 : clamp(1 - (end - i) / 11));
  for (const rim of [1, 0])
    for (let i = -SAYA; i <= Math.min(0, end); i += 0.4) {
      const b = -curve(i), h = hot(i);
      if (rim) { for (const kk of [-1.9, 1.9]) plot(p, P, i, b + kk, INK, h, fade); continue; }
      plot(p, P, i, b + 0.8, col.lac, h, fade); plot(p, P, i, b, col.lac, h, fade);
      plot(p, P, i, b - 0.8, i > -7 && i < -5 ? GOLD : i < -SAYA + 3 ? GOLDD : col.lacL, h, fade);
    }
  return { P, end, hot };
}
/** The hilt and guard, from its base at P(0, 0). */
export function tsuka(p, P, end, hot, col, fade = 1) {
  for (let i = 1.5; i <= Math.min(TSUKA + 1.5, end); i += 0.4) {
    const h = hot(i), wrap = Math.floor(i / 1.7) % 2;
    for (const kk of [-1, 0, 0.9]) plot(p, P, i, kk + curve(i), wrap ? WRAP : col.wrap, h, fade);
    if (i > TSUKA + 0.8) for (const kk of [-1, 0, 1]) plot(p, P, i, kk + curve(i), GOLD, h, fade);
  }
  if (end > 0.5) for (let kk = -2.6; kk <= 2.6; kk += 0.4) plot(p, P, 0.9, kk, Math.abs(kk) > 1.8 ? GOLDD : GOLD, hot(0.9), fade);
}
/** The bare sword held at (x, y), blade along a. */
export function blade(p, x, y, a, len, col, fade = 1) {
  const P = along(x, y, a);
  tsuka(p, along(...P(4, 0), a + Math.PI), 99, () => 0, col, fade); // the hilt runs back through the fist from the guard
  for (let i = 4; i <= len + 4; i += 0.4) {
    const b = curve(i), u = (i - 4) / len;
    p.dot(...P(i, b - 0.5), STEELD, fade);
    if (u < 0.95) p.dot(...P(i, b + 0.5), WHITE, fade);
    if (u < 0.85 && u > 0.02) p.dot(...P(i, b - 1.2), STEEL, fade);
  }
  return P;
}
