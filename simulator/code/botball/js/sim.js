import * as B from "./board.js?v=7";
import { Bot } from "./bot.js?v=7";
import { DEFAULTS } from "./robots.js?v=7";
import { DT, MATCH, G, GROUP, groups, yaw } from "./world.js?v=7";

const MASS = { cube: 0.05, crate: 0.25, pallet: 0.08, cone: 0.05, pom: 0.03, bin: 0.35, botguy: 0.4, drum: 0.07 };
const { WORLD, PIECE, POM, DOOR, POST } = GROUP, BOTS = GROUP.BOT1 | GROUP.BOT2;
// turns +y onto the direction d
function upTo(d) {
  const L = Math.hypot(...d), [x, y, z] = d.map((v) => v / L);
  if (y < -0.9999) return { x: 1, y: 0, z: 0, w: 0 };
  const s = Math.sqrt((1 + y) * 2); return { x: z / s, y: 0, z: -x / s, w: s / 2 };
}

// one match: the board, its pieces and up to two robots
export class Sim {
  constructor(R, cfg = DEFAULTS, seed = 1) { this.R = R; this.cfg = cfg; this.seed = seed; this.keys = [{}, {}]; this.reset(); }

  reset() {
    this.world?.free();
    const w = (this.world = new this.R.World({ x: 0, y: -G, z: 0 })); w.timestep = DT; w.lengthUnit = 2;
    this.t = 0; this.state = "ready"; this.why = ""; this.drums = [0, 0]; this.names = new Map(); this.as = ""; this.held = -1;
    this.table(); this.pieces = B.setup(this.seed); this.pieces.forEach((p) => this.piece(p));
    this.bots = this.cfg.map((c, i) => (c.on ? new Bot(this, i, c) : null));
    w.step(); this.each((b) => b.ready());
  }
  each(f) { for (const b of this.bots) if (b) f(b); }

  fixed(desc, group = WORLD, mu = 0.5) { const c = this.world.createCollider(desc.setFriction(mu).setRestitution(0.05).setCollisionGroups(groups(group, 0xffff))); this.names.set(c.handle, this.as); return c; }
  box(x, y, z, hx, hy, hz, q) { const d = this.R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z); if (q) d.setRotation(q); return this.fixed(d); }
  rod(a, b, r, group = WORLD) {
    const d = b.map((v, i) => v - a[i]), L = Math.hypot(...d);
    return this.fixed(this.R.ColliderDesc.cylinder(L / 2, r).setTranslation((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2).setRotation(upTo(d)), group, 0.35);
  }
  table() {
    const T = B.WALL_T;
    this.box(0, -1, 0, 48.6, 1, 48.6);
    for (const s of [1, -1]) {
      const turn = (x, y, z) => [x * s, y, z * s];
      this.as = "a pipe"; for (const p of B.PIPES) this.rod(turn(...p.a), turn(...p.b), p.r);
      this.as = "a loading dock"; for (const d of B.DOCKS) this.box(s * (d.x0 + d.x1) / 2, B.DOCK / 2, s * (d.z0 + d.z1) / 2, (d.x1 - d.x0) / 2, B.DOCK / 2, (d.z1 - d.z0) / 2);
      const P = B.PLAT; this.as = ""; this.box(s * (P.x0 + P.x1) / 2, B.DECK - T / 2, s * (P.z0 + P.z1) / 2, (P.x1 - P.x0) / 2, T / 2, (P.z1 - P.z0) / 2);
      const r = B.RAMP, run = r.x1 - r.x0, a = Math.atan2(B.DECK, run), h = 0.12;
      const slab = (x0, z0, z1) => {
        const x1 = r.x1, L = (x1 - x0) / Math.cos(a), cx = (x0 + x1) / 2 + Math.sin(a) * h, cy = (B.rampY(x0) + B.DECK) / 2 - Math.cos(a) * h;
        this.box(s * cx, cy, s * (z0 + z1) / 2, L / 2, h, (z1 - z0) / 2, { x: 0, y: 0, z: s * Math.sin(a / 2), w: Math.cos(a / 2) });
      };
      slab(r.x0, r.z0, r.notchZ); slab(r.notchX, r.notchZ, r.z1);
      this.as = "a wall"; for (const q of B.WALLS) this.wall(q, s);
      this.as = "a drum post"; for (const q of B.POSTS) { this.rod(turn(q.x, 1.5, q.z), turn(q.x, B.POST_TOP, q.z), B.SMALL_R, POST); this.fixed(this.R.ColliderDesc.cone(0.75, 0.43).setTranslation(q.x * s, B.POST_TOP + 0.75, q.z * s), POST); }
    }
    this.as = "a pipe"; for (const p of [...B.SHARED_PIPES, ...B.FRAME]) this.rod(p.a, p.b, p.r);
    this.as = "a drum dispenser"; for (const d of B.DISPENSERS) { this.box(d.x - d.dir * 0.3, 4.5, 0, 1.7, 4.5, 1.2); this.box(d.x + d.dir * 3.4, 1.6, 0, 1.9, 1.6, 1.2); }
    this.doors = [];
    for (const s of [1, -1]) for (const q of B.DOORS) {
      const b = this.world.createRigidBody(this.R.RigidBodyDesc.dynamic().setTranslation(q.x * s, q.y, B.DOOR_Z * s).enabledTranslations(true, false, false).enabledRotations(false, false, false).setLinearDamping(6).setCanSleep(true));
      this.world.createCollider(this.R.ColliderDesc.cuboid(q.w / 2 - 0.01, q.h / 2, 0.1).setMass(0.4).setFriction(0.3).setCollisionGroups(groups(DOOR, PIECE | POM | BOTS | DOOR)), b);
      this.world.createCollider(this.R.ColliderDesc.cuboid(0.2, 0.9, 0.35).setTranslation(-0.25, 0, 0.45 * s).setMass(0.02).setCollisionGroups(groups(DOOR, PIECE | POM | BOTS)), b);
      b.home = q.x * s; b.sleep(); this.doors.push(b);
    }
  }
  wall(q, s) {
    const T = B.WALL_T / 2, a = [q.x0 * s, q.z0 * s], b = [q.x1 * s, q.z1 * s], t1 = q.t1 ?? q.t, d = [b[0] - a[0], b[1] - a[1]], L = Math.hypot(...d), n = [(-d[1] / L) * T, (d[0] / L) * T];
    const pts = []; for (const k of [1, -1]) for (const [e, y] of [[a, q.b], [b, q.b], [a, q.t], [b, t1]]) pts.push(e[0] + n[0] * k, y, e[1] + n[1] * k);
    this.fixed(this.R.ColliderDesc.convexHull(new Float32Array(pts)), WORLD, 0.3);
  }

  piece(p) {
    const { R } = this, C = R.ColliderDesc, desc = R.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(yaw(p.ry));
    let c, mu = 0.6;
    if (p.type === "cube") c = [C.roundCuboid(0.96, 0.96, 0.96, 0.04)];
    else if (p.type === "crate") c = [C.roundCuboid(1.95, 1.95, 1.95, 0.05)];
    else if (p.type === "pallet") c = [C.cuboid(1.98, 0.3, 1.98)];
    else if (p.type === "cone") { c = [C.cuboid(1.15, 0.1, 1.15).setTranslation(0, 0.1, 0), C.cone(1.35, 0.8).setTranslation(0, 1.5, 0)]; mu = 0.5; }
    else if (p.type === "pom") { c = [C.ball(1)]; desc.setLinearDamping(0.7).setAngularDamping(5); mu = 0.9; }
    else if (p.type === "drum") {
      // two balls roll as smoothly as a pipe; the ring round them is only for the posts, which go up inside it
      const n = 12, r = B.DRUM.r, wall = 0.13; mu = 0.4; desc.setAngularDamping(0.25).setLinearDamping(0.12); c = [1, -1].map((k) => C.ball(r).setTranslation(0, 0, k * (B.DRUM.l / 2 - r)));
      for (let i = 0; i < n; i++) { const a = (i / n) * 2 * Math.PI, m = r - wall / 2; c.push(C.cuboid(wall / 2, r * Math.tan(Math.PI / n), B.DRUM.l / 2).setTranslation(Math.cos(a) * m, Math.sin(a) * m, 0).setRotation({ x: 0, y: 0, z: Math.sin(a / 2), w: Math.cos(a / 2) })); }
    }
    else if (p.type === "botguy") { c = [C.roundCuboid(1.1, 1.3, 1.5, 0.2).setTranslation(0, 1.5, 0), C.roundCuboid(1, 0.8, 1.2, 0.2).setTranslation(0, 4, 0)]; mu = 0.7; }
    else {
      const { w, l, h, t } = B.BIN; mu = 0.35;
      c = [C.cuboid(w / 2 - 0.6, t / 2, l / 2 - 0.6).setTranslation(0, t / 2, 0)];
      for (const k of [1, -1]) c.push(C.cuboid(t / 2, h / 2, l / 2).setTranslation(k * (w / 2 - t / 2), h / 2, 0), C.cuboid(w / 2, h / 2, t / 2).setTranslation(0, h / 2, k * (l / 2 - t / 2)));
    }
    const b = this.world.createRigidBody(desc);
    c.forEach((q, i) => this.world.createCollider(q.setMass(MASS[p.type] / c.length).setFriction(mu).setRestitution(0.05).setCollisionGroups(p.type === "drum" ? (i > 1 ? groups(PIECE, POST) : groups(PIECE, 0xffff & ~POST)) : groups(p.type === "pom" ? POM : PIECE, 0xffff)), b));
    if (p.type === "drum") b.setEnabled(false); else b.sleep();
    p.body = b; p.mass = MASS[p.type]; p.at = [p.x, p.y, p.z];
  }

  hits(drum, what) { for (const i of [0, 1]) drum.body.collider(i).setCollisionGroups(groups(PIECE, what & ~POST)); }

  // the starting light: on for the first five seconds, and blinking for the last five
  lamp() { return this.t < 5 || (this.t >= 115 && this.t < MATCH && (this.t * 2) % 1 < 0.5); }

  // codes: one program for each robot; a robot without one stands still
  load(codes) { this.each((b) => { try { if (typeof codes[b.id] === "string") b.load(codes[b.id]); } catch (e) { e.bot = b.id; throw e; } }); }
  run() { this.each((b) => b.prog && b.run()); this.state = "running"; }
  drive(id) { this.bots[id]?.drive(); this.state = "running"; }
  stop(why = "") { if (this.state !== "running") return; this.each((b) => b.stop(why)); this.state = "done"; this.why = why; }

  step() {
    const t1 = this.t + DT; this.held = -1;
    for (const b of this.bots) if (b) { b.think(t1); if (b.vm?.held) { this.held = b.id; return; } } // stopped at a line: the whole match waits
    this.each((b) => b.move());
    this.doors.forEach((b, i) => { const s = i < 2 ? 1 : -1, x = b.translation().x, k = Math.sign(b.home), off = x * k - 4; if (off < 0 || off > 6.2) { b.setTranslation({ x: k * Math.max(4, Math.min(10.2, x * k)), y: 5.7, z: B.DOOR_Z * s }, false); b.setLinvel({ x: 0, y: 0, z: 0 }, false); } });
    this.dispense(t1); this.world.step(); this.t = t1; this.each((b) => b.after());
    if (this.state !== "running") return;
    if (this.t >= MATCH) this.stop("Time: the two minutes are up"); else if (!this.bots.some((b) => b?.state === "running")) this.state = "done";
  }
  dispense(t) {
    if (this.state !== "running") return;
    B.DISPENSERS.forEach((d, i) => {
      const n = this.drums[i]; if (n >= 8 || t < 10 + 7 * n) return;
      const p = this.pieces.find((o) => o.type === "drum" && o.from === i && o.n === n); this.drums[i]++;
      p.body.setEnabled(true); p.body.setTranslation({ x: d.x + d.dir * 6.2, y: B.DRUM.r + 0.05, z: 0 }, true); p.body.setLinvel({ x: d.dir * 14, y: 0, z: 0 }, true); p.body.setAngvel({ x: 0, y: 0, z: (-d.dir * 14) / B.DRUM.r }, true);
    });
  }

  // every moving thing's place: for each robot its body and two arms, then four doors and the pieces
  frame() {
    const list = [0, 1].flatMap((i) => { const b = this.bots[i]; return [b?.body, b?.arms.R?.body, b?.arms.L?.body]; }).concat(this.doors, this.pieces.map((p) => p.body)), f = new Float32Array(list.length * 7);
    list.forEach((b, i) => { if (!b) return; const p = b.translation(), q = b.rotation(); f.set([p.x, p.y, p.z, q.x, q.y, q.z, q.w], i * 7); });
    return f;
  }
}
export const MOVING = 10; // how many places come before the pieces in a frame
