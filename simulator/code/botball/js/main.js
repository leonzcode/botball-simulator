import { View } from "./view.js?v=7";
import { PROGRAMS } from "./programs.js?v=7";
import { MATCH } from "./world.js?v=7";
import { KINDS } from "./robots.js?v=7";
import { API } from "./kipr.js?v=7";
import { Calc } from "./calc.js?v=7";
import { Plots } from "./plots.js?v=7";
import { START_BOX, setup } from "./board.js?v=7";
import { Debug } from "./debug.js?v=7";
import { Wheels } from "./wheels.js?v=7";

const $ = (id) => document.getElementById(id), all = (q, on = document) => [...on.querySelectorAll(q)];
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem("botball3_" + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem("botball3_" + k, JSON.stringify(v)); } catch {} } };
const merge = (a, b) => { const o = structuredClone(a); for (const k in b || {}) o[k] = b[k] && typeof b[k] === "object" && !Array.isArray(b[k]) ? merge(a[k] || {}, b[k]) : b[k]; return o; };
const program = (id) => PROGRAMS.find((p) => p.id === id), FIRST = ["drums", "comp"];
// the settings a program wants: its kind of robot at its starting place
const fitted = (p, on = true) => { const c = structuredClone(KINDS[p.kind].cfg); c.on = on; if (p.start) c.start = { ...p.start }; if (c.lift) c.lift.on = !!p.lift; return c; };
if (!store.get("code")) { let old = {}; try { old = JSON.parse(localStorage.getItem("botball2_code")) || {}; } catch {} store.set("code", Object.fromEntries(Object.entries(old).map(([k, v]) => ["1:" + k, v]))); }

const calc = new Calc($("calc")), plots = new Plots($("map"), $("gSpeed"), $("gEyes"));
let prog = store.get("prog", FIRST).map((id, i) => (program(id) ? id : FIRST[i])), saved = store.get("robots", []), cfg = prog.map((id, i) => { const want = fitted(program(id)); return saved[i]?.kind === want.kind ? merge(want, saved[i]) : want; });
let sel = store.get("sel", 0) ? 1 : 0, seed = store.get("setup", 7), edits = store.get("code", {}), state = "loading", hand = false, held = false, halted = false, paused = false, keys = [{}, {}], shown = null;

let view; try { view = new View($("stage")); } catch { $("state").textContent = "This browser cannot draw 3D (WebGL is off)"; throw new Error("no WebGL"); }
const worker = new Worker(new URL("./worker.js?v=7", import.meta.url), { type: "module" }), tell = (type, o = {}) => worker.postMessage({ type, ...o });
const pieces = () => { const l = setup(seed); view.pieces(l); plots.pieces(l); };
const ghost = () => { view.setup(cfg); view.ghost(cfg); plots.m = null; plots.place(cfg); };
const keep = () => store.set("robots", cfg), rnd = (v, n = 100) => Math.round(v * n) / n;

// ---- the two editors
const KEY = new Set("if else while for do switch case default break continue return sizeof typedef struct enum void int float double char bool long short unsigned signed const static true false thread".split(" "));
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const colour = (s) => s.replace(/(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|("(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)|(^[ \t]*#[^\n]*)|\b(\d[\w.]*)|([A-Za-z_]\w*)|([^A-Za-z_\d"'#/]+|[\s\S])/gm, (m, c, q, d, n, w) => (c ? `<span class="c">${esc(m)}</span>` : q ? `<span class="s">${esc(m)}</span>` : d ? `<span class="d">${esc(m)}</span>` : n ? `<span class="n">${m}</span>` : w ? (KEY.has(w) ? `<span class="k">${w}</span>` : w in API ? `<span class="f">${w}</span>` : w) : esc(m)));
class Editor {
  constructor(i) {
    const box = (this.box = document.querySelector(`.unit[data-bot="${i}"]`)), q = (s) => box.querySelector(s); this.i = i; this.at = this.bad = 0;
    Object.assign(this, { src: q("textarea"), paint: q("pre"), gutter: q(".gutter"), hiRun: q(".hi.run"), hiBad: q(".hi.bad"), pick: q("select"), note: q(".note"), on: q("input"), sort: q(".sort") });
    this.pick.innerHTML = PROGRAMS.map((p) => `<option value="${p.id}">${p.name}</option>`).join("");
    this.pick.onchange = () => { choose(i); this.open(this.pick.value, true); }; q(".undo").onclick = () => { delete edits[`${i}:${prog[i]}`]; store.set("code", edits); this.open(prog[i], true); };
    this.on.onchange = () => { cfg[i].on = this.on.checked; if (!cfg[1 - i].on) { cfg[1 - i].on = true; editors[1 - i].on.checked = true; } keep(); reset(); };
    box.addEventListener("focusin", () => choose(i)); q(".head").addEventListener("click", (e) => { if (!e.target.closest("select, button, input")) choose(i); });
    this.gutter.onclick = (e) => { const n = +e.target.dataset?.n; if (n) { choose(i); debug.toggle(n); } };
    this.src.addEventListener("input", () => { this.bad = this.at = 0; edits[`${i}:${prog[i]}`] = this.src.value; store.set("code", edits); this.repaint(); debug.load(i, [...debug.own[i].stops], this.lines().length); });
    this.src.addEventListener("scroll", () => this.follow());
    this.src.addEventListener("keydown", (e) => { if (e.key === "Tab" && !e.shiftKey) { e.preventDefault(); document.execCommand("insertText", false, "    "); } if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); } if (e.key === "Escape") this.src.blur(); });
  }
  lines() { return this.src.value.split("\n"); }
  repaint() { this.paint.innerHTML = colour(this.src.value) + "\n"; const n = this.lines().length, g = this.gutter; if (g.children.length !== n) g.innerHTML = Array.from({ length: n }, (_, i) => `<span data-n="${i + 1}">${i + 1}</span>`).join(""); this.follow(); }
  follow() { const s = this.src; this.paint.scrollTop = this.gutter.scrollTop = s.scrollTop; this.paint.scrollLeft = s.scrollLeft; for (const [el, n] of [[this.hiRun, this.at], [this.hiBad, this.bad]]) { el.hidden = !n; if (n) el.style.top = 8 + (n - 1) * 18 - s.scrollTop + "px"; } }
  reveal(n) { const s = this.src, y = (n - 1) * 18, h = s.clientHeight; if (y < s.scrollTop + 20 || y > s.scrollTop + h - 50) s.scrollTop = Math.max(0, y - h * 0.4); }
  run(n) { if (n === this.at) return; this.at = n; if (n && document.activeElement !== this.src) this.reveal(n); this.follow(); }
  fail(n) { this.bad = n; tab("code"); this.reveal(n); this.follow(); }
  open(id, move) {
    const i = this.i, p = program(id); prog[i] = id; store.set("prog", prog); this.pick.value = id; this.src.value = edits[`${i}:${id}`] ?? p.code; this.note.textContent = p.note; this.sort.textContent = KINDS[p.kind].name.toLowerCase(); this.bad = this.at = 0; this.src.scrollTop = 0; this.repaint();
    debug?.load(i, store.get("stops", {})[`${i}:${id}`] || [], this.lines().length); if (move) { cfg[i] = fitted(p, cfg[i].on); keep(); fields(); reset(); }
  }
}
const editors = [new Editor(0), new Editor(1)];

// ---- console: one line at a time, marked with the robot that printed it
const con = $("console"), part = [null, null];
function row(cls, i) { const d = document.createElement("div"); if (cls) d.className = cls; if (i >= 0) { const b = document.createElement("b"); b.className = "r" + i; b.textContent = i + 1; d.append(b); } const s = document.createElement("span"); d.append(s); con.append(d); while (con.childNodes.length > 500) con.firstChild.remove(); return s; }
function say(text, cls, i = -1) { if (i < 0) row(cls).textContent = text.replace(/\n$/, ""); else text.split(/(?<=\n)/).forEach((t) => { const s = cls ? row(cls, i) : (part[i] ||= row("", i)); s.textContent += t.replace(/\n$/, ""); if (!cls && t.endsWith("\n")) part[i] = null; }); con.scrollTop = con.scrollHeight; }

// ---- running
const busy = () => state === "running", stopped = () => paused || held;
function buttons() {
  const on = busy(), ready = state !== "loading"; for (const id of ["run", "drive", "reset"]) $(id).disabled = !ready;
  $("run").textContent = on ? "Stop" : "Run"; $("run").classList.toggle("stop", on); $("drive").disabled = !ready || on || !cfg[sel].on; $("pause").disabled = !on; $("pause").textContent = stopped() ? "Go on" : "Pause"; $("pad").hidden = !(on && hand);
  const place = ready && state === "ready"; view.setPlacing(place); $("tip").hidden = !place; const t = !!KINDS[cfg[sel].kind].trough; $("padA").firstChild.textContent = t ? "Arm down " : "Left claw "; $("padB").firstChild.textContent = t ? "Hooks in " : "Right claw "; $("padC").hidden = !t;
}
function begin(type, o) { con.textContent = ""; part[0] = part[1] = null; editors.forEach((e) => { e.bad = e.at = 0; e.follow(); }); keys = [{}, {}]; [0, 1].forEach(sendKeys); view.clearTrail(); plots.clear(); paused = held = false; tell(type, { cfg, seed, slip: debug.set.slip.on ? debug.set.slip : null, ...o }); }
const codes = () => editors.map((e, i) => (cfg[i].on ? e.src.value : null));
function start(o = {}) { if (state === "loading") return; hand = false; begin("run", { codes: codes(), ...o }); if (o.slip || debug.set.slip.on) say(`Random slip is on: run ${(o.slip || debug.set.slip).run}.`, "sys"); if (!o.slip && debug.set.slip.on) { debug.set.slip.run = (debug.set.slip.run % 4999) + 1; debug.keep(); } }
function run() { busy() ? tell("stop") : start(); }
function goOn(next) { held = paused = false; debug.free(); tell("go", { bot: sel, next }); buttons(); }
function reset() { if (state === "loading") return ghost(); view.clearTrail(); plots.clear(); hand = paused = held = false; editors.forEach((e) => e.run(0)); state = "ready"; debug.started(); wheels.zero(); tell("reset", { cfg, seed }); ghost(); buttons(); }
$("run").onclick = run; $("reset").onclick = reset; function drive() { hand = true; begin("drive", { bot: sel }); }
$("drive").onclick = () => { wheels.zero(); drive(); $("drive").blur(); };
$("pause").onclick = () => { if (held) return goOn(false); paused = !paused; tell("pause", { on: paused }); buttons(); };
$("speed").onchange = (e) => tell("speed", { speed: +e.target.value });

worker.onerror = (e) => { $("state").textContent = "The simulator could not start"; say(e.message || "The physics engine did not load.", "bad"); };
worker.onmessage = ({ data: m }) => {
  if (m.type === "ready") { state = "ready"; $("state").textContent = "Ready"; buttons(); return; }
  if (m.type === "error") { wrong(m); $("state").textContent = `Error on line ${m.line} of robot ${m.bot + 1}`; state = "ready"; buttons(); return; }
  if (m.type === "held") { choose(m.bot); held = true; editors[m.bot].run(m.line); debug.held(m); buttons(); $("state").textContent = `Robot ${m.bot + 1} stopped before line ${m.line}`; return; }
  if (m.type === "started") { state = "running"; hand = m.hand; debug.started(m.info); say(hand ? `Drive robot ${m.bot + 1} with the arrow keys or W A S D. Q and E work its ${KINDS[cfg[m.bot].kind].trough ? "arm and hooks, R lets a drum out" : "claws"}.` : "Compiled. Running.", "sys"); buttons(); return; }
  if (m.type === "ended") { editors[m.bot].run(0); if (m.line) { editors[m.bot].fail(m.line); say(`line ${m.line}: ${m.why}`, "bad", m.bot); } else if (m.why !== "Stopped") say(`${m.why && !m.why.startsWith("Time") ? m.why + ". " : ""}Program ended at ${m.t.toFixed(1)} s.`, "sys", m.bot); return; }
  if (m.type === "done") { state = "done"; paused = held = false; debug.free(); halted = m.why === "Stopped"; if (m.why) say(`${m.why}.`, "sys"); buttons(); return; }
  if (m.type !== "frame") return;
  shown = m; view.frame(m); calc.show(m, sel, cfg[sel], m.state !== "running"); plots.frame(m); debug.frame(m); m.bots.forEach((b, i) => { if (b) for (const [, t, c] of b.log) say(t, c, i); });
  const left = Math.max(0, MATCH - m.t), go = m.state === "running"; $("clock").textContent = `${Math.floor(Math.ceil(left - 1e-6) / 60)}:${String(Math.ceil(left - 1e-6) % 60).padStart(2, "0")}`; $("lamp").classList.toggle("on", go && m.lamp);
  if (state !== "loading" && !($("state").textContent.startsWith("Error") && !go) && !(held && go)) $("state").textContent = paused ? "Paused" : go ? (hand ? "Driving by hand" : "Running") : m.state === "done" ? (halted ? "Stopped" : "Finished") : "Ready";
  if (go && !hand) m.bots.forEach((b, i) => b && editors[i].run(b.state === "running" ? b.line : 0));
  $("now").innerHTML = go && !hand ? m.bots.map((b, i) => (b?.state === "running" ? `<b class="r${i}">${i + 1}</b>${esc((editors[i].lines()[b.line - 1] || "").trim().slice(0, 60))}` : "")).filter(Boolean).join(" ") : "";
  if (m.score) sheet(m.score);
};
function wrong(m) { choose(m.bot); editors[m.bot].fail(m.line); say(`line ${m.line}: error: ${m.msg}`, "bad", m.bot); }
function sheet(s) {
  $("pts").textContent = $("total").textContent = s.total;
  $("rows").innerHTML = s.rows.map((r) => `<tr class="${r.total ? "" : "nil"}"><td>${r.name}<small>${r.items.map(([n, c, p]) => `${c} ${n} at ${p}`).join(", ")}</small></td><td>${r.sub}</td><td title="${r.note}">${r.mult}</td><td>${r.total}</td></tr>`).join("");
  $("scorenote").textContent = (s.left ? "" : "No robot has left the starting box, so the match counts 0 so far. ") + "Counted from where the pieces lie, by the 2026 score sheet. Not an official score.";
}

// ---- keys, claws and the controller's buttons: they go to the chosen robot
const MAP = { ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down", ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", KeyR: "feed" };
const sendKeys = (i = sel) => tell("keys", { bot: i, keys: keys[i] });
const claw = (k) => { keys[sel][k] = !keys[sel][k]; document.querySelector(`[data-claw=${k}]`).classList.toggle("on", !!keys[sel][k]); sendKeys(); };
addEventListener("keydown", (e) => { if (!(busy() && hand) || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || e.ctrlKey || e.metaKey) return; const k = MAP[e.code], K = keys[sel]; if (k) { e.preventDefault(); if (K.wheels) { delete K.wheels; wheels.zero(); } if (!K[k]) { K[k] = true; sendKeys(); } } else if (!e.repeat && (e.code === "KeyQ" || e.code === "KeyE")) claw(e.code === "KeyQ" ? "clawL" : "clawR"); });
addEventListener("keyup", (e) => { const k = MAP[e.code]; if (k && keys[sel][k]) { keys[sel][k] = false; sendKeys(); } }); addEventListener("blur", () => { for (const k of ["up", "down", "left", "right", "feed"]) keys[sel][k] = false; sendKeys(); });
const hold = (el, k) => { const set = (v) => () => { if (!!keys[sel][k] !== v) { keys[sel][k] = v; el.classList.toggle("on", v); sendKeys(); } }; el.addEventListener("pointerdown", (e) => { el.setPointerCapture(e.pointerId); set(true)(); }); for (const t of ["pointerup", "pointercancel"]) el.addEventListener(t, set(false)); el.addEventListener("contextmenu", (e) => e.preventDefault()); };
all("[data-key]").forEach((b) => hold(b, b.dataset.key)); all("[data-btn]").forEach((b) => hold(b, "btn_" + b.dataset.btn)); all("[data-claw]").forEach((b) => (b.onclick = () => claw(b.dataset.claw)));

// ---- which robot the numbers, graphs, cameras and settings are about
function choose(i, force) {
  if (i === sel && !force) return; sel = i; store.set("sel", i); all("[data-sel]").forEach((b) => b.setAttribute("aria-pressed", +b.dataset.sel === i)); all(".unit").forEach((u) => u.classList.toggle("sel", +u.dataset.bot === i)); $("which").textContent = `robot ${i + 1}`;
  view.select(i); plots.select(i); debug.select(i); fields(); wheels.show(); calc.show(shown, i, cfg[i], true); buttons();
}
all("[data-sel]").forEach((b) => (b.onclick = () => choose(+b.dataset.sel)));
const middle = (n) => { store.set("mid", n); all("[data-mid]").forEach((b) => b.setAttribute("aria-selected", b.dataset.mid === n)); for (const t of ["calc", "debug", "wheels"]) $(t).hidden = t !== n; };
all("[data-mid]").forEach((b) => (b.onclick = () => middle(b.dataset.mid)));
const debug = new Debug({
  store, lines: () => editors[sel].lines(), gutter: () => editors[sel].gutter, job: () => ({ cfg, seed, codes: codes() }), caret: () => editors[sel].src.value.slice(0, editors[sel].src.selectionStart).split("\n").length,
  stops: (i, l) => { const s = store.get("stops", {}); s[`${i}:${prog[i]}`] = l; store.set("stops", s); tell("stops", { bot: i, lines: l }); }, mark: (m) => { plots.mark = m; plots.draw(true); }, paths: (l) => { plots.tests = l; plots.draw(true); },
  reveal: (n) => { if (!n) return; tab("code"); editors[sel].at = n; editors[sel].reveal(n); editors[sel].follow(); }, wrong,
  run: (o) => start(o), go: goOn, next: () => (busy() && !hand ? goOn(true) : start({ next: sel })),
});
const wheels = new Wheels({ cfg: () => cfg[sel], spin: () => { keep(); tell("spin", { bot: sel, L: cfg[sel].L.spin, R: cfg[sel].R.spin }); }, power: (p) => { if (!(busy() && hand)) drive(); keys[sel].wheels = [p.L, p.R]; sendKeys(); } });
middle(store.get("mid", "calc"));

// ---- camera and tabs
const seen = (m) => all("[data-view]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.view === m));
all("[data-view]").forEach((b) => (b.onclick = () => { view.look(b.dataset.view); seen(b.dataset.view); })); view.onmode = seen;
$("vectors").onclick = () => { const on = $("vectors").getAttribute("aria-pressed") !== "true"; $("vectors").setAttribute("aria-pressed", on); $("vkey").hidden = !on; view.showVectors(on); };
$("names").onclick = () => { const on = $("names").getAttribute("aria-pressed") !== "true"; $("names").setAttribute("aria-pressed", on); view.showNames(on); };
function tab(n) { all("[data-tab]").forEach((b) => b.setAttribute("aria-selected", b.dataset.tab === n)); for (const t of ["code", "robot", "score"]) $("tab-" + t).hidden = t !== n; if (n === "code") editors.forEach((e) => e.follow()); }
all("[data-tab]").forEach((b) => (b.onclick = () => tab(b.dataset.tab)));

// ---- the chosen robot's settings
const F = { mLp: ["L", "port"], mRp: ["R", "port"], mLs: ["L", "speed"], mRs: ["R", "speed"], mLd: ["L", "dir"], mRd: ["R", "dir"], track: ["track"], sLp: ["sensors", "L"], sRp: ["sensors", "R"], sA: ["sensors", "ahead"], sW: ["sensors", "apart"], lP: ["light"], vLp: ["servos", "L"], vRp: ["servos", "R"], vLc: ["servos", "closedL"], vRc: ["servos", "closedR"], liP: ["lift", "port"], aP: ["arm", "port"], aU: ["arm", "up"], fP: ["flaps", "port"], fO: ["flaps", "open"], fH: ["flaps", "hold"], eP: ["eye"], dP: ["feed", "port"], dT: ["feed", "ticks"] };
function fields() {
  const c = cfg[sel], K = KINDS[c.kind]; $("fClaws").hidden = !K.hinge; $("fDrums").hidden = !K.trough; $("liRow").hidden = !c.lift; $("kind").textContent = `Robot ${sel + 1}, the ${K.name.toLowerCase()}`; editors.forEach((e, i) => (e.on.checked = cfg[i].on));
  for (const id in F) { const [a, b] = F[id]; if (b ? c[a] : c[a] !== undefined) $(id).value = b ? c[a][b] : c[a]; }
  if (c.lift) $("liOn").checked = c.lift.on; $("stX").value = rnd(c.start.x + 48); $("stZ").value = rnd(48 - c.start.z); $("stA").value = rnd(((90 - c.start.deg + 540) % 360) - 180, 1);
  const a = (c.start.deg * Math.PI) / 180, B = START_BOX, out = [[K.front, K.half], [K.front, -K.half], [K.back, K.half], [K.back, -K.half]].some(([f, s]) => { const x = c.start.x + Math.cos(a) * f + Math.sin(a) * s, z = c.start.z - Math.sin(a) * f + Math.cos(a) * s; return x < B.x0 - 0.3 || x > B.x1 || z < B.z0 || z > B.z1 + 0.3; });
  $("boxnote").textContent = "Measured to the middle of the drive axle. 0° faces the middle of the table." + (out ? " Part of the robot is outside the lower start box, so it would not be allowed in a match." : "");
}
function changed() { keep(); wheels.show(); if (state !== "running") reset(); }
for (const id in F) $(id).addEventListener("change", () => { const el = $(id), c = cfg[sel], [a, b] = F[id], v = +el.value, lo = el.min === "" ? -1e9 : +el.min, hi = el.max === "" || el.max === undefined ? 1e9 : +el.max; if (el.value !== "" && Number.isFinite(v)) { const n = Math.min(hi, Math.max(lo, v)); b ? (c[a][b] = n) : (c[a] = n); } fields(); changed(); });
$("liOn").onchange = () => { cfg[sel].lift.on = $("liOn").checked; changed(); };
const put = (o) => { const s = { ...cfg[sel].start, ...o }; s.x = Math.max(-46, Math.min(46, s.x)); s.z = Math.max(-45, Math.min(45.9, s.z)); s.deg = ((s.deg % 360) + 360) % 360; cfg[sel].start = s; };
for (const id of ["stX", "stZ", "stA"]) $(id).addEventListener("change", () => { const v = +$(id).value; if (Number.isFinite(v)) put(id === "stX" ? { x: v - 48 } : id === "stZ" ? { z: 48 - v } : { deg: 90 - v }); fields(); changed(); });
view.onpick = (i) => choose(i); view.onplace = (o, final) => { put(o); fields(); if (final) changed(); else ghost(); };
$("shuffle").onclick = () => { seed = (seed % 9973) + 1; store.set("setup", seed); pieces(); if (state !== "running") reset(); };
$("defaults").onclick = () => { cfg[sel] = fitted(program(prog[sel]), cfg[sel].on); fields(); changed(); };

pieces(); editors.forEach((e, i) => e.open(prog[i], false)); ghost(); choose(sel, true); fields(); buttons(); view.look("table", true);
tell("init", { cfg, seed });
window.__botball = { view, plots, debug, wheels, editors, choose, get state() { return state; }, get cfg() { return cfg; }, get frame() { return shown; }, tell, run, reset, start, open: (i, id) => editors[i].open(id, true) };
