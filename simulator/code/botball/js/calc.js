import { KINDS, TICKS, SERVO_DEG } from "./robots.js?v=7";
import { DT, G, MATCH, MU } from "./world.js?v=7";
import { FREE, STALL, TAU } from "./motor.js?v=7";

const N = 0.0115212, MJ = 0.29264, KG = 0.45359;
const f = (v, d = 1) => { const s = Math.abs(v) < 0.5 * 10 ** -d ? (0).toFixed(d) : v.toFixed(d); return s.replace("-", "−"); };
const two = (a, d = 1) => `${f(a[0], d)} / ${f(a[1], d)}`, deg = (r) => (r * 180) / Math.PI, plus = (v, d = 1) => `${v < 0 ? "−" : "+"} ${f(Math.abs(v), d)}`;

const ROWS = [
  ["Motors, left / right"],
  ["Speed asked for", (d) => two(d.asked, 0), () => "motor(port, −100 to 100)"],
  ["Same in inches", (d) => `${two(d.goal)} in/s`, (d) => `v* = asked/100 · ${f(d.cfg.R.speed)} · ${f(d.cfg.R.dir, 0)}${(d.cfg.L.spin ?? 100) === 100 && (d.cfg.R.spin ?? 100) === 100 ? "" : ` · ${d.cfg.L.spin ?? 100}% / ${d.cfg.R.spin ?? 100}%`}`],
  ["Power it gets", (d) => `${two(d.duty, 0)} %`, () => "u = 2 e + 0.2 Σe + 0.001 Δe, out of 400"],
  ["Speed now", (d) => `${two(d.w)} in/s`, () => `n += (u · ${FREE} − n) Δt/${TAU}`],
  ["Turning rate", (d) => `${two(d.w.map((v) => (60 * v) / (2 * Math.PI * d.K.wheelR)), 0)} rpm`, (d) => `60 v / (2π · ${d.K.wheelR})`],
  ["Motor counter", (d) => d.ticks.map((t) => f(t, 0)).join(" / "), (d) => `${TICKS} a second at 100 = ${f(TICKS / d.cfg.R.speed)} per inch`],
  ["Robot"],
  ["Forward speed", (d) => `${f(d.v)} in/s`, (d) => `v = (vR + vL)/2 = (${f(d.w[1])} ${plus(d.w[0])})/2`],
  ["Turning speed", (d) => `${f(deg(d.om))} °/s`, (d) => `ω = (vR − vL)/W = (${f(d.w[1])} ${plus(-d.w[0])})/${f(d.cfg.track)}`],
  ["Turning circle", (d) => (Math.abs(d.om) < 0.02 ? "straight" : `${f(Math.abs(d.v / d.om))} in`), (d) => (Math.abs(d.om) < 0.02 ? "R = v/ω, no turn" : `R = v/ω = ${f(d.v)} / ${f(d.om, 2)}`)],
  ["Place x, y", (d) => `${f(d.x)}, ${f(d.y)} in`, () => "from the left edge and our edge"],
  ["Heading θ", (d) => `${f(d.th)}°`, () => "0° to the right, 90° to the middle"],
  ["Place from the wheels", (d) => `${f(d.ox)}, ${f(d.oy)} in`, () => "x += v cos θ Δt,  y += v sin θ Δt"],
  ["Heading from the wheels", (d) => `${f(d.oth)}°`, () => "θ += ω Δt"],
  ["Error of that", (d) => `${f(Math.hypot(d.x - d.ox, d.y - d.oy))} in`, () => "√(Δx² + Δy²), from wheel slip"],
  ["Forces"],
  ["Weight", (d) => `${f(d.m * 9.81)} N`, (d) => `m g = ${f(d.m, 2)} · 9.81`],
  ["Load, left / right", (d) => `${two(d.load)} N`, () => "N, from the contact with the floor"],
  ["Most each can push", (d) => `${two(d.load.map((n) => MU * n))} N`, () => `μN, μ = ${MU}`],
  ["Slip, left / right", (d) => `${two(d.slip, 2)} in/s`, () => "s = wheel speed − ground speed"],
  ["Push, left / right", (d) => `${two(d.push, 2)} N`, () => "Fx, stops the slip"],
  ["Sideways grip", (d) => `${two(d.side, 2)} N`, () => "Fy, stops the wheel sliding sideways"],
  ["Share of the grip", (d) => `${two([0, 1].map((i) => (100 * Math.hypot(d.push[i], d.side[i])) / (MU * d.load[i] || 1)), 0)} %`, () => "friction circle: √(Fx² + Fy²) ≤ μN"],
  ["Turning torque", (d) => `${f(((d.push[1] - d.push[0]) * d.cfg.track * 2.54) / 2)} N·cm`, () => "τ = (FR − FL) W/2"],
  ["Pull of the slope", (d) => `${f(d.m * 9.81 * Math.sin(d.pitch), 2)} N`, (d) => `m g sin φ, φ = ${f(deg(d.pitch))}°`],
  ["Energy of motion", (d) => `${f(MJ * (0.5 * d.K.mass * d.v ** 2 + 0.5 * d.I * d.om ** 2))} mJ`, () => "½ m v² + ½ I ω²"],
  ["Line sensors"],
  ["Left", (d) => `${d.seen[0]} ${d.seen[0] > 1500 ? "black" : "white"}`, () => "black when over 1500"],
  ["Right", (d) => `${d.seen[1]} ${d.seen[1] > 1500 ? "black" : "white"}`, () => "black when over 1500"],
  ["Where they look, left", (d) => d.eye(-1), (d) => `x + ${d.cfg.sensors.ahead} cos θ − ${f(d.cfg.sensors.apart / 2, 2)} sin θ`],
  ["Where they look, right", (d) => d.eye(1), (d) => `x + ${d.cfg.sensors.ahead} cos θ + ${f(d.cfg.sensors.apart / 2, 2)} sin θ`],
];
const CLAWS = [
  ["Claws, left / right"],
  ["Servo position", (d) => two([d.servo[d.cfg.servos.L], d.servo[d.cfg.servos.R]], 0), () => "0 to 2047 is 180°"],
  ["Opened by", (d) => `${f((d.cfg.servos.closedL - d.servo[d.cfg.servos.L]) * SERVO_DEG, 0)}° / ${f((d.servo[d.cfg.servos.R] - d.cfg.servos.closedR) * SERVO_DEG, 0)}°`, () => "(position − closed) · 180/2047"],
];
const LIFT = [
  ["Holding", (d) => (d.held.some(Boolean) ? d.held.map((h) => h || "–").join(" / ") : "nothing"), () => "between the claw and the middle bar"],
  ["Lift height", (d) => (d.cfg.lift.on ? `${f(d.lift, 2)} in` : "no lift"), (d) => `h = ${d.K.rise} (p − ${d.cfg.lift.down})/(${d.cfg.lift.up} − ${d.cfg.lift.down})`],
];
const DRUMS = [
  ["Drum arm"],
  ["Arm swung by", (d) => `${f(deg(d.swing))}°`, (d) => `(${f(d.servo[d.cfg.arm.port], 0)} − ${d.cfg.arm.up}) · 180/2047`],
  ["Trough above the floor", (d) => `${f(d.K.link.at[1] + d.K.link.length * Math.cos(d.swing) + d.K.trough.y[0], 2)} in`, (d) => `${d.K.link.at[1]} + ${d.K.link.length} cos α − ${f(-d.K.trough.y[0], 2)}`],
  ["Flaps", (d) => (d.shut ? "hooked in" : "open"), (d) => `servo ${d.cfg.flaps.port} at ${f(d.servo[d.cfg.flaps.port], 0)}`],
  ["Drums in it", (d) => (d.held.length ? `${d.held.length}: ${d.held.filter((c) => c === "pink").length} pink` : "none"), () => "counted while the flaps are in"],
  ["Feed counter", (d) => f(d.feed, 0), (d) => `${d.cfg.feed.ticks} a drum`],
];
const MATCHES = [["Match"], ["Time left", (d) => `${f(Math.max(0, MATCH - d.t))} s`, (d) => `${MATCH} − ${f(d.t)}`], ["Steps worked out", (d) => f(d.t / DT, 0), () => `one every ${DT} s`]];

export class Calc {
  constructor(el) { this.el = el; this.at = 0; this.table = document.createElement("table"); el.prepend(this.table); }
  build(kind) {
    this.kind = kind; this.table.textContent = ""; this.cells = [];
    for (const [name, value, formula] of [...ROWS, ...(KINDS[kind].trough ? DRUMS : kind === "lift" ? [...CLAWS, ...LIFT] : CLAWS), ...MATCHES]) {
      const a = this.table.insertRow(); if (!value) { const h = document.createElement("th"); h.colSpan = 2; h.textContent = name; a.append(h); continue; }
      a.className = "v"; a.insertCell().textContent = name; const b = this.table.insertRow(); b.className = "f"; const w = b.insertCell(); w.colSpan = 2; this.cells.push([a.insertCell(), value, w, formula]);
    }
  }
  show(m, i, cfg, force) {
    if (cfg.kind !== this.kind) { this.build(cfg.kind); force = true; } const q = m?.bots[i]; if (!q) return; const now = performance.now(); if (!force && now - this.at < 110) return; this.at = now;
    const c = q.calc, p = q.pose, K = KINDS[cfg.kind], a = p.a, s = cfg.sensors, n = (l) => l.map((v) => v * N), d = { ...c, cfg, K, t: m.t, seen: q.seen, m: K.mass * KG, I: (K.mass / 12) * (K.size[0] ** 2 + K.size[2] ** 2), load: n(c.load), push: n(c.push), side: n(c.side), v: (c.w[0] + c.w[1]) / 2, om: (c.w[1] - c.w[0]) / cfg.track, x: p.x + 48, y: 48 - p.z, th: (deg(a) + 720) % 360, ox: c.odo.x + 48, oy: 48 - c.odo.z, oth: (deg(c.odo.a) + 7200) % 360 };
    d.eye = (k) => { const w = (k * s.apart) / 2; return `${f(d.x + s.ahead * Math.cos(a) + w * Math.sin(a))}, ${f(d.y + s.ahead * Math.sin(a) - w * Math.cos(a))}`; };
    for (const [cell, value, foot, formula] of this.cells) { const v = value(d), w = formula(d); if (cell.textContent !== v) cell.textContent = v; if (foot.textContent !== w) foot.textContent = w; }
  }
}
