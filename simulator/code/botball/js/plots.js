import * as B from "./board.js?v=7";
import { MOVING } from "./sim.js?v=7";
import { KINDS, PAINT } from "./robots.js?v=7";

export const LEFT = "#2a78d6", RIGHT = "#c2410c";
const FILL = { red: "#d64541", green: "#3a9d5d", yellow: "#e8c832", orange: "#ef8a2c", blue: "#3b5fc0", brown: "#9a7350", pink: "#e86a9f" }, FONT = "10.5px ui-monospace, Consolas, monospace", SPAN = 12;
export function sized(c) { const r = Math.min(devicePixelRatio || 1, 2), w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * r) || c.height !== Math.round(h * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r); } const g = c.getContext("2d"); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h); return [g, w, h]; }

export class Plots {
  constructor(map, speed, eyes) {
    Object.assign(this, { map, speed, eyes, list: [], sel: 0, tests: [], mark: null, at: 0, hover: null }); this.clear();
    for (const c of [speed, eyes]) { c.addEventListener("pointermove", (e) => { this.hover = e.offsetX / c.clientWidth; this.draw(true); }); c.addEventListener("pointerleave", () => { this.hover = null; this.draw(true); }); }
    new ResizeObserver(() => this.draw(true)).observe(map);
  }
  pieces(l) { this.list = l; this.draw(true); }
  clear() { this.mark = null; this.hist = [[], []]; this.real = [[], []]; this.wheel = [[], []]; this.draw(true); }
  select(i) { this.sel = i; this.draw(true); }
  frame(m) {
    this.m = m; const far = (l, x, z) => { const q = l.at(-1); if (!q || Math.hypot(q[0] - x, q[1] - z) > 0.4) l.push([x, z]); };
    m.bots.forEach((q, i) => {
      if (!q) return; const h = this.hist[i], last = h.at(-1), o = q.calc.odo; if (m.state === "running" && (!last || m.t - last[0] > 0.03)) h.push([m.t, ...q.calc.w, ...q.seen]);
      if (h.length > 5000) h.splice(0, 1000); if (m.state !== "ready") { far(this.real[i], q.pose.x, q.pose.z); far(this.wheel[i], o.x, o.z); }
    });
    this.draw();
  }
  place(cfgs) { this.cfgs = cfgs; if (this.m?.state !== "running") this.draw(true); }
  draw(force) { const now = performance.now(); if (!force && now - this.at < 60) return; this.at = now; this.drawMap(); this.graph(this.speed, [1, 2], -13, 13, [-10, 0, 10]); this.graph(this.eyes, [3, 4], 0, 3400, [0, 1500, 3000], 1500); }

  drawMap() {
    const [g, w, h] = sized(this.map); if (!w || !h) return; const live = this.m && this.m.state !== "ready" ? this.m.bots : [], whole = live.some((q) => q && q.pose.z < -3), z0 = whole ? -49 : -5, z1 = 49, pad = 15, k = Math.min((w - pad - 4) / 98, (h - pad - 2) / (z1 - z0)), ox = pad + (w - pad - 98 * k) / 2 + 49 * k, X = (x) => ox + x * k, Z = (z) => (z - z0) * k + 1;
    g.fillStyle = "#fff"; g.fillRect(X(-48), Z(Math.max(-48, z0)), 96 * k, (48 - Math.max(-48, z0)) * k); g.lineWidth = 1; g.strokeStyle = "#e6eaed"; g.fillStyle = "#7a7e82"; g.font = FONT; g.textAlign = "center"; g.textBaseline = "top";
    for (let i = -48; i <= 48; i += 12) { g.beginPath(); g.moveTo(X(i), Z(Math.max(-48, z0))); g.lineTo(X(i), Z(48)); if (i >= z0) { g.moveTo(X(-48), Z(i)); g.lineTo(X(48), Z(i)); } g.stroke(); if (i % 24 === 0) g.fillText(i + 48, X(i), Z(48) + 3); }
    g.textAlign = "right"; g.textBaseline = "middle"; for (let i = 48; i >= z0; i -= 24) g.fillText(48 - i, X(-48) - 3, Z(i) - (i === 48 ? 3 : 0));
    g.save(); g.beginPath(); g.rect(X(-49), 0, 98 * k, Z(49)); g.clip();
    const seg = (a, b) => { g.beginPath(); g.moveTo(X(a[0]), Z(a[1])); g.lineTo(X(b[0]), Z(b[1])); g.stroke(); };
    for (const s of [1, -1]) {
      const rect = (q) => [X(Math.min(q.x0 * s, q.x1 * s)), Z(Math.min(q.z0 * s, q.z1 * s)), Math.abs(q.x1 - q.x0) * k, Math.abs(q.z1 - q.z0) * k];
      g.fillStyle = "#a9c3d838"; for (const q of [B.PLAT, B.RAMP, ...B.DOCKS]) g.fillRect(...rect(q)); g.fillStyle = "#1b1d1f"; for (const t of B.TAPES) { g.globalAlpha = t.on === "floor" ? 1 : 0.35; g.fillRect(...rect(t)); } g.globalAlpha = 1;
      g.strokeStyle = "#b4bcc4"; g.lineWidth = Math.max(1, 1.3 * k); for (const q of B.PIPES) if (q.a[1] < 2 && q.b[1] < 2) seg([q.a[0] * s, q.a[2] * s], [q.b[0] * s, q.b[2] * s]);
    }
    const F = this.m?.f; this.list.forEach((q, i) => {
      const o = (i + MOVING) * 7, x = F ? F[o] : q.x, y = F ? F[o + 1] : q.y, z = F ? F[o + 2] : q.z; if (y < -12) return; const r = { cube: 1, crate: 2, pallet: 2, pom: 1, drum: 0.7, cone: 0.9, botguy: 1.4 }[q.type]; g.fillStyle = q.type === "pallet" ? "#d2b48c" : q.type === "cone" ? "#e0703a" : FILL[q.color] || "#6d7780";
      if (q.type === "bin") { g.strokeStyle = "#1b1d1f"; g.lineWidth = 1.5; g.strokeRect(X(x - B.BIN.w / 2), Z(z - B.BIN.l / 2), B.BIN.w * k, B.BIN.l * k); } else if (["pom", "drum", "cone"].includes(q.type)) { g.beginPath(); g.arc(X(x), Z(z), r * k, 0, 7); g.fill(); } else g.fillRect(X(x - r), Z(z - r), 2 * r * k, 2 * r * k);
    });
    const trail = (l, c, dash) => { g.strokeStyle = c; g.lineWidth = 1.6; g.setLineDash(dash); g.beginPath(); l.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))); g.stroke(); g.setLineDash([]); };
    g.globalAlpha = 0.28; for (const t of this.tests) trail(t, PAINT[this.sel], []); g.globalAlpha = 1;
    for (const i of [0, 1]) { trail(this.wheel[i], PAINT[i], [4, 3]); trail(this.real[i], PAINT[i], []); }
    (this.cfgs || []).forEach((c, i) => {
      if (!c.on) return; const K = KINDS[c.kind], st = c.start, q = live[i]?.pose || { x: st.x, z: st.z, a: (st.deg * Math.PI) / 180 }, cos = Math.cos(q.a), sin = Math.sin(q.a), at = (f, r) => [X(q.x + f * cos + r * sin), Z(q.z - f * sin + r * cos)], poly = (l) => { g.beginPath(); l.forEach((v, n) => (n ? g.lineTo(...at(...v)) : g.moveTo(...at(...v)))); }, h = K.half;
      g.strokeStyle = PAINT[i]; g.fillStyle = "#ffffffb0"; g.lineWidth = i === this.sel ? 2 : 1.3; poly([[K.back, -h], [K.front, -h], [K.front, h], [K.back, h]]); g.closePath(); g.fill(); g.stroke();
      if (K.trough) { const [a, b] = K.trough.x, [l, r] = K.trough.z, s = K.link.at[0] + K.link.length * Math.sin(live[i]?.calc.swing || 0); poly([[s + a, l], [s + b, l], [s + b, r], [s + a, r]]); g.closePath(); g.stroke(); }
      else { poly([[K.front, 0], [K.bar.to, 0]]); g.stroke(); const F = this.m?.f; if (F && live[i]) for (const n of [1, 2]) { const o = (3 * i + n) * 7, a = 2 * Math.atan2(F[o + 4], F[o + 6]); g.beginPath(); g.moveTo(X(F[o]), Z(F[o + 2])); g.lineTo(X(F[o] + Math.cos(a) * K.arm.length), Z(F[o + 2] - Math.sin(a) * K.arm.length)); g.stroke(); } }
      g.lineWidth = 3; for (const r of [-1, 1]) { poly([[-1.5, (r * c.track) / 2], [1.5, (r * c.track) / 2]]); g.stroke(); } g.fillStyle = PAINT[i]; g.textAlign = "center"; g.textBaseline = "middle"; g.font = "600 " + FONT; g.fillText(i + 1, ...at((K.back + K.front) / 2 - 1, 0)); g.font = FONT;
      if (i === this.sel) { const e = c.sensors; [[-1, LEFT, 0], [1, RIGHT, 1]].forEach(([r, col, n]) => { g.beginPath(); g.arc(...at(e.ahead, (r * e.apart) / 2), Math.max(2, 0.6 * k), 0, 7); g.fillStyle = live[i] && live[i].seen[n] > 1500 ? "#1b1d1f" : "#fff"; g.strokeStyle = col; g.lineWidth = 1.5; g.fill(); g.stroke(); }); }
    });
    // the end of the line picked in the Debug panel: where the wheels put the robot, and where it was
    const K = this.cfgs && KINDS[this.cfgs[this.sel].kind]; if (this.mark && K) for (const [v, dash] of [[this.mark.o, [4, 3]], [this.mark.p, []]]) {
      const c = Math.cos(v[2]), s = Math.sin(v[2]); g.strokeStyle = PAINT[this.sel]; g.lineWidth = 2; g.setLineDash(dash); g.beginPath(); [[K.back, -K.half], [K.front, -K.half], [K.tip, 0], [K.front, K.half], [K.back, K.half], [K.back, -K.half]].forEach(([a, r], i) => { const x = X(v[0] + a * c + r * s), y = Z(v[1] - a * s + r * c); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); g.setLineDash([]);
    }
    g.restore();
  }

  graph(c, cols, lo, hi, marks, level) {
    const [g, w, h] = sized(c); if (!w || !h) return; const hist = this.hist[this.sel], T = Math.max(SPAN, hist.at(-1)?.[0] || 0), l = 34, b = 14, X = (t) => l + ((t - T + SPAN) / SPAN) * (w - l - 6), Y = (v) => 4 + (1 - (v - lo) / (hi - lo)) * (h - b - 6);
    g.font = FONT; g.lineWidth = 1; g.fillStyle = "#7a7e82"; g.textAlign = "right"; g.textBaseline = "middle"; for (const v of marks) { g.strokeStyle = "#e6eaed"; if (v === level) { g.strokeStyle = "#1b1d1f"; g.setLineDash([3, 3]); } g.beginPath(); g.moveTo(l, Y(v)); g.lineTo(w - 6, Y(v)); g.stroke(); g.setLineDash([]); g.fillText(String(v).replace("-", "−"), l - 4, Y(v)); }
    g.textAlign = "center"; g.textBaseline = "alphabetic"; for (let t = Math.ceil((T - SPAN) / 3) * 3; t <= T; t += 3) g.fillText(`${t} s`, Math.min(w - 16, Math.max(l + 8, X(t))), h - 2);
    const rows = hist.filter((r) => r[0] >= T - SPAN); [LEFT, RIGHT].forEach((col, i) => { g.strokeStyle = col; g.lineWidth = 1.7; g.beginPath(); rows.forEach((r, n) => { const y = Y(Math.max(lo, Math.min(hi, r[cols[i]]))); n ? g.lineTo(X(r[0]), y) : g.moveTo(X(r[0]), y); }); g.stroke(); });
    if (this.hover === null || !rows.length) return; const t = T - SPAN + ((this.hover * w - l) / (w - l - 6)) * SPAN, r = rows.reduce((a, q) => (Math.abs(q[0] - t) < Math.abs(a[0] - t) ? q : a)), x = X(r[0]), n = hi > 100 ? 0 : 1, s = `${r[0].toFixed(1)} s   L ${r[cols[0]].toFixed(n)}   R ${r[cols[1]].toFixed(n)}`; g.strokeStyle = "#8a9096"; g.lineWidth = 1; g.beginPath(); g.moveTo(x, 2); g.lineTo(x, h - b); g.stroke();
    const tw = g.measureText(s).width + 10, tx = Math.min(w - tw - 4, Math.max(l, x - tw / 2)); g.fillStyle = "#1b1d1f"; g.fillRect(tx, 2, tw, 16); g.fillStyle = "#fff"; g.textAlign = "left"; g.textBaseline = "middle"; g.fillText(s.replaceAll("-", "−"), tx + 5, 10.5);
  }
}
