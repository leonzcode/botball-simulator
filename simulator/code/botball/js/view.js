import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import * as B from "./board.js?v=7";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MOVING } from "./sim.js?v=7";
import { KINDS, PAINT, carriageAt } from "./robots.js?v=7";
import { MU, G } from "./world.js?v=7";

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const COLORS = { red: 0xd64541, green: 0x3a9d5d, yellow: 0xe8c832, orange: 0xef8a2c, blue: 0x3b5fc0, brown: 0x9a7350, pink: 0xe86a9f };
const M = (color = 0xffffff, o = {}) => new THREE.MeshLambertMaterial({ color, ...o });
const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const models = {}, loader = new GLTFLoader();

export class View {
  constructor(host) {
    this.host = host;
    const r = (this.r = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" })); host.prepend(r.domElement);
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0xdfe6ec);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xb9c0c6, 2.3)); const d = new THREE.DirectionalLight(0xffffff, 1.5); d.position.set(-50, 110, 70); this.scene.add(d);
    this.cam = new THREE.PerspectiveCamera(34, 1, 1, 900);
    this.ctl = new OrbitControls(this.cam, r.domElement); Object.assign(this.ctl, { enableDamping: true, dampingFactor: 0.12, minDistance: 14, maxDistance: 330, maxPolarAngle: 1.52 });
    this.ctl.addEventListener("change", () => (this.dirty = true)); this.ctl.addEventListener("start", () => { if (this.mode !== "table") { this.mode = "free"; this.onmode?.("free"); } });
    this.dirty = true; this.mode = "table"; this.prev = this.cur = null;
    this.sel = 0; this.table(); this.bots = [0, 1].map((i) => this.robot(i)); this.placing(); this.labels = this.names();
    new ResizeObserver(() => this.size()).observe(host); this.size(); this.look("table", true);
    const loop = (t) => { requestAnimationFrame(loop); this.tick(t); }; requestAnimationFrame(loop);
  }
  size() {
    const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1; this.r.setPixelRatio(Math.min(devicePixelRatio, 2)); this.r.setSize(w, h);
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.dirty = true; if (this.mode === "table" || this.mode === "top") this.look(this.mode, true);
  }

  table() {
    const s = this.scene, mat = { top: M(0xffffff), edge: M(0xc7ccd1), tape: M(0x1b1d1f), pipe: M(0xb4bcc4), clear: M(0xa9c3d8, { transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false }), dark: M(0x3d444b) }, solid = new Map();
    const add = (m, g) => { g = g.index ? g.toNonIndexed() : g; for (const n of Object.keys(g.attributes)) if (n !== "position" && n !== "normal") g.deleteAttribute(n); solid.set(m, [...(solid.get(m) || []), g]); };
    add(mat.edge, box(96, 1.6, 96, 0, -0.85, 0)); add(mat.top, box(95.9, 0.05, 95.9, 0, -0.025, 0));
    const grid = []; for (let i = -48; i <= 48; i += 12) grid.push(i, 0.02, -48, i, 0.02, 48, -48, 0.02, i, 48, 0.02, i);
    s.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(grid, 3)), new THREE.LineBasicMaterial({ color: 0xd3dae0 })));
    const flat = (m, x0, z0, x1, z1, y) => add(m, new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2));
    const rod = (m, p, k) => { const a = V(p.a[0] * k, p.a[1], p.a[2] * k), b = V(p.b[0] * k, p.b[1], p.b[2] * k), d = b.clone().sub(a); add(m, new THREE.CylinderGeometry(p.r, p.r, d.length(), 12).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())).translate(...a.add(b).multiplyScalar(0.5).toArray())); };
    for (const k of [1, -1]) {
      for (const p of [...B.PIPES, ...B.RAMP_PIPES]) rod(mat.pipe, p, k);
      for (const q of B.POSTS) rod(mat.pipe, { a: [q.x, 0, q.z], b: [q.x, B.POST_TOP + 1.5, q.z], r: B.SMALL_R }, k);
      for (const t of B.TAPES) {
        const x0 = Math.min(t.x0 * k, t.x1 * k), x1 = Math.max(t.x0 * k, t.x1 * k), z0 = Math.min(t.z0 * k, t.z1 * k), z1 = Math.max(t.z0 * k, t.z1 * k);
        if (t.on !== "ramp") { flat(mat.tape, x0, z0, x1, z1, t.on === "deck" ? B.DECK + 0.05 : 0.045); continue; }
        const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), p = g.attributes.position; for (let i = 0; i < 4; i++) { const x = t.x0 + (t.x1 - t.x0) * (p.getX(i) + 0.5); p.setXYZ(i, x * k, B.rampY(x) + 0.06, (t.z0 + (t.z1 - t.z0) * (p.getZ(i) + 0.5)) * k); } g.computeVertexNormals(); add(mat.tape, g);
      }
      const P = B.PLAT, R = B.RAMP; add(mat.clear, box(P.x1 - P.x0, 0.12, P.z1 - P.z0, (k * (P.x0 + P.x1)) / 2, B.DECK - 0.06, (k * (P.z0 + P.z1)) / 2));
      const q = (a, b, c, e) => { const g = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([a, b, c, a, c, e].flat(), 3)); g.computeVertexNormals(); add(mat.clear, g); }, at = (x, z) => [x * k, B.rampY(x), z * k];
      q(at(R.x0, R.z0), at(R.x0, R.notchZ), at(R.x1, R.notchZ), at(R.x1, R.z0));
      for (const d of B.DOCKS) add(mat.clear, box(d.x1 - d.x0, 0.12, d.z1 - d.z0, (k * (d.x0 + d.x1)) / 2, B.DOCK - 0.06, (k * (d.z0 + d.z1)) / 2));
      for (const w of B.WALLS) { const t1 = w.t1 ?? w.t; q([w.x0 * k, w.b, w.z0 * k], [w.x1 * k, w.b, w.z1 * k], [w.x1 * k, t1, w.z1 * k], [w.x0 * k, w.t, w.z0 * k]); }
      rod(mat.pipe, { a: [-14.7, B.PIPE_Y, 0], b: [-14.7, B.PIPE_Y, 4.2], r: B.PIPE_R }, k); rod(mat.pipe, { a: [14.4, B.PIPE_Y, 0], b: [14.4, B.PIPE_Y, 4.2], r: B.PIPE_R }, k);
    }
    for (const p of B.FRAME) rod(mat.pipe, p, 1);
    for (const d of B.DISPENSERS) add(mat.dark, box(6, 7, 2.4, d.x + d.dir * 1.5, 4.2, 0));
    for (const [m, list] of solid) { const o = new THREE.Mesh(mergeGeometries(list), m); if (m === mat.clear) o.renderOrder = 2; s.add(o); }
    const panel = M(0x9aa5ae); this.doors = [1, 1, -1, -1].map(() => { const g = new THREE.Mesh(box(7.98, 10, 0.18), panel); s.add(g); return g; });

    // the starting light: clamped to the table's side, with its post and head standing on the clamp
    const L = new THREE.Group(), put = (g, m, x, y, z, rx = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.x = rx; L.add(o); return o; };
    put(box(2.6, 0.35, 2.2), mat.dark, 0, 0.18, -0.6); put(box(2.6, 2.6, 0.6), mat.dark, 0, -0.95, 0.3); put(box(2.6, 0.35, 2.2), mat.dark, 0, -2, -0.6);
    put(new THREE.CylinderGeometry(0.3, 0.3, 5, 12), mat.dark, 0, 2.6, 0.3); put(new THREE.CylinderGeometry(0.7, 1.35, 1.7, 20, 1, true), M(0x3d444b, { side: THREE.DoubleSide }), 0, 5, -0.3, 1.05);
    this.bulb = put(new THREE.SphereGeometry(0.8, 18, 12), new THREE.MeshBasicMaterial({ color: 0xb9bfc4 }), 0, 4.8, -0.65).material; L.position.set(-24, 0, 48); s.add(L);
  }

  // one instanced mesh for each kind and colour
  pieces(list) {
    for (const o of this.inst || []) this.scene.remove(o);
    this.inst = []; const groups = new Map(); list.forEach((p, i) => { const k = p.type + p.color; groups.set(k, [...(groups.get(k) || []), i]); });
    for (const idx of groups.values()) { const [g, m] = this.shape(list[idx[0]]), o = new THREE.InstancedMesh(g, m, idx.length); o.idx = idx; o.frustumCulled = false; this.scene.add(o); this.inst.push(o); }
  }
  shape(p) {
    this.cache ||= {}; const key = p.type + p.color, c = COLORS[p.color]; if (this.cache[key]) return this.cache[key]; let g, m = M(c);
    if (p.type === "cube") g = box(1.96, 1.96, 1.96);
    else if (p.type === "crate") g = box(3.96, 3.96, 3.96);
    else if (p.type === "pallet") { g = box(4, 0.58, 4); m = M(0xd2b48c); }
    else if (p.type === "cone") { g = mergeGeometries([box(2.3, 0.2, 2.3, 0, 0.1, 0), new THREE.CylinderGeometry(0.16, 0.82, 2.7, 20).translate(0, 1.5, 0)]); m = M(0xe0703a); }
    else if (p.type === "pom") g = new THREE.SphereGeometry(1, 20, 14);
    else if (p.type === "drum") g = new THREE.CylinderGeometry(B.DRUM.r, B.DRUM.r, 2, 20).rotateX(Math.PI / 2);
    else if (p.type === "botguy") g = mergeGeometries([box(2.5, 2.9, 3.3, 0, 1.55, 0), box(2.4, 2, 2.8, 0, 4, 0)]);
    else { const { w, l, h } = B.BIN; g = mergeGeometries([box(w, 0.2, l, 0, 0.1, 0), ...[1, -1].flatMap((k) => [box(0.2, h, l, k * (w / 2 - 0.1), h / 2, 0), box(w, h, 0.2, 0, h / 2, k * (l / 2 - 0.1))])]); m = M(0x6d7780); }
    return (this.cache[key] = [g, m]);
  }

  // ---- the two robots
  robot(i) {
    const o = { i, g: new THREE.Group(), arms: [new THREE.Group(), new THREE.Group()], wheels: [], eyes: {}, w: 8, W: [0, 0], swing: 0, kind: "", on: false, color: new THREE.Color(PAINT[i]) };
    this.scene.add(o.g, ...o.arms); this.vectors(o); this.path(o);
    for (const side of ["L", "R"]) { const e = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.8, 14), new THREE.MeshBasicMaterial({ color: 0xffffff })); o.g.add(e); o.eyes[side] = e; }
    return o;
  }
  // the CAD model of a kind of robot, or for the first design a few simple shapes
  dress(o, kind) {
    if (o.kind === kind) return; o.kind = kind; const K = KINDS[kind]; for (const g of o.skin || []) g.removeFromParent(); o.skin = []; o.wheels = []; o.link = o.car = o.mid = null; o.mast = [];
    const put = (g, to = o.g) => { to.add(g); o.skin.push(g); return g; };
    if (!K.model) return this.simple(o, K, put);
    (models[kind] ||= loader.loadAsync(new URL(`../${K.model}?v=7`, import.meta.url).href)).then((gltf) => {
      if (o.kind !== kind) return; const part = {}, mats = new Map(); const root = gltf.scene.clone(true);
      root.traverse((n) => { if (n.name) part[n.name] = n; if (n.isMesh) { const m = n.material; if (!mats.has(m)) mats.set(m, m.name === "screen" ? new THREE.MeshBasicMaterial({ color: m.color }) : new THREE.MeshPhongMaterial({ color: m.color, specular: 0x30343a, shininess: 30, side: m.side })); n.material = mats.get(m); } });
      o.wheels = [part.wheel_L, part.wheel_R]; if (part.arm_R) [part.arm_R, part.arm_L].forEach((a, k) => { a.removeFromParent(); a.position.set(0, 0, 0); a.rotation.set(0, 0, 0); put(a, o.arms[k]); });
      if (part.carriage) { o.link = [part.link_rear, part.link_front]; o.car = part.carriage; this.hang(o, o.swing); } put(root); this.dirty = true;
    }).catch(() => { if (o.kind === kind) this.simple(o, K, put); });
  }
  hang(o, a) { o.swing = a; if (!o.car) return; for (const l of o.link) l.rotation.z = -a; o.car.position.set(...carriageAt(KINDS[o.kind], a)); }
  simple(o, K, put) {
    const body = M(0xc3cad0), dark = M(0x3d444b), rubber = M(0x24282c), claw = M(0x7b8791), add = (geo, m, to) => put(new THREE.Mesh(geo, m), to), cx = (K.front + K.back) / 2;
    add(box(K.front - K.back, 0.6, K.half * 2 - 1.2, cx, 1.75, 0), body); add(box(5, 1.8, 5.2, 0.6, 3, 0), dark); add(new THREE.SphereGeometry(K.caster[1], 16, 12).translate(K.caster[0], K.caster[1], 0), claw);
    o.wheels = [-1, 1].map((k) => { const w = new THREE.Group(); w.position.set(0, K.wheelR, k * (K.half - 0.35)); w.add(new THREE.Mesh(new THREE.CylinderGeometry(K.wheelR, K.wheelR, 0.7, 28).rotateX(Math.PI / 2), rubber), new THREE.Mesh(box(K.wheelR * 1.7, 0.3, 0.76), body), new THREE.Mesh(box(0.3, K.wheelR * 1.7, 0.76), body)); return put(w); });
    if (!K.hinge) return; const [hx, hy, hz] = K.hinge, r = K.arm.r ?? 0.25, rod = (x0, x1, p) => { const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, x1 - x0 - 2 * r, 4, 10).rotateZ(Math.PI / 2), claw); m.position.x = (x0 + x1) / 2; p.add(m); return m; };
    o.mid = put(new THREE.Group()); o.mid.position.y = hy; rod(hx - 0.6, K.tip, o.mid); o.mid.add(new THREE.Mesh(box(0.5, 0.5, hz * 2, hx - 0.2, 0, 0), claw)); o.mast = [1, -1].map((k) => add(box(0.5, 4.6, 0.5, hx - 0.5, 3.2, k * 1.6), dark)); for (const a of o.arms) o.skin.push(rod(0, K.arm.length, a)); this.dirty = true;
  }
  setup(cfgs) {
    cfgs.forEach((c, i) => { const o = this.bots[i], s = c.sensors; o.on = c.on; o.w = c.track; this.dress(o, c.kind); for (const k of ["L", "R"]) o.eyes[k].position.set(s.ahead, 0.95, ((k === "R" ? 1 : -1) * s.apart) / 2); o.mast.forEach((m) => (m.visible = !!c.lift?.on)); o.g.visible = c.on; for (const a of o.arms) a.visible = c.on && !!KINDS[c.kind].hinge; o.trail.visible = c.on; });
    if (!this.bots[this.sel].on) this.place.visible = false; this.dirty = true;
  }
  select(i) { this.sel = i; this.snap = true; this.knobs(); this.dirty = true; }

  // arrows and the turning circle, drawn from the numbers in the calculations
  vectors(R) {
    const g = (R.vec = new THREE.Group()), arrow = (c) => { const o = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: c, depthTest: false, transparent: true }), s = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 1, 8).rotateZ(-Math.PI / 2).translate(0.5, 0, 0), m), h = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.2, 12).rotateZ(-Math.PI / 2), m); s.renderOrder = h.renderOrder = 5; o.add(s, h); o.set = (n) => { o.visible = Math.abs(n) > 0.25; const k = Math.sign(n) || 1; s.scale.x = n; h.position.x = n; h.rotation.z = k > 0 ? 0 : Math.PI; }; g.add(o); return o; };
    R.push = [arrow(0x2a78d6), arrow(0xc2410c)]; R.go1 = arrow(PAINT[R.i]);
    const line = (pts, c) => { const o = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: c, depthTest: false, transparent: true })); o.renderOrder = 4; o.frustumCulled = false; g.add(o); return o; };
    R.circle = line(Array.from({ length: 129 }, (_, i) => V(Math.cos((i / 128) * 2 * Math.PI), 0, Math.sin((i / 128) * 2 * Math.PI))), 0x6a7076); R.spoke = line([V(0, 0, 0), V(1, 0, 0)], 0x6a7076);
    this.scene.add(g); g.visible = false; this.showVec = true;
  }
  showVectors(on) { this.showVec = on; this.dirty = true; }
  placeVectors() {
    this.bots.forEach((R, i) => {
      const m = this.cur?.m, q = m?.bots[i], b = R.g; R.vec.visible = !!(q && this.showVec && q.state === "running"); if (!R.vec.visible) return; const c = q.calc, K = KINDS[R.kind], grip = 0.42 * MU * K.mass * G;
      R.push.forEach((o, k) => { o.position.copy(b.localToWorld(V(0, 0.3, ((k ? 1 : -1) * R.w) / 2))); o.quaternion.copy(b.quaternion); o.set((c.push[k] / grip) * 7); });
      R.go1.position.copy(b.localToWorld(V(0, K.trough ? 12 : 6, 0))); R.go1.quaternion.copy(b.quaternion); R.go1.set(c.v * 0.9);
      const v = (c.w[0] + c.w[1]) / 2, w = (c.w[1] - c.w[0]) / R.w, r = v / w, on = Math.abs(w) > 0.04 && Math.abs(r) < 150 && Math.abs(r) > 0.3; R.circle.visible = R.spoke.visible = on;
      if (on) { const p = b.localToWorld(V(0, 0.15, -r)); R.circle.position.copy(p); R.circle.scale.setScalar(Math.abs(r)); const a = b.localToWorld(V(0, 0.15, 0)); R.spoke.geometry.setFromPoints([p, a]); }
    });
  }

  path(o) {
    o.tn = 0; this.tmax = 6000; const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(this.tmax * 6), 3).setUsage(THREE.DynamicDrawUsage));
    const ix = []; for (let i = 0; i < this.tmax - 1; i++) ix.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2); g.setIndex(ix); g.setDrawRange(0, 0);
    o.trail = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: PAINT[o.i], side: THREE.DoubleSide })); o.trail.frustumCulled = false; this.scene.add(o.trail);
  }
  clearTrail() { for (const o of this.bots) { o.tn = 0; o.last = null; o.trail.geometry.setDrawRange(0, 0); } this.dirty = true; }
  addTrail(o, p) {
    if (o.last && Math.hypot(p.x - o.last.x, p.z - o.last.z) < 0.25) return; if (o.tn >= this.tmax) return;
    const a = o.trail.geometry.attributes.position, d = o.last ? Math.atan2(p.z - o.last.z, p.x - o.last.x) : -p.a, nx = -Math.sin(d) * 0.16, nz = Math.cos(d) * 0.16, y = Math.max(0, p.y) + 0.08 + o.i * 0.02, i = o.tn++;
    a.setXYZ(2 * i, p.x + nx, y, p.z + nz); a.setXYZ(2 * i + 1, p.x - nx, y, p.z - nz); a.needsUpdate = true; o.last = { x: p.x, z: p.z }; o.trail.geometry.setDrawRange(0, Math.max(0, (o.tn - 1) * 6));
  }

  // dragging the robot to its starting place, and turning it by the round handle
  placing() {
    const g = (this.place = new THREE.Group()), y = new THREE.MeshBasicMaterial({ color: 0x2a78d6 }); this.ring = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 3.6, 8).rotateZ(Math.PI / 2).translate(16.4, 0.2, 0), y); this.knob = new THREE.Mesh(new THREE.SphereGeometry(1.1, 20, 14), y); g.add(this.ring, this.knob); g.visible = false; this.scene.add(g);
    const s = B.START_BOX, e = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(s.x1 - s.x0, s.z1 - s.z0).rotateX(-Math.PI / 2)), new THREE.LineBasicMaterial({ color: 0x2a78d6 })); e.position.set((s.x0 + s.x1) / 2, 0.12, (s.z0 + s.z1) / 2); this.box = e; e.visible = false; this.scene.add(e);
    const ray = new THREE.Raycaster(), c = this.r.domElement, plane = new THREE.Plane(V(0, 1, 0), 0), pt = V(0, 0, 0); let what = null, off = V(0, 0, 0);
    const aim = (ev) => { const b = c.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2(((ev.clientX - b.left) / b.width) * 2 - 1, 1 - ((ev.clientY - b.top) / b.height) * 2), this.cam); };
    const hit = (ev) => { if (!this.canPlace) return null; aim(ev); if (ray.intersectObject(this.knob).length) return "turn"; let best = null, d = 1e9; this.bots.forEach((o, i) => { if (!o.on) return; const h = [o.g, ...o.arms].flatMap((g) => ray.intersectObject(g, true))[0]; if (h && h.distance < d) { d = h.distance; best = i; } }); if (best === null) return null; if (ev.type === "pointerdown" && best !== this.sel) this.onpick?.(best); return "move"; };
    c.addEventListener("pointerdown", (ev) => { what = hit(ev); if (!what) return; this.ctl.enabled = false; c.setPointerCapture(ev.pointerId); ray.ray.intersectPlane(plane, pt); off.copy(this.bots[this.sel].g.position).sub(pt); ev.stopImmediatePropagation(); }, true);
    c.addEventListener("pointermove", (ev) => { if (!what) { if (ev.pointerType === "mouse" && ev.buttons === 0) c.style.cursor = this.canPlace && hit(ev) ? "grab" : ""; return; } aim(ev); if (!ray.ray.intersectPlane(plane, pt)) return; if (what === "move") this.onplace?.({ x: pt.x + off.x, z: pt.z + off.z }, false); else this.onplace?.({ deg: (Math.atan2(-(pt.z - this.bots[this.sel].g.position.z), pt.x - this.bots[this.sel].g.position.x) * 180) / Math.PI }, false); }, true);
    const up = () => { if (!what) return; what = null; this.ctl.enabled = true; this.onplace?.({}, true); }; c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up);
  }
  setPlacing(on) { this.canPlace = on; this.box.visible = on; this.place.visible = on && this.bots[this.sel].on; this.dirty = true; }
  // both robots at their starting places, before a run
  ghost(cfgs) {
    this.prev = this.cur = null;
    cfgs.forEach((c, i) => {
      const o = this.bots[i], K = KINDS[c.kind], st = c.start; o.g.position.set(st.x, 0, st.z); o.g.rotation.set(0, (st.deg * Math.PI) / 180, 0); o.g.updateMatrixWorld(); this.hang(o, 0); if (o.mid) o.mid.position.y = K.hinge[1]; if (!K.hinge) return; const s = c.servos, deg = Math.PI / 2047;
      o.arms.forEach((a, n) => { const k = n ? -1 : 1, turn = n ? -K.shut + (s.closedL - (s.startL ?? s.closedL)) * deg : K.shut - ((s.startR ?? s.closedR) - s.closedR) * deg; a.position.copy(o.g.localToWorld(V(K.hinge[0], K.hinge[1], k * K.hinge[2]))); a.quaternion.copy(o.g.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), turn)); });
    }); this.knobs(); this.dirty = true;
  }
  knobs() { const b = this.bots[this.sel].g; this.place.position.set(b.position.x, 0.4, b.position.z); const f = V(18.4, 0, 0).applyQuaternion(b.quaternion); this.knob.position.set(f.x, 0.6, f.z); this.ring.quaternion.copy(b.quaternion); if (this.canPlace) this.place.visible = this.bots[this.sel].on; }

  names() {
    const L = [["Lower start box", -35.5, 0, 38], ["Access ramp", -11, 3, 44.6], ["Upper warehouse", 17, 6.2, 44.8], ["Upper start box", 41.6, 6.2, 44.6], ["Loading dock", -8, 1.8, 33], ["Loading dock", -44.8, 1.8, 9.5], ["Packaging bins", 35.2, 1, 33], ["Warehouse floor", -24, 0, 22.5], ["Warehouse floor", 12, 0, 22.5], ["Drum delivery", -30, 0, 0], ["Drum delivery", 30, 0, 0], ["Shared warehouse", 0, 10.6, 0], ["Drum storage", -36, 11.6, 47.2], ["Drum storage", 47, 11.6, 16.1], ["Starting light", -24, 6.5, 48], ["Bot 1", 0, 0, 0], ["Bot 2", 0, 0, 0]];
    const h = document.createElement("div"); h.className = "names"; h.hidden = true; this.host.appendChild(h); return { h, list: L.map(([t, x, y, z]) => { const e = document.createElement("span"); e.textContent = t; h.appendChild(e); return { e, p: V(x, y, z) }; }) };
  }
  showNames(on) { this.labels.h.hidden = !on; this.dirty = true; }

  look(mode, now) {
    this.mode = mode; const t = V(0, 0, mode === "top" ? 0 : 2), dir = mode === "top" ? V(0, 1, 0.002) : V(-0.3, 0.72, 0.95).normalize(), p = this.fit(t, dir);
    if (mode === "follow" || mode === "eye") { this.dirty = true; this.snap = true; return; }
    if (now) { this.cam.position.copy(p); this.ctl.target.copy(t); this.ctl.update(); this.go = null; } else { const s = new THREE.Spherical().setFromVector3(p.clone().sub(t)); this.go = { t, s }; } this.dirty = true;
  }
  // how far back the camera must stand for the whole table to be in the picture
  fit(t, dir) {
    const c = this.cam.clone(), v = V(0, 0, 0); let lo = 60, hi = 420;
    for (let i = 0; i < 14; i++) { const d = (lo + hi) / 2; c.position.copy(t).addScaledVector(dir, d); c.lookAt(t); c.updateMatrixWorld(); let out = false; for (const x of [-49, 49]) for (const z of [-49, 50]) for (const y of [0, 8]) { v.set(x, y, z).project(c); if (Math.abs(v.x) > 0.98 || Math.abs(v.y) > 0.97) out = true; } out ? (lo = d) : (hi = d); }
    return t.clone().addScaledVector(dir, hi);
  }
  frame(m) {
    this.prev = this.cur; this.cur = { f: m.f, at: performance.now(), m }; if (this.prev) this.gap = Math.min(60, Math.max(8, (this.gap || 16) * 0.85 + (this.cur.at - this.prev.at) * 0.15));
    this.bulb.color.setHex(m.lamp && m.state === "running" ? 0xffc21a : 0xb9bfc4);
    this.bots.forEach((o, i) => { const q = m.bots[i]; if (!q) return; ["L", "R"].forEach((k, n) => o.eyes[k].material.color.setHex(q.seen[n] > 1500 ? 0x1b1d1f : 0xffffff)); if (m.state !== "ready") this.addTrail(o, q.pose); o.W = q.state === "running" ? q.wheels : [0, 0]; }); this.dirty = true;
  }
  poses(k) {
    const A = (this.prev || this.cur).f, C = this.cur.f, q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), p = V(0, 0, 0), m = new THREE.Matrix4(), one = V(1, 1, 1), none = V(0, 0, 0);
    const at = (i, P, Q) => { const o = i * 7; P.set(A[o] + (C[o] - A[o]) * k, A[o + 1] + (C[o + 1] - A[o + 1]) * k, A[o + 2] + (C[o + 2] - A[o + 2]) * k); Q.copy(q0.set(A[o + 3], A[o + 4], A[o + 5], A[o + 6])).slerp(q1.set(C[o + 3], C[o + 4], C[o + 5], C[o + 6]), k); };
    this.bots.forEach((o, i) => {
      const now = this.cur.m.bots[i]; if (!o.on || !now) return; at(3 * i, o.g.position, o.g.quaternion); o.g.updateMatrixWorld();
      if (KINDS[o.kind].hinge) { o.arms.forEach((a, n) => at(3 * i + 1 + n, a.position, a.quaternion)); if (o.mid) o.mid.position.y = o.g.worldToLocal(o.arms[0].position.clone()).y; } else { const was = (this.prev || this.cur).m.bots[i]?.calc.swing ?? now.calc.swing; this.hang(o, was + (now.calc.swing - was) * k); }
    });
    this.doors.forEach((o, i) => at(6 + i, o.position, o.quaternion)); const Q = new THREE.Quaternion();
    for (const o of this.inst || []) { o.idx.forEach((n, i) => { at(MOVING + n, p, Q); m.compose(p, Q, p.y < -12 ? none : one); o.setMatrixAt(i, m); }); o.instanceMatrix.needsUpdate = true; }
  }
  tick(now) {
    const dt = Math.min(0.05, (now - (this.lt || now)) / 1000); this.lt = now;
    if (this.cur) { const k = Math.min(1, (performance.now() - this.cur.at) / (this.gap || 16)); if (k < 1 || this.dirty || this.late) { this.poses(k); this.late = k < 1; this.dirty = true; } if (this.canPlace) this.knobs(); }
    for (const o of this.bots) o.wheels.forEach((w, i) => { if (o.W[i]) w.rotation.z -= (o.W[i] * dt) / KINDS[o.kind].wheelR; });
    if (this.go) {
      const f = 1 - Math.exp(-dt * 8), { t, s } = this.go, c = new THREE.Spherical().setFromVector3(this.cam.position.clone().sub(this.ctl.target)), d = Math.atan2(Math.sin(s.theta - c.theta), Math.cos(s.theta - c.theta));
      const near = Math.abs(d) < 0.004 && Math.abs(s.phi - c.phi) < 0.004 && Math.abs(s.radius - c.radius) < 0.4; if (near) this.go = null; const k = near ? 1 : f;
      c.theta += d * k; c.phi = Math.max(0.0005, c.phi + (s.phi - c.phi) * k); c.radius += (s.radius - c.radius) * k; this.ctl.target.lerp(t, k); this.cam.position.setFromSpherical(c).add(this.ctl.target); this.dirty = true;
    }
    if (this.mode === "follow" || this.mode === "eye") {
      const b = this.bots[this.sel].g, eye = this.mode === "eye", f = V(1, 0, 0).applyQuaternion(b.quaternion), yaw = Math.atan2(f.z, f.x); this.yaw = this.snap ? yaw : this.yaw + Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)) * (1 - Math.exp(-dt * (eye ? 30 : 3.2)));
      const c = Math.cos(this.yaw), s = Math.sin(this.yaw), base = b.position; const [from, to] = eye ? KINDS[this.bots[this.sel].kind].eye : [[-27, 17, 0], [9, 1, 0]], put = (v, p) => v.set(base.x + c * p[0] - s * p[2], base.y + p[1], base.z + s * p[0] + c * p[2]); put(this.cam.position, from); put(this.ctl.target, to); this.cam.lookAt(this.ctl.target); this.snap = false; if (this.cur) this.dirty = this.dirty || this.late;
    } else this.ctl.update();
    if (!this.dirty) return; this.dirty = false; this.placeVectors(); this.r.render(this.scene, this.cam);
    if (!this.labels.h.hidden) { const w = this.host.clientWidth, h = this.host.clientHeight, v = V(0, 0, 0), n = this.labels.list.length; this.bots.forEach((o, i) => this.labels.list[n - 2 + i].p.set(o.g.position.x, o.on ? o.g.position.y + (KINDS[o.kind].trough ? 13 : 7) : -500, o.g.position.z)); for (const l of this.labels.list) { v.copy(l.p).project(this.cam); l.e.style.transform = `translate(-50%,-50%) translate(${((v.x + 1) / 2) * w}px,${((1 - v.y) / 2) * h}px)`; l.e.hidden = v.z > 1 || l.p.y < -100; } }
  }
}
