// The KIPR library as a program sees it, after its open source (github.com/kipr: libwallaby and Wombat-Firmware). `sim` is the simulated robot.
import { T } from "./cc.js?v=7";
import { Motor } from "./motor.js?v=7";
const { int, dbl } = T, V = T.void, S = { t: "ptr", to: T.char }, FN = { t: "ptr", to: { t: "fn", ret: V, params: [] } };
const f = (ret, ...args) => ({ ret, args });
const g = (ret, ...args) => ({ ret, args, gen: true });
export const TYPES = { thread: int, mutex: int, size_t: T.uint, time_t: int, int32_t: int, uint8_t: T.uchar, uint16_t: T.ushort, int16_t: T.short, uint32_t: T.uint };
export const API = {
  motor: f(V, int, int), motor_power: f(V, int, int), setpwm: f(int, int, int), mav: f(int, int, int), move_at_velocity: f(int, int, int),
  mrp: f(int, int, int, int), move_relative_position: f(int, int, int, int), mtp: f(int, int, int, int), move_to_position: f(int, int, int, int),
  fd: f(V, int), bk: f(V, int), off: f(V, int), freeze: f(int, int), ao: f(V), alloff: f(V), set_pid_gains: f(V, int, int, int, int, int, int, int),
  get_motor_position_counter: f(int, int), gmpc: f(int, int), clear_motor_position_counter: f(V, int), cmpc: f(V, int),
  get_motor_done: g(int, int), block_motor_done: g(V, int), bmd: g(V, int),
  enable_servos: f(V), disable_servos: f(V), enable_servo: f(V, int), disable_servo: f(V, int), set_servo_enabled: f(V, int, int), get_servo_enabled: f(int, int),
  set_servo_position: f(V, int, int), ssp: f(V, int, int), get_servo_position: f(int, int),
  analog: f(int, int), analog10: f(int, int), analog8: f(int, int), analog_et: f(int, int), analog12: f(int, int), digital: f(int, int), get_digital_value: f(int, int), set_digital_value: f(V, int, int), set_digital_output: f(V, int, int), get_digital_output: f(int, int),
  gyro_x: f(int), gyro_y: f(int), gyro_z: f(int), accel_x: f(int), accel_y: f(int), accel_z: f(int), gyro_calibrate: g(int), accel_calibrate: g(int), power_level: f(dbl), power_level_life: f(dbl),
  msleep: g(V, int), sleep: g(V, int), seconds: f(dbl), systime: f(T.uint), time: { ...f(int, S), opt: 1 },
  wait_for_light: g(V, int), wait_for_touch: g(V, int), wait_for_milliseconds: g(V, int), shut_down_in: f(V, dbl), wait_for_any_button: g(V), wait_for_side_button: g(V),
  a_button: f(int), b_button: f(int), c_button: f(int), left_button: f(int), right_button: f(int), side_button: f(int), any_button: f(int),
  a_button_clicked: f(int), b_button_clicked: f(int), c_button_clicked: f(int), push_button: f(int),
  printf: { ...f(int, S), va: true }, display_printf: { ...f(V, int, int, S), va: true }, puts: f(int, S), putchar: f(int, int), fflush: { ...f(int, int), opt: 1 }, console_clear: f(V), display_clear: f(V), beep: f(V),
  thread_create: f(int, FN), thread_start: f(V, int), thread_wait: g(V, int), thread_destroy: f(V, int), mutex_create: f(int), mutex_lock: g(V, int), mutex_trylock: f(int, int), mutex_unlock: f(V, int), mutex_destroy: f(V, int),
  exit: f(V, int), rand: f(int), srand: f(V, int), abs: f(int, int), strlen: f(int, S), strcmp: f(int, S, S),
};
for (const b of "abcxyz") { API[b + "_button"] = API[b + "_button_clicked"] = f(int); API[`wait_for_${b}_button`] = API[`wait_for_${b}_button_clicked`] = g(V); }
for (const n of "round floor ceil trunc fabs sqrt cbrt sin cos tan asin acos atan exp log log10".split(" ")) API[n] = f(dbl, dbl);
for (const n of "pow atan2 fmod fmin fmax hypot".split(" ")) API[n] = f(dbl, dbl, dbl);
API.stdout = undefined; delete API.stdout;

export class Halt extends Error { constructor(why) { super(why); this.why = why; } }

function format(fmt, args) {
  const text = (p) => { let s = ""; if (!p) return "(null)"; for (let i = p.i; p.a[i]; i++) s += String.fromCharCode(p.a[i] & 255); return s; };
  let n = 0;
  return text(fmt).replace(/%([-+ 0#]*)(\*|\d+)?(?:\.(\*|\d+))?(hh|h|ll|l|z)?([diouxXcsfFeEgGp%])/g, (m, fl, w, pr, _l, c) => {
    if (c === "%") return "%";
    if (w === "*") w = args[n++]; if (pr === "*") pr = args[n++];
    let v = args[n++], s; const p = pr === undefined ? null : +pr;
    if (c === "s") { s = typeof v === "object" ? text(v) : "(null)"; if (p !== null) s = s.slice(0, p); }
    else if (c === "c") s = String.fromCharCode(v & 255);
    else if (c === "p") s = "0x7efff" + (((v?.i ?? 0) * 4 + 256) & 4095).toString(16).padStart(3, "0");
    else {
      v = Number(v ?? 0); if (Number.isNaN(v) && !"fFeEgG".includes(c)) v = 0;
      if ("di".includes(c)) s = String(Math.trunc(Math.abs(v)));
      else if (c === "u") s = String(v < 0 ? Math.trunc(v) >>> 0 : Math.trunc(v));
      else if (c === "o") s = (v >>> 0).toString(8);
      else if ("xX".includes(c)) { s = (v >>> 0).toString(16); if (fl.includes("#") && v) s = "0x" + s; if (c === "X") s = s.toUpperCase(); }
      else if ("fF".includes(c)) s = Number.isFinite(v) ? Math.abs(v).toFixed(p ?? 6) : Number.isNaN(v) ? "nan" : "inf";
      else if ("eE".includes(c)) { s = Math.abs(v).toExponential(p ?? 6).replace(/e([+-])(\d)$/, "e$10$2"); if (c === "E") s = s.toUpperCase(); }
      else { const q = p === 0 ? 1 : p ?? 6, e = v ? Math.floor(Math.log10(Math.abs(v))) : 0; s = e < -4 || e >= q ? Math.abs(v).toExponential(q - 1).replace(/\.?0+e/, "e").replace(/e([+-])(\d)$/, "e$10$2") : String(Number(Math.abs(v).toPrecision(q))); }
      if ("di".includes(c) && p !== null) s = s.padStart(p, "0");
      const sign = v < 0 && !"uoxX".includes(c) ? "-" : fl.includes("+") ? "+" : fl.includes(" ") ? " " : "";
      if (fl.includes("0") && !fl.includes("-") && w) s = s.padStart(+w - sign.length, "0");
      s = sign + s;
    }
    return w ? (fl.includes("-") ? s.padEnd(+w) : s.padStart(+w)) : s;
  });
}

// everything the compiled program calls; time is each thread's own, in seconds
export function runtime(sim) {
  const IO = 1.5e-5, R = { cur: null, end: 0, threads: [], stopAt: Infinity, stops: null, next: false, held: null };
  const hold = (line, vars) => { R.held = { line, vars }; return true; };
  const seg = () => { throw new Halt("segmentation fault: the program read or wrote outside an array"); };
  const cost = (v) => { R.cur.now += IO; return v; };
  const lits = new Map();
  let seed = 1;
  function* until(ok) { const me = R.cur; while (!ok()) { me.now = Math.max(me.now, R.end); yield; } }
  function* rest(s) { const me = R.cur, t = me.now + Math.max(0, s) + 6e-5; while (t > R.end) { me.now = R.end; yield; if (R.end >= t) break; } me.now = Math.max(me.now, t); }
  const port = (p, n, what) => { if (p < 0 || p >= n) sim.warn(`${what} port ${p} does not exist (0 to ${n - 1})`); return p; };
  const none = new Motor(), motor = (p) => sim.motors[port(p, 4, "motor")] || none, digital = {};
  const servo = (p, on) => { if (sim.servos[port(p, 4, "servo")]) sim.servos[p].on = on; cost(); };
  const A = {
    k(ln, v) { const c = R.cur; c.ln = ln; return (R.stops !== null && R.stops.has(ln) && hold(ln, v)) || (c.now += 2e-7) >= R.end; },
    // the same for a line that is part of a list of moves: seg is the line shown for it, loop the loop it is in
    q(ln, seg, loop, v) { const c = R.cur, moved = seg !== c.seg; c.ln = ln; if (moved) { c.seg = seg; c.loop = loop; c.n++; } return ((R.stops !== null && R.stops.has(ln)) || (moved && R.next && c === R.threads[0]) ? hold(ln, v) : false) || (c.now += 2e-7) >= R.end; },
    fill(n, f) { if (n > 2e6) throw new Halt("that array is too big"); return Array.from({ length: n }, f); },
    pa: (p, n) => (p && typeof p === "object" ? { a: p.a, i: p.i + n } : seg()),
    ld: (p) => (p && typeof p === "object" && p.i in p.a ? p.a[p.i] : seg()),
    st: (p, v) => (p && typeof p === "object" && p.i in p.a ? (p.a[p.i] = v) : seg()),
    pc: (p, q) => { if (!p || !q) return (p ? 1 : 0) - (q ? 1 : 0); return typeof p === "function" ? (p === q ? 0 : 1) : p.a === q.a ? p.i - q.i : 1; },
    nz: (a, b) => { if (b === 0) throw new Halt("floating point exception: division by zero"); return a / b; },
    md: (a, b) => { if (b === 0) throw new Halt("floating point exception: remainder of a division by zero"); return a % b + 0; },
    s: (v) => { const k = v.join(); let p = lits.get(k); if (!p) lits.set(k, (p = { a: [...v, 0], i: 0 })); return p; },
    cp: (o) => structuredClone(o),
    motor: (p, v) => cost(motor(p).speed(v * 15)), mav: (p, v) => (cost(motor(p).speed(v)), 0), motor_power: (p, v) => cost(motor(p).power(v)), setpwm: (p, v) => (cost(motor(p).power(v)), -1),
    mtp: (p, v, to) => (cost(motor(p).position(v, to)), 0), mrp: (p, v, d) => { const m = motor(p); cost(m.position(v, m.count() + d)); return 0; },
    fd: (p) => A.motor(p, 100), bk: (p) => A.motor(p, -100), off: (p) => cost(motor(p).off()), freeze: (p) => (cost(motor(p).freeze()), 0),
    ao: () => { for (const m of sim.motors) m.off(); cost(); }, set_pid_gains: (p, a, b, c, x, y, z) => { Object.assign(motor(p), { kp: a / x, ki: b / y, kd: c / z }); cost(); },
    gmpc: (p) => cost(motor(p).count()), cmpc: (p) => { motor(p).pos = 0; cost(); },
    *get_motor_done(p) { yield* rest(0.002); return motor(p).done ? 1 : 0; }, *bmd(p) { do yield* rest(0.004); while (!motor(p).done); },
    enable_servos: () => cost(sim.servosOn(true)), disable_servos: () => cost(sim.servosOn(false)),
    enable_servo: (p) => servo(p, true), disable_servo: (p) => servo(p, false), set_servo_enabled: (p, e) => servo(p, !!e), get_servo_enabled: (p) => (sim.servos[p]?.on ? 1 : 0),
    set_servo_position: (p, v) => { port(p, 4, "servo"); if (v < 0 || v > 2047) sim.warn(`servo position ${v} is outside 0 to 2047, so the servo goes to 2047`); if (sim.servos[p]) sim.servos[p].goal = (v & 65535) > 2047 ? 2047 : v & 65535; cost(); },
    get_servo_position: (p) => cost(Math.round(sim.servos[p]?.goal ?? 65535)),
    analog: (p) => cost(sim.analog(port(p, 6, "analog"))), analog10: (p) => A.analog(p) >> 2, analog8: (p) => A.analog(p) >> 4, analog_et: (p) => A.analog(p), analog12: (p) => A.analog(p),
    digital: (p) => cost(sim.digital(port(p, 10, "digital"))), get_digital_value: (p) => A.digital(p), set_digital_value: (p, v) => { digital[p] = v; }, set_digital_output: (p, v) => { digital["o" + p] = v ? 1 : 0; }, get_digital_output: (p) => digital["o" + p] || 0,
    gyro_x: () => 0, gyro_y: () => 0, gyro_z: () => cost(sim.gyro()), accel_x: () => cost(sim.accel(0)), accel_y: () => cost(sim.accel(1)), accel_z: () => cost(sim.accel(2)), *gyro_calibrate() { yield* rest(0.5); return 0; }, *accel_calibrate() { yield* rest(0.5); return 0; }, power_level: () => 0.9, power_level_life: () => 0.9,
    msleep: (ms) => rest(ms / 1000), sleep: (s) => rest(s), wait_for_milliseconds: (ms) => rest(ms / 1000),
    seconds: () => R.cur.now, systime: () => Math.floor(R.cur.now * 1000), time: () => 1766000000 + Math.floor(R.cur.now),
    *wait_for_light() { sim.print("light sensor calibrated before the match\n"); do { yield* until(() => sim.lamp()); yield* rest(0.1); } while (!sim.lamp()); }, *wait_for_touch(p) { yield* until(() => sim.digital(p)); },
    shut_down_in: (s) => { if (R.stopAt < Infinity) return sim.print("Warning: shut_down_in already called once. Ignoring.\n"); R.stopAt = R.cur.now + s; R.after = s; },
    side_button: () => cost(sim.button("s")), any_button: () => cost(["a", "b", "c", "s"].some((x) => sim.button(x)) ? 1 : 0),
    
    printf: (...a) => { const s = format(a[0], a.slice(1)); R.cur.now += 3e-5; sim.print(s); return s.length; },
    display_printf: (_x, _y, ...a) => { sim.print(format(a[0], a.slice(1)) + "\n"); }, puts: (p) => { sim.print(format({ a: [37, 115, 10, 0], i: 0 }, [p])); return 0; }, putchar: (c) => { sim.print(String.fromCharCode(c & 255)); return c; },
    fflush: () => 0, console_clear: () => {}, display_clear: () => {}, beep: () => {},
    thread_create: (fn) => R.threads.push({ fn, g: null, now: 0, done: false, ln: 0, seg: 0, n: 0 }) - 1,
    thread_start: (n) => { const t = R.threads[n]; if (t?.fn) { t.now = R.cur.now; t.done = false; t.g = t.fn(); } },
    *thread_wait(n) { yield* until(() => !R.threads[n]?.g || R.threads[n].done); }, thread_destroy: (n) => { const t = R.threads[n]; if (t) { t.done = true; t.g = null; } },
    mutex_create: () => (sim.locks.push(false), sim.locks.length - 1), *mutex_lock(m) { yield* until(() => !sim.locks[m]); sim.locks[m] = true; }, mutex_trylock: (m) => (sim.locks[m] ? 0 : ((sim.locks[m] = true), 1)), mutex_unlock: (m) => { sim.locks[m] = false; }, mutex_destroy: () => {},
    exit: () => { throw new Halt(""); }, rand: () => (seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff), srand: (s) => { seed = s | 0; },
    abs: (v) => Math.abs(v), strlen: (p) => { let n = 0; while (A.ld({ a: p.a, i: p.i + n })) n++; return n; },
    strcmp: (p, q) => { for (let n = 0; ; n++) { const a = p.a[p.i + n] || 0, b = q.a[q.i + n] || 0; if (a !== b || !a) return a - b; } },
    round: (x) => Math.sign(x) * Math.round(Math.abs(x)),
  };
  for (const n of "floor ceil trunc sqrt cbrt sin cos tan asin acos atan exp log log10 pow atan2 hypot".split(" ")) A[n] = Math[n];
  for (const b of "abcxyz") { A[b + "_button"] = () => cost(sim.button(b)); A[b + "_button_clicked"] = () => sim.clicked(b); A[`wait_for_${b}_button`] = A[`wait_for_${b}_button_clicked`] = function* () { yield* until(() => sim.button(b)); }; }
  A.wait_for_any_button = function* () { yield* until(() => A.any_button()); }; A.wait_for_side_button = function* () { yield* until(() => sim.button("s")); };
  A.fabs = Math.abs; A.fmod = (a, b) => a % b; A.fmin = Math.min; A.fmax = Math.max;
  Object.assign(A, { move_at_velocity: A.mav, move_to_position: A.mtp, move_relative_position: A.mrp, alloff: A.ao, get_motor_position_counter: A.gmpc, clear_motor_position_counter: A.cmpc, block_motor_done: A.bmd, ssp: A.set_servo_position, left_button: A.a_button, right_button: A.c_button, push_button: A.side_button });

  R.A = A;
  R.go = (next) => { R.held = null; R.next = !!next; };
  R.vars = () => { const m = new Map(); for (const [name, , v, real] of [...(A.globals?.() || []), ...(R.held?.vars() || [])]) if (v !== undefined) { m.delete(name); m.set(name, [Array.isArray(v) ? v.map(Number) : Number(v), real]); } return [...m].map(([n, [v, real]]) => ({ n, v, real })); };
  R.start = (main) => { R.threads = [{ fn: main, g: main(), now: sim.t, done: false, ln: 0, seg: 0, n: 0 }]; R.stopAt = Infinity; };
  // run every thread up to time `end`; gives null while running, else why it stopped
  R.run = (end) => {
    R.end = end;
    if (end >= R.stopAt) { sim.print(`\nShutdown after ${R.after} seconds\n`); return { why: "shut_down_in() ended the program", shut: true }; }
    for (const t of R.threads) {
      if (t.done || !t.g || t.now >= end) continue;
      R.cur = t;
      try { if (t.g.next().done) t.done = true; }
      catch (e) {
        if (e instanceof Halt) return { why: e.why, line: e.why ? t.ln : 0, bad: !!e.why };
        if (e instanceof RangeError) return { why: "stack overflow: a function keeps calling itself", line: t.ln, bad: true };
        throw e;
      }
      if (t === R.threads[0] && t.done) return { why: "" };
    }
    return null;
  };
  return R;
}
