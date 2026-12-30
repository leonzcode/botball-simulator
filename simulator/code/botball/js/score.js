// Team A's score, area by area, from where every piece lies (Game Review v1.1 score sheet).
import * as B from "./board.js?v=7";
const HALF = { cube: 1, crate: 2, pallet: 0.3, pom: 1, drum: 0.66, cone: 0, bin: 0, botguy: 0 }, WIDE = { cube: 1, crate: 2, pallet: 2, pom: 0.25, drum: 0.6, cone: 1, botguy: 1.2 };
const S = B.START_BOX, P = B.PLAT;
const inBox = (q, x0, x1, z0, z1) => q.x > x0 && q.x < x1 && q.z > z0 && q.z < z1;
const SECTIONS = []; for (const [z0, z1] of [[4.9, 15.15], [17.03, 28.06]]) for (const [x0, x1] of [[-46.5, -1.02], [0.86, 22.99], [24.87, 46.4]]) SECTIONS.push([x0, x1, z0, z1]);
const onTape = (q, on) => { const w = WIDE[q.type]; return B.TAPES.some((t) => t.on === on && q.x > t.x0 - w && q.x < t.x1 + w && q.z > t.z0 - w && q.z < t.z1 + w); };
const isCube = (q) => q.type === "cube" || q.type === "crate";
const sorted = (l) => l.length > 1 && l.every((q) => q.color === l[0].color);

export function score(sim) {
  const left = sim.bots.some((b) => b?.left);
  const all = sim.pieces.filter((p) => p.body.isEnabled()).map((p) => { const t = p.body.translation(); return { type: p.type, color: p.color, x: t.x, y: t.y, z: t.z, base: t.y - HALF[p.type] - (p.type === "botguy" || p.type === "cone" || p.type === "bin" ? 0 : 0) }; });
  const own = all.filter((q) => q.z > 0), solid = own.filter((q) => isCube(q) || q.type === "pallet");
  const under = (q) => solid.find((o) => o !== q && Math.abs(q.base - (o.y + HALF[o.type])) < 0.4 && Math.abs(q.x - o.x) < WIDE[q.type] + WIDE[o.type] - 0.2 && Math.abs(q.z - o.z) < WIDE[q.type] + WIDE[o.type] - 0.2);
  for (const q of solid) { let o = q, n = 0; q.pallet = null; while ((o = under(o)) && n++ < 9) { if (o.type === "pallet" && !q.pallet) q.pallet = o; q.foot = o; } q.foot ||= q; }
  for (const q of own) q.foot ||= q;
  const place = (q) => {
    const f = q.foot, b = f.base;
    if (f.x > P.x0 && f.z > P.z0 && Math.abs(b - B.DECK) < 0.6) return onTape(f, "deck") ? null : f.x > 35.9 ? "USB" : "UW";
    if (Math.abs(b - B.DOCK) < 0.45) { const d = B.DOCKS.findIndex((k) => inBox(f, k.x0, k.x1, k.z0, k.z1)); if (d >= 0) return d ? "IN" : "EX"; }
    if (b > 0.5 || onTape(f, "floor")) return null;
    if (inBox(f, S.x0, S.x1, S.z0, S.z1)) return "LSB";
    const n = SECTIONS.findIndex((s) => inBox(f, ...s)); return n >= 0 ? "WF" + n : null;
  };
  const bins = own.filter((q) => q.type === "bin" && q.y < 0.5), inBin = new Map(bins.map((b) => [b, []]));
  for (const q of own) if (q.type === "pom" || q.type === "botguy") { const b = bins.find((k) => Math.abs(q.x - k.x) < 4.2 && Math.abs(q.z - k.z) < 5.7 && q.y < 5.5); if (b) { inBin.get(b).push(q); q.binned = true; } }
  const posts = B.POSTS.map((p) => own.filter((q) => q.type === "drum" && Math.hypot(q.x - p.x, q.z - p.z) < 0.6 && q.y > 1.4 && q.y < 11)); posts.flat().forEach((q) => (q.binned = true));
  for (const q of own) q.at = q.binned || q.type === "bin" ? null : place(q);
  const here = (a, t) => own.filter((q) => q.at === a && (t === "cube" ? isCube(q) : q.type === t));
  const bots = sim.bots.filter(Boolean).map((b) => b.feet()), on = (f, x0, x1) => f.every((p) => p[1] > B.DECK - 0.6 && p[0] > x0 && p[0] < x1 && p[2] > P.z0), inUp = bots.filter((f) => on(f, 35.84, 48)).length, inUW = bots.filter((f) => on(f, P.x0, 33.96)).length;
  const rows = [], add = (name, items, mult, note) => { const sub = items.reduce((s, [, n, p]) => s + n * p, 0); rows.push({ name, items: items.filter((i) => i[1]), sub, mult, note, total: sub * mult }); };
  const loose = (a) => here(a, "cube").filter((q) => !q.pallet).length, onPal = (a) => here(a, "cube").filter((q) => q.pallet).length;

  const d = here("LSB", "drum").length, bg = here("LSB", "botguy").length;
  add("Lower start box", [["poms", here("LSB", "pom").length, 2], ["cubes", loose("LSB"), 5], ["cubes on pallets", onPal("LSB"), 10], ["drums", d, 25], ["traffic cones", here("LSB", "cone").length, 50], ["Botguy", bg, 100]], (d ? 2 : 1) * (bg ? 2 : 1), "drum ×2, Botguy ×2");
  add("Upper start box", [["poms", here("USB", "pom").length, 2], ["cubes", loose("USB"), 5], ["cubes on pallets", onPal("USB"), 10], ["drums", here("USB", "drum").length, 25], ["traffic cones", here("USB", "cone").length, 100], ["Botguy", here("USB", "botguy").length, 200]], inUp + 2, "robots there + 2");
  let un = 0, so = 0, tidy = 0; const c = [0, 0, 0, 0];
  SECTIONS.forEach((_, i) => { const a = "WF" + i, p = here(a, "pom"); if (sorted(p)) { so += p.length; tidy++; } else un += p.length; c[0] += loose(a); c[1] += onPal(a); c[2] += here(a, "drum").length; c[3] += here(a, "botguy").length; });
  add("Warehouse floor", [["unsorted poms", un, 1], ["sorted poms", so, 5], ["cubes", c[0], 1], ["cubes on pallets", c[1], 10], ["drums", c[2], 25], ["Botguy", c[3], 50]], Math.max(1, tidy), "sorted pom sections");
  const dock = (a, name, lo, hi, plus) => { const q = here(a, "cube"), by = new Map(); q.filter((o) => o.pallet).forEach((o) => by.set(o.pallet, [...(by.get(o.pallet) || []), o])); let s = 0; by.forEach((l) => { if (sorted(l)) s += l.length; }); add(name, [["unsorted cubes", q.length - s, lo], ["sorted cubes", s, hi]], Math.max(1, by.size + plus), plus ? "pallets with cubes + 1" : "pallets with cubes"); };
  dock("IN", "Internal loading dock", 10, 30, 0);
  let ds = 0, du = 0; posts.forEach((l) => (sorted(l) ? (ds += l.length) : (du += l.length)));
  add("Drum storage", [["unsorted drums", du, 100], ["sorted drums", ds, 200]], Math.max(1, posts.filter((l) => l.length).length), "posts with drums");
  let nm = 0, ma = 0, bb = 0, sb = 0, back = 0;
  inBin.forEach((l, b) => { const p = l.filter((q) => q.type === "pom"), o = p.filter((q) => q.color === "orange").length; bb += l.length - p.length; if (p.length && o * 2 === p.length) ma += p.length; else nm += p.length; if (sorted(p)) sb++; if (inBox(b, -12, 19, 35.5, 42)) back++; });
  add("Packaging bins", [["poms", nm, 10], ["matched poms", ma, 20], ["Botguy", bb, 150]], (sb + 1) * Math.max(1, back), "sorted + 1, returned");
  const dirty = own.some((q) => q.type === "pom" && q.y > B.DECK && q.x > P.x0 && q.x < 33.9 && q.z > P.z0);
  add("Upper warehouse", [["poms", here("UW", "pom").length, 2], ["Botguy", here("UW", "botguy").length, 200], ["clean deck", dirty ? 0 : 1, 100]], Math.max(1, inUW), "robots there");
  dock("EX", "External loading dock", 15, 45, 1);
  return { rows, total: left ? rows.reduce((s, r) => s + r.total, 0) : 0, left };
}
