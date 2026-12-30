// What each line of the program should have done (from the wheels alone) beside what the robot did.
const RAD = Math.PI / 180, wrap = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI)), r3 = (v) => Math.round(v * 1000) / 1000;
export const SLIP = { on: false, dist: [-2, 0], turn: [-3, 0], curve: [-0.5, 0.5], run: 1 };

// every line of every run gets its own numbers, so a run can be repeated exactly
function dice(run, i) {
  let a = (Math.imul(run, 7919) + Math.imul(i, 104729)) >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// distance and turn as shares lost or gained, curve in radians per inch driven
export function draw(slip, i) { if (!slip?.on) return [0, 0, 0]; const r = dice(slip.run, i), u = ([a, b]) => a + (b - a) * r(); return [u(slip.dist) / 100, u(slip.turn) / 100, (u(slip.curve) * RAD) / 12]; }

export class Trace {
  constructor(sim) { this.sim = sim; this.list = []; this.path = []; this.key = null; this.k = [0, 0, 0]; this.n = 0; this.p = sim.pose(); this.turned = this.p.a; }

  // called before each physics step with the line that is running
  at(key, ln, loop = 0) {
    if (key === this.key) return; this.key = key;
    // quick steps of one loop count as the loop
    const g = this.list.at(-1), h = this.list.at(-2), quick = (s) => s.loop && s.loop === loop && (s.t1 - s.t0 < 0.15 || s.many);
    if (g && h && quick(g) && quick(h)) { this.list.pop(); h.ln = loop; h.many = true; h.t1 = g.t1; for (const k of ["pd", "sd", "pa", "sa", "side"]) h[k] += g[k]; h.slip = h.slip.map((v, i) => v + g.slip[i]); if (Math.abs(g.pitch) > Math.abs(h.pitch)) h.pitch = g.pitch; for (const k in g.hit) h.hit[k] = (h.hit[k] || 0) + g.hit[k]; }
    this.k = draw(this.sim.slip, this.list.length);
    if (this.list.length >= 600) return;
    const p = this.p, o = this.sim.odo, t = this.sim.t;
    this.list.push({ ln, loop, t0: t, t1: t, pd: 0, sd: 0, pa: 0, sa: 0, side: 0, slip: [0, 0], pitch: 0, hit: {}, k: this.k, p0: [p.x, p.z, this.turned], o0: [o.x, o.z, o.a] });
  }

  step(dt) {
    const s = this.sim, q = s.pose(), p = this.p, da = wrap(q.a - p.a), dx = q.x - p.x, dz = q.z - p.z, a = p.a + da / 2, f = dx * Math.cos(a) - dz * Math.sin(a), g = this.list.at(-1);
    this.p = q; this.turned += da; const last = this.path.at(-1); if (!last || Math.hypot(last[0] - q.x, last[1] - q.z) > 0.5) this.path.push([r3(q.x), r3(q.z)]);
    if (!g) return; const [L, R] = s.wheels, W = s.cfg.track, turn = (da * W) / 2;
    g.t1 = s.t; g.pd += ((L.w + R.w) / 2) * dt; g.pa += ((R.w - L.w) / W) * dt; g.sd += f; g.sa += da; g.side += dx * Math.sin(a) + dz * Math.cos(a);
    g.slip[0] += L.w * dt - (f - turn); g.slip[1] += R.w * dt - (f + turn);
    if (++this.n % 5) return; const m = s.pitch(); if (Math.abs(m) > Math.abs(g.pitch)) g.pitch = m; s.touching((name) => { g.hit[name] = (g.hit[name] || 0) + 1; });
  }

  // one line's numbers, in inches and degrees
  row(g, i) {
    const next = this.list[i + 1], p = next?.p0 || [this.p.x, this.p.z, this.turned], o = next?.o0 || [this.sim.odo.x, this.sim.odo.z, this.sim.odo.a];
    const own = (a, b) => { const x = b[0] - a[0], z = b[1] - a[1], c = Math.cos(a[2]), s = Math.sin(a[2]); return [x * c - z * s, -x * s - z * c]; }, P = own(g.o0, o), S = own(g.p0, p);
    return { i, ln: g.ln, t0: r3(g.t0), t1: r3(g.t1), pd: r3(g.pd), sd: r3(g.sd), pa: r3(g.pa / RAD), sa: r3(g.sa / RAD), side: r3(g.side), off: r3(Math.hypot(P[0] - S[0], P[1] - S[1])), offA: r3((g.sa - g.pa) / RAD), tot: r3(Math.hypot(p[0] - o[0], p[1] - o[1])), totA: r3((p[2] - o[2]) / RAD), slip: g.slip.map(r3), pitch: r3(g.pitch / RAD), hit: Object.entries(g.hit).filter((h) => h[1] > 1).sort((a, b) => b[1] - a[1]).map((h) => h[0]), k: g.k, p: p.map(r3), o: o.map(r3) };
  }
  rows(from = 0) { return this.list.slice(from).map((g, j) => this.row(g, from + j)); }
}
