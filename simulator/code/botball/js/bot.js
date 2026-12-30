import { compile } from "./cc.js?v=7";
import { API, TYPES, runtime } from "./kipr.js?v=7";
import { KINDS, SERVO_RAD, TICKS, carriageAt } from "./robots.js?v=7";
import { Motor, STALL, TAU, FREE } from "./motor.js?v=7";
import { Trace } from "./trace.js?v=7";
import * as B from "./board.js?v=7";
import { DT, G, MU, GROUP, groups, mul, yaw, headingOf, along } from "./world.js?v=7";

const SHOW = 0.06, SERVO_SPEED = (60 * Math.PI) / 180 / 0.19;
const GEAR = (STALL * G * TAU) / FREE; // the motor's own inertia, as a mass at the wheel's edge for each count a second
const inv = (q) => ({ x: -q.x, y: -q.y, z: -q.z, w: q.w });
const times = (a, b) => ({ x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z });

export class Bot {
  constructor(sim, id, cfg) {
    Object.assign(this, { sim, id, cfg, K: KINDS[cfg.kind], state: "ready", why: "", line: 0, badLine: 0, hand: false, vm: null, out: [], warned: new Set(), wasDown: {}, left: false, slip: null, noise: 7 + id, locks: [], seen: { L: 0, R: 0 }, acc: [0, 0, G], lastV: [0, 0, 0], gyroV: 0, held: [], arms: {}, lift: null });
    this.motors = [0, 1, 2, 3].map(() => new Motor()); this.servos = [0, 1, 2, 3].map(() => ({ on: false, goal: 1024, at: 1024 }));
    const at = (p, v) => (this.servos[p] = { on: false, goal: v, at: v }), s = cfg.servos;
    if (s) { at(s.R, s.startR ?? s.closedR); at(s.L, s.startL ?? s.closedL); } if (cfg.lift?.on) at(cfg.lift.port, cfg.lift.down); if (cfg.arm) { at(cfg.arm.port, cfg.arm.up); at(cfg.flaps.port, cfg.flaps.open); }
    this.own = id ? GROUP.BOT2 : GROUP.BOT1; this.touch = GROUP.WORLD | GROUP.POST | GROUP.PIECE | GROUP.POM | GROUP.DOOR | (id ? GROUP.BOT1 : GROUP.BOT2);
    this.build();
  }
  get R() { return this.sim.R; }
  get world() { return this.sim.world; }
  get keys() { return this.sim.keys[this.id] || {}; }

  build() {
    const { R, K, world: W } = this, C = R.ColliderDesc, D = R.RigidBodyDesc, { start, track } = this.cfg, on = groups(this.own, this.touch), noPom = groups(this.own, this.touch & ~GROUP.POM);
    const q = yaw((start.deg * Math.PI) / 180), at = (v) => { const p = mul(q, v); return [start.x + p[0], p[1] + 0.02, start.z + p[2]]; }; this.at0 = at;
    const b = (this.body = W.createRigidBody(D.dynamic().setTranslation(...at([0, 0, 0])).setRotation(q).setCanSleep(false).setAngularDamping(0.4)));
    this.weigh(...K.com);
    this.add = (d, mu, g = on, to = b) => W.createCollider(d.setDensity(0).setFriction(mu).setFrictionCombineRule(mu ? R.CoefficientCombineRule.Average : R.CoefficientCombineRule.Min).setCollisionGroups(g), to);
    const box = ([x0, x1, y0, y1, z0, z1]) => C.cuboid((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2).setTranslation((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    for (const s of K.solids) this.add(box(s.box), s.mu, s.overPoms ? noPom : on);
    const wz = track / 2, turn = { x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 };
    this.wheels = [-1, 1].map((k) => ({ side: k < 0 ? "L" : "R", z: k * wz, w: 0, g: 0, goal: 0, grip: false, load: (K.mass * G) / 3, slip: 0, push: 0, lat: 0, col: this.add(C.roundCylinder(0.15, K.wheelR - 0.1, 0.1).setTranslation(0, K.wheelR, k * wz).setRotation(turn), 0) }));
    this.add(C.ball(K.caster[1]).setTranslation(K.caster[0], K.caster[1], 0), 0);
    this.odo = { x: start.x, z: start.z, a: (start.deg * Math.PI) / 180 };
    if (K.hinge) this.claws(at, q, on); if (K.trough) this.trough(box, on);
  }
  weigh(cx, cy, cz) { const m = this.K.mass, [l, h, w] = this.K.size; this.body.setAdditionalMassProperties(m, { x: cx, y: cy, z: cz }, { x: (m / 12) * (h * h + w * w), y: (m / 12) * (l * l + w * w), z: (m / 12) * (l * l + h * h) }, { x: 0, y: 0, z: 0, w: 1 }, true); }

  // once everything is on the board
  ready() { this.sense(); this.trace = new Trace(this); }

  // ---- the claw robots: a middle bar and two swinging arms, on a lift in the first design
  claws(at, q, on) {
    const { R, K, world: W, body: b } = this, C = R.ColliderDesc, D = R.RigidBodyDesc, len = K.bar.to - K.bar.from, [hx, hy, hz] = K.hinge, lie = { x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }, up = !!this.cfg.lift?.on;
    const bar = () => C.capsule(len / 2 - K.bar.r, K.bar.r).setRotation(lie);
    if (!up) this.add(bar().setTranslation((K.bar.from + K.bar.to) / 2, K.bar.y, 0), 0.15);
    else {
      const c = W.createRigidBody(D.dynamic().setTranslation(...at([hx, hy, 0])).setRotation(q).setCanSleep(false));
      W.createCollider(bar().setTranslation(len / 2, 0, 0).setMass(0.6).setFriction(0.6).setCollisionGroups(on), c);
      const j = W.createImpulseJoint(R.JointData.prismatic({ x: hx, y: hy, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }), b, c, true); j.setContactsEnabled(false); j.configureMotorModel(R.MotorModel.ForceBased); c.setAdditionalSolverIterations(8); this.lift = { body: c, joint: j, held: {} };
    }
    for (const side of ["R", "L"]) {
      const k = side === "R" ? 1 : -1, a0 = this.armAngle(side), A = K.arm;
      const arm = W.createRigidBody(D.dynamic().setTranslation(...at([hx, hy, k * hz])).setRotation(yaw((this.cfg.start.deg * Math.PI) / 180 + a0)).setCanSleep(false).setAngularDamping(1));
      const shape = A.tall ? C.cuboid(A.length / 2, A.tall / 2, A.deep / 2).setTranslation(A.length / 2, 0, 0) : C.capsule(A.length / 2 - 0.35, A.r).setTranslation(A.length / 2, 0, 0).setRotation(lie);
      W.createCollider(shape.setMass(0.12).setFriction(up ? 0.6 : K.grip ?? 0.2).setCollisionGroups(on), arm);
      const j = W.createImpulseJoint(R.JointData.revolute(up ? { x: 0, y: 0, z: k * hz } : { x: hx, y: hy, z: k * hz }, { x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }), up ? this.lift.body : b, arm, true);
      j.setContactsEnabled(false); this.arms[side] = { body: arm, joint: j, k };
    }
  }
  // an arm's turn from straight ahead; shut, its tip is at the middle bar
  armAngle(side) { const s = this.cfg.servos, v = this.servos[s[side]]?.at ?? 0; return side === "R" ? this.K.shut - (v - s.closedR) * SERVO_RAD : -this.K.shut + (s.closedL - v) * SERVO_RAD; }
  liftAt() { const l = this.cfg.lift, v = this.servos[l?.port]?.at ?? 0; return l?.on ? this.K.rise * Math.max(0, Math.min(1, (v - l.down) / (l.up - l.down || 1))) : 0; }
  // a light piece touching both the middle bar and a claw as the lift rises stays held until that claw opens
  grip() {
    const W = this.world, L = this.lift, up = this.liftAt();
    for (const side of ["L", "R"]) {
      const at = this.servos[this.cfg.servos[side]]?.at ?? 0, h = L.held[side];
      if (h) { const open = (at - h.at) * (side === "R" ? 1 : -1); if (open > 60) { W.removeImpulseJoint(h.joint, true); L.held[side] = null; } continue; }
      if (up < 0.04 || up > 0.4) continue;
      const bar = L.body.collider(0), arm = this.arms[side].body.collider(0), touch = (a, b) => { let t = false; W.contactPair(a, b, (m) => { for (let i = 0; i < m.numContacts(); i++) if (m.contactDist(i) < 0.02) t = true; }); return t; };
      const p = this.sim.pieces.find((q) => q.mass < 0.08 && q.type !== "cone" && q !== L.held.L?.piece && q !== L.held.R?.piece && touch(q.body.collider(0), bar) && touch(q.body.collider(0), arm)); if (!p) continue;
      const a = L.body.translation(), i = inv(L.body.rotation()), b = p.body.translation(), d = mul(i, [b.x - a.x, b.y - a.y, b.z - a.z]);
      L.held[side] = { at, piece: p, joint: W.createImpulseJoint(this.R.JointData.fixed({ x: d[0], y: d[1], z: d[2] }, times(i, p.body.rotation()), { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0, w: 1 }), L.body, p.body, true) };
    }
  }

  // ---- the drum robot: a trough on a swinging linkage, eight flaps that hook into the drums, and a feed that lets them out at the left end
  trough(box, on) {
    const T = this.K.trough, [x0, x1] = T.x, [y0, y1] = T.y, [z0, z1] = T.z, w = T.wall, [rx0, rx1, ry0, ry1, rz0, rz1] = this.K.rods;
    this.parts = [[x0, x0 + w, y0, y1, z0, z1], [x1 - w, x1, y0, y1, z0, z1], [x0, x1, y0, y1, z1 - w, z1], [x0, x1, y1 - w, y1, z0, z1], this.K.plate, [rx0, rx1, ry0, ry1, rz0, rz1]].map((b, i) => { const c = this.add(box(b), i < 2 ? 0 : 0.3); return { c, at: [(b[0] + b[1]) / 2, (b[2] + b[3]) / 2, (b[4] + b[5]) / 2] }; });
    this.swing = null; this.hang();
  }
  swingAt() { return Math.max(0, Math.min(this.K.link.max, ((this.servos[this.cfg.arm.port]?.at ?? 0) - this.cfg.arm.up) * SERVO_RAD)); }
  hang() {
    const a = this.swingAt(); if (a === this.swing) return; this.swing = a; const c = (this.car = carriageAt(this.K, a));
    for (const p of this.parts) p.c.setTranslationWrtParent({ x: p.at[0] + c[0], y: p.at[1] + c[1], z: p.at[2] });
    const [x, y, z] = this.K.com; this.weigh(x + 0.2 * (c[0] - this.K.link.at[0]), y + 0.2 * (c[1] - this.K.link.at[1] - this.K.link.length), z);
  }
  carry() {
    const T = this.K.trough, F = this.cfg.flaps, shut = this.servos[F.port].at < (F.open + F.hold) / 2, p = this.body.translation(), q = this.body.rotation(), feed = this.motors[this.cfg.feed.port].pos / this.cfg.feed.ticks;
    if (shut && !this.shut) {
      this.fed = feed; const free = Array(T.slots).fill(null), i = inv(q);
      for (const d of this.sim.pieces) {
        if (d.type !== "drum" || !d.body.isEnabled() || d.holder) continue; const t = d.body.translation(), l = mul(i, [t.x - p.x, t.y - p.y, t.z - p.z]), x = l[0] - this.car[0], y = l[1] - this.car[1];
        if (x < T.x[0] || x > T.x[1] || y < T.y[0] - 0.4 || y > T.y[1] || l[2] < T.z[0] || l[2] > T.z[1]) continue;
        const n = Math.round((T.first - l[2]) / T.pitch); if (n < 0 || n >= T.slots || free[n]) continue; free[n] = d; d.holder = this;
        d.hang = { n, off: [x, y, l[2]], rot: times(i, d.body.rotation()), t: 0 }; d.body.setBodyType(this.R.RigidBodyType.KinematicPositionBased, true); this.sim.hits(d, GROUP.WORLD | GROUP.PIECE | GROUP.POM); this.held.push(d);
      }
    }
    this.shut = shut; const drop = (d, v) => { d.holder = null; d.body.setBodyType(this.R.RigidBodyType.Dynamic, true); this.sim.hits(d, 0xffff); d.body.setLinvel({ x: v[0], y: v[1], z: v[2] }, true); d.body.setAngvel({ x: 0, y: 0, z: 0 }, true); };
    if (!shut) { if (this.held.length) { const v = this.body.linvel(); for (const d of this.held) drop(d, [v.x, v.y, v.z]); this.held = []; } return; }
    const gone = this.fed === undefined ? 0 : feed - this.fed, v = this.body.linvel(), w = this.body.angvel();
    this.held = this.held.filter((d) => {
      const h = d.hang; h.t = Math.min(1, h.t + DT / 0.15); const mix = (a, b) => a + (b - a) * h.t;
      const l = [mix(h.off[0], (T.x[0] + T.x[1]) / 2) + this.car[0], mix(h.off[1], T.y[0] + 0.75) + this.car[1], mix(h.off[2], T.first - T.pitch * h.n) - T.pitch * gone], c = mul(q, l), at = [p.x + c[0] + v.x * DT, p.y + c[1] + v.y * DT, p.z + c[2] + v.z * DT];
      if (l[2] < T.z[0] - 0.35) { const out = mul(q, [0, 0, -6]); drop(d, [v.x + w.y * c[2] + out[0], v.y, v.z - w.y * c[0] + out[2]]); return false; }
      d.body.setNextKinematicTranslation({ x: at[0], y: at[1], z: at[2] }); d.body.setNextKinematicRotation(times(q, h.rot)); return true;
    });
  }
  // what the colour sensor at the trough's left end sees: more light comes back from pink than from blue, least from nothing
  colour() {
    const p = this.body.translation(), i = inv(this.body.rotation()), T = this.K.trough; let best = null, near = 0.9;
    for (const d of this.sim.pieces) { if (d.type !== "drum" || !d.body.isEnabled()) continue; const t = d.body.translation(), l = mul(i, [t.x - p.x, t.y - p.y, t.z - p.z]), r = Math.hypot(l[2] - (T.z[0] + 0.8), l[0] - this.car[0] - 5.3, l[1] - this.car[1] - T.y[0] - 0.7); if (r < near) { near = r; best = d; } }
    return Math.round((best ? (best.color === "pink" ? 620 : 1850) : 3300) + this.rand() * 40);
  }

  // ---- what the program can do
  print(s) { if (this.out.length < 4000) this.out.push([this.sim.t, s]); }
  warn(s) { if (!this.warned.has(s)) { this.warned.add(s); this.out.push([this.sim.t, s + "\n", "warn"]); } }
  get t() { return this.sim.t; }
  servosOn(on) { this.servos.forEach((s) => (s.on = on)); }
  lamp() { return this.sim.lamp(); }
  rand() { this.noise = (this.noise * 16807) % 2147483647; return this.noise / 2147483647 - 0.5; }
  analog(p) { const s = this.cfg.sensors; if (p === s.R) return this.seen.R; if (p === s.L) return this.seen.L; if (p === this.cfg.light) return this.lamp() ? 180 : 3600; if (p === this.cfg.eye && this.K.trough) return this.colour(); return 0; }
  digital() { return 0; }
  gyro() { return Math.round(this.gyroV * 8.19); }
  accel(i) { return Math.round((this.acc[i] / G) * 1024); }
  button(b) { return this.keys["btn_" + b] ? 1 : 0; }
  clicked(b) { const d = this.button(b), was = this.wasDown[b]; this.wasDown[b] = d; return d && !was ? 1 : 0; }

  // ---- running
  load(code) { this.prog = compile(code, API, TYPES); this.info = this.prog.lines; }
  run() { this.vm = runtime(this); this.vm.start(this.prog.make(this.vm.A)); this.state = "running"; }
  drive() { this.hand = true; this.state = "running"; this.servosOn(true); }
  stop(why = "", line = 0, bad = false) { if (this.state !== "running") return; this.state = "done"; this.endT = this.sim.t; this.why = why; this.badLine = bad ? line : 0; this.motors.forEach((m) => m.off()); this.servosOn(false); }
  think(t1) { if (this.state !== "running") return; if (this.hand) { this.byHand(); return this.trace.at(["up", "down", "left", "right"].filter((k) => this.keys[k]).join() + (this.keys.wheels || ""), 0); }
    const e = this.vm.run(t1), m = this.vm.threads[0]; this.line = m.ln; if (this.vm.held) { this.line = this.vm.held.line; return; } this.trace.at(m.n, m.seg, m.loop); if (e) this.stop(e.why, e.line, e.bad); }
  byHand() {
    const k = this.keys, f = (k.up ? 1 : 0) - (k.down ? 1 : 0), r = (k.right ? 1 : 0) - (k.left ? 1 : 0), c = this.cfg, s = c.servos;
    const l = f * 90 + r * (f ? 45 : 45), rr = f * 90 - r * (f ? 45 : 45), cap = Math.max(1, Math.abs(l) / 100, Math.abs(rr) / 100);
    const [a, b] = k.wheels || [l / cap, rr / cap]; this.motors[c.L.port].speed(a * 15 * c.L.dir); this.motors[c.R.port].speed(b * 15 * c.R.dir);
    if (s) { this.servos[s.R].goal = s.closedR + (k.clawR ? 640 : 0); this.servos[s.L].goal = s.closedL - (k.clawL ? 640 : 0); }
    else { this.servos[c.arm.port].goal = c.arm.up + (k.clawL ? 529 : 0); this.servos[c.flaps.port].goal = k.clawR ? c.flaps.hold : c.flaps.open; this.motors[c.feed.port].speed(k.feed ? 900 : 0); }
  }

  sense() {
    const s = this.cfg.sensors, p = this.body.translation(), q = this.body.rotation();
    for (const side of ["R", "L"]) {
      const c = mul(q, [s.ahead, 0.6, ((side === "R" ? 1 : -1) * s.apart) / 2]); let v = 0;
      for (const [dx, dz] of [[0, 0], [0.16, 0], [-0.16, 0], [0, 0.16], [0, -0.16]]) { const hit = B.lookDown(p.x + c[0] + dx, p.y + c[1], p.z + c[2] + dz), gap = p.y + c[1] - hit.top; v += gap > 1.3 ? 3300 : (hit.black ? 2950 : 240) + Math.max(0, gap - 0.7) * 900; }
      this.seen[side] = Math.round(v / 5 + this.rand() * 36);
    }
  }

  // each drive wheel pushes the robot with as much as it slips, up to its grip on the floor, and the floor pushes back on the motor
  traction() {
    const b = this.body, K = this.K, p = b.translation(), q = b.rotation(), up = mul(q, [0, 1, 0]), W = this.world, v = b.linvel(), w = b.angvel(), com = b.worldCom(), fwd = mul(q, [1, 0, 0]), right = mul(q, [0, 0, 1]), half = K.mass * 0.42;
    for (const wh of this.wheels) { const c = this.cfg[wh.side], m = (wh.m = this.motors[c.port]), k = (wh.k = m ? (c.speed / TICKS) * c.dir : 0); wh.g = wh.w = m ? m.w * k : 0; wh.goal = m ? (m.mode ? (m.done ? 0 : m.goal) : m.duty * TICKS) * m.share * k : 0; }
    // what the wheels get on the floor: less than they turn, when random slip is on
    if (this.slip?.on) { const [L, R] = this.wheels, [kd, kt, kc] = this.trace.k, tr = this.cfg.track, v0 = (R.w + L.w) / 2, w0 = (R.w - L.w) / tr, v1 = v0 * (1 + kd), w1 = w0 * (1 + kt) + kc * v0; L.g = v1 - (w1 * tr) / 2; R.g = v1 + (w1 * tr) / 2; }
    for (const wh of this.wheels) {
      const { m, k } = wh;
      let push = 0; W.contactPairsWith(wh.col, (o) => W.contactPair(wh.col, o, (f) => { for (let i = 0; i < f.numContacts(); i++) push += f.contactImpulse(i); })); wh.load += (Math.min(push / DT, K.mass * G * 1.5) - wh.load) * 0.12;
      const hub = mul(q, [0, K.wheelR, wh.z]), hit = up[1] > 0.6 && W.castRay(new this.R.Ray({ x: p.x + hub[0], y: p.y + hub[1], z: p.z + hub[2] }, { x: -up[0], y: -up[1], z: -up[2] }), K.wheelR + 0.25, true, undefined, groups(this.own, this.touch), undefined, b);
      wh.grip = !!hit; if (!hit) { wh.slip = wh.push = wh.lat = 0; continue; }
      const foot = mul(q, [0, 0, wh.z]), r = [p.x + foot[0] - com.x, p.y + foot[1] - com.y, p.z + foot[2] - com.z], vc = [v.x + w.y * r[2] - w.z * r[1], v.y + w.z * r[0] - w.x * r[2], v.z + w.x * r[1] - w.y * r[0]];
      const sl = wh.g - along(vc, fwd), ss = -along(vc, right), own = m ? GEAR / Math.abs(k) : 1e9; // the motor's inertia seen as a mass on the floor
      let jl = sl / (1 / own + 1 / half), js = ss * K.mass * 0.4; const n = Math.hypot(jl, js), lim = MU * wh.load * DT; if (n > lim) { jl *= lim / n; js *= lim / n; }
      if (m) { wh.w -= jl / own; m.w = wh.w / k; }
      wh.slip += (wh.w - along(vc, fwd) - wh.slip) * SHOW; wh.push += (jl / DT - wh.push) * SHOW; wh.lat += (js / DT - wh.lat) * SHOW;
      b.applyImpulseAtPoint({ x: fwd[0] * jl + right[0] * js, y: fwd[1] * jl + right[1] * js, z: fwd[2] * jl + right[2] * js }, { x: p.x + foot[0] + up[0] * 1.2, y: p.y + foot[1] + up[1] * 1.2, z: p.z + foot[2] + up[2] * 1.2 }, true);
    }
  }
  move() {
    for (const m of this.motors) m.share = 1; for (const k of ["L", "R"]) { const m = this.motors[this.cfg[k].port]; if (m) m.share = (this.cfg[k].spin ?? 100) / 100; }
    for (const m of this.motors) { m.pass(); m.turn(DT); }
    this.traction();
    const [L, R] = this.wheels, od = this.odo, v0 = (R.w + L.w) / 2, w0 = (R.w - L.w) / this.cfg.track; od.x += v0 * Math.cos(od.a) * DT; od.z -= v0 * Math.sin(od.a) * DT; od.a += w0 * DT;
    // servos keep their place after disable_servos() until every one of them is off, then the power is cut
    const power = this.servos.some((s) => s.on); for (const s of this.servos) if (s.on) { const mx = (SERVO_SPEED / SERVO_RAD) * DT; s.at += Math.max(-mx, Math.min(mx, s.goal - s.at)); }
    for (const side in this.arms) this.arms[side].joint.configureMotorPosition(this.armAngle(side), power ? 1800 : 500, power ? 80 : 60);
    if (this.lift) { this.lift.joint.configureMotorPosition(this.liftAt(), 12000, 300); this.grip(); }
    if (this.K.trough) { this.hang(); this.carry(); }
  }
  after() {
    if (this.state === "running") this.trace.step(DT);
    const w = this.body.angvel(), v = this.body.linvel(), q = this.body.rotation(); this.gyroV = (w.y * 180) / Math.PI;
    const a = mul(inv(q), [(v.x - this.lastV[0]) / DT, (v.y - this.lastV[1]) / DT + G, (v.z - this.lastV[2]) / DT]), kf = 0.08;
    this.acc = [this.acc[0] + (a[0] - this.acc[0]) * kf, this.acc[1] + (-a[2] - this.acc[1]) * kf, this.acc[2] + (a[1] - this.acc[2]) * kf]; this.lastV = [v.x, v.y, v.z];
    this.sense(); if (!this.left && this.outOfBox()) this.left = true;
  }
  outOfBox() { const s = B.START_BOX, K = this.K, p = this.pose(); return [[K.front, 0], [K.back, -K.half], [K.back, K.half]].some(([x, z]) => { const c = mul(this.body.rotation(), [x, 0, z]), X = p.x + c[0], Z = p.z + c[2]; return X < s.x0 - 1 || X > s.x1 + 0.1 || Z < s.z0 - 0.1 || Z > s.z1 + 1; }); }
  pose() { const p = this.body.translation(), q = this.body.rotation(); return { x: p.x, y: p.y, z: p.z, a: headingOf(q) }; }
  pitch() { return Math.asin(Math.max(-1, Math.min(1, mul(this.body.rotation(), [1, 0, 0])[1]))); }
  // calls f with the name of everything the robot is touching, but the ground and what it holds
  touching(f) {
    const W = this.world, S = this.sim, own = [this.body, this.arms.R?.body, this.arms.L?.body, this.lift?.body].filter(Boolean), held = this.lift ? Object.values(this.lift.held).map((h) => h?.piece) : this.held;
    if (S.owner?.for !== W) { S.owner = new Map(S.pieces.map((p) => [p.body.handle, p])); S.owner.for = W; }
    const other = S.bots[1 - this.id], theirs = other ? [other.body, other.arms.R?.body, other.arms.L?.body].filter(Boolean).map((b) => b.handle) : [], seen = new Set();
    for (const b of own) for (let i = 0; i < b.numColliders(); i++) { const c = b.collider(i); W.contactPairsWith(c, (o) => {
      const h = o.parent()?.handle, p = S.owner.get(h), name = p ? (held.includes(p) || p.type === "pom" ? "" : p.type === "botguy" ? "Botguy" : p.type === "bin" ? "a packaging box" : `a ${p.color || ""} ${p.type}`.replace("  ", " ")) : theirs.includes(h) ? "the other robot" : S.names.get(o.handle) ?? (S.doors.some((d) => d.handle === h) ? "a door" : "");
      if (!name || seen.has(name)) return; let t = false; W.contactPair(c, o, (m) => { for (let j = 0; j < m.numContacts(); j++) if (m.contactDist(j) < 0.02) t = true; }); if (t) { seen.add(name); f(name); }
    }); }
  }
  // the points that rest on the board, for the areas that count robots
  feet() { const p = this.body.translation(), q = this.body.rotation(), wz = this.cfg.track / 2; return [[0, 0, -wz], [0, 0, wz], [this.K.caster[0], 0, 0]].map((v) => { const c = mul(q, v); return [p.x + c[0], p.y + c[1], p.z + c[2]]; }); }
  calc() {
    const [L, R] = this.wheels, both = (k) => [L[k], R[k]], v = this.body.linvel(), f = mul(this.body.rotation(), [1, 0, 0]), c = this.cfg, sv = (p) => this.servos[p]?.at ?? 0, mt = (s) => this.motors[c[s].port], two = (g) => [mt("L"), mt("R")].map((m) => (m ? g(m) : 0));
    return { asked: two((m) => m.asked), duty: two((m) => m.duty * 100), goal: both("goal"), w: both("w"), slip: both("slip"), push: both("push"), side: both("lat"), load: both("load"), v: along([v.x, v.y, v.z], f), turn: this.body.angvel().y, pitch: Math.asin(Math.max(-1, Math.min(1, f[1]))), ticks: two((m) => m.count()), odo: { ...this.odo }, servo: this.servos.map((s) => s.at), feed: this.motors[c.feed?.port]?.count() ?? 0, swing: this.swing || 0, shut: !!this.shut, lift: this.liftAt(), held: this.K.trough ? this.held.map((d) => d.color) : ["L", "R"].map((k) => { const h = this.lift?.held[k]?.piece; return h ? `${h.color} ${h.type}`.trim() : ""; }) };
  }
}
