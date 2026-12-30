// The Debug panel: every line's predicted move beside the simulated one, and how far apart repeated runs end.
import { SLIP } from "./trace.js?v=7";
import { sized } from "./plots.js?v=7";

const $ = (id) => document.getElementById(id), GREEN = "#2e8b57", FONT = "10.5px ui-monospace, Consolas, monospace";
const f = (v, d = 1) => { const s = Math.abs(v) < 0.5 * 10 ** -d ? (0).toFixed(d) : v.toFixed(d); return s.replace("-", "−"); }, esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const wrap = (d) => d - 360 * Math.round(d / 360), and = (l) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} and ${l.at(-1)}`);
const SOLID = /pipe|dock|wall|post|dispenser|door|box|other robot/;
const START = { slip: { ...SLIP }, from: {}, limit: { in: 0.5, deg: 2 }, runs: 10 };

export const moved = (r) => Math.abs(r.pd) > 0.1 || Math.abs(r.pa) > 0.5 || Math.abs(r.sd) > 0.1 || Math.abs(r.sa) > 0.5 || r.off > 0.1;

// lines up each test run with the run that had no random slip, by the line and how often it has run
export function compare(base, runs) {
  const keyed = (rows) => { const n = {}, m = new Map(); for (const r of rows) if (r.t1 - r.t0 >= 0.02) { n[r.ln] = (n[r.ln] || 0) + 1; m.set(`${r.ln}#${n[r.ln]}`, r); } return m; };
  const B = keyed(base.rows), all = runs.map((r) => keyed(r.rows)), out = new Map(), mid = (l) => l[Math.floor((l.length - 1) / 2)];
  for (const [k, b] of B) {
    const at = all.map((m) => m.get(k)).filter(Boolean); if (!at.length) continue;
    const d = at.map((r) => Math.hypot(r.p[0] - b.p[0], r.p[1] - b.p[1])).sort((x, y) => x - y), a = at.map((r) => Math.abs(((r.p[2] - b.p[2]) * 180) / Math.PI)).map((v) => Math.abs(wrap(v))).sort((x, y) => x - y);
    out.set(b.i, { mid: mid(d), worst: d.at(-1), midA: mid(a), worstA: a.at(-1), n: at.length });
  }
  return out;
}
// the part of the loss that is there in every run, so the code can allow for it
export function bias(runs) {
  const dist = [], turn = [], mid = (l) => (l.length < 4 ? 0 : l.sort((a, b) => a - b)[Math.floor(l.length / 2)]);
  for (const t of runs) for (const r of t.rows) { if (r.hit.some((h) => SOLID.test(h))) continue; if (Math.abs(r.pd) > 2 && Math.abs(r.pa) < 10) dist.push(r.pd / r.sd); if (Math.abs(r.pa) > 10 && Math.abs(r.pd) < 2) turn.push(r.pa / r.sa); }
  return { dist: mid(dist), turn: mid(turn) };
}

export class Debug {
  constructor(app) {
    this.app = app; const s = app.store.get("debug", {}); this.set = { ...structuredClone(START), ...s, slip: { ...START.slip, ...s.slip }, limit: { ...START.limit, ...s.limit } };
    this.bot = 0; this.own = [0, 1].map(() => ({ rows: [], info: new Map(), stops: new Set(), tests: null, pick: -1, last: null })); this.els = []; this.pool = []; this.hover = null; this.at = 0;
    $("dNext").onclick = () => this.next(); $("dGo").onclick = () => app.go(false); $("dTest").onclick = () => (this.pool.length ? this.cancel("Tests stopped.") : this.test());
    $("dList").onclick = (e) => { const b = e.target.closest("button"); if (b) this.choose(+b.dataset.i); }; $("dRuns").onclick = (e) => { const b = e.target.closest("[data-run]"); if (b) this.watch(+b.dataset.run); };
    $("dFix").onclick = (e) => { const b = e.target.closest("[data-i]"); if (b) this.choose(+b.dataset.i); };
    const c = $("dChart"); c.onpointermove = (e) => { this.hover = e.offsetX; this.chart(); }; c.onpointerleave = () => { this.hover = null; this.chart(); }; c.onclick = () => { if (this.near) this.choose(this.near.i); }; new ResizeObserver(() => this.chart()).observe(c);
    addEventListener("keydown", (e) => { if (e.code === "F9") { e.preventDefault(); this.toggle(app.caret()); } if (e.code === "F10") { e.preventDefault(); this.next(); } });
    this.fields(); this.draw();
  }
  keep() { this.app.store.set("debug", this.set); }
  // the panel shows one robot at a time
  select(i) { this.bot = i; this.els.forEach((e) => e.remove()); this.els = []; this.free(); this.pick = -1; this.app.mark(null); this.app.paths(this.tests?.runs?.map((r) => r.path) || []); this.watchers(); this.draw(); }

  // ---- settings
  fields() {
    const s = this.set, pair = { dist: "sD", turn: "sT", curve: "sC" };
    $("slipOn").checked = s.slip.on; $("slipOn").onchange = () => { s.slip.on = $("slipOn").checked; this.keep(); this.said(); };
    for (const k in pair) [0, 1].forEach((i) => { const el = $(pair[k] + i); el.value = s.slip[k][i]; el.onchange = () => { const v = +el.value; if (el.value !== "" && Number.isFinite(v)) { s.slip[k][i] = Math.max(-50, Math.min(50, v)); if (s.slip[k][0] > s.slip[k][1]) s.slip[k][1 - i] = s.slip[k][i]; delete s.from[k]; this.keep(); } this.fields(); }; });
    for (const [id, o, k, lo, hi] of [["limIn", s.limit, "in", 0.05, 20], ["limDeg", s.limit, "deg", 0.1, 90], ["runsN", s, "runs", 2, 40]]) { $(id).value = o[k]; $(id).onchange = () => { const v = +$(id).value; if ($(id).value !== "" && Number.isFinite(v)) o[k] = Math.max(lo, Math.min(hi, k === "runs" ? Math.round(v) : v)); this.keep(); this.fields(); this.draw(); }; }
    $("dTest").textContent = this.pool.length ? "Stop tests" : `Test ${s.runs} runs`;
    const kind = $("meKind"), ask = () => { $("meAskU").textContent = kind.value === "turn" ? "°" : "in"; $("meGot").placeholder = { dist: "47.2, 47.6, 46.9", turn: "87.5, 88.2, 89", curve: "1.5, −0.5, 2 (° off straight)" }[kind.value]; $("meAsk").value = { dist: 48, turn: 90, curve: 48 }[kind.value]; }; kind.onchange = ask; if (!$("meAsk").value) ask();
    $("meUse").onclick = () => {
      const k = kind.value, asked = Math.abs(+$("meAsk").value), got = $("meGot").value.replace(/−/g, "-").split(/[^-\d.]+/).filter((v) => v !== "").map(Number).filter(Number.isFinite);
      if (!asked || got.length < 2) { $("meSay").textContent = "Type how far you asked for, and at least two results."; return; }
      const v = got.map((g) => (k === "curve" ? (g / asked) * 12 : ((Math.abs(g) - asked) / asked) * 100)), r = [Math.min(...v), Math.max(...v)].map((x) => Math.round(x * 100) / 100);
      if (Math.max(...r.map(Math.abs)) > 50) { $("meSay").textContent = "Those results are more than half off what you asked for. Check the units."; return; }
      s.slip[k] = r; s.from[k] = got.length; this.keep(); this.fields(); $("meSay").textContent = `Set from ${got.length} results: ${f(r[0], 2)} to ${f(r[1], 2)} ${k === "curve" ? "° per foot" : "%"}.`;
    };
    this.said();
  }
  said() {
    const s = this.set, n = ["dist", "turn", "curve"].filter((k) => s.from[k]), name = { dist: "distance", turn: "turns", curve: "curve" };
    $("slipState").textContent = s.slip.on ? "on" : "off"; $("slipNote").textContent = n.length === 3 ? "All three ranges come from your measurements." : `${n.length ? `Measured: ${and(n.map((k) => name[k]))}. The rest are` : "These are"} placeholders until you measure the real robot.`;
  }

  // ---- stops
  toggle(n) { if (!n) return; this.stops.has(n) ? this.stops.delete(n) : this.stops.add(n); this.app.stops(this.bot, [...this.stops]); this.marks(); }
  load(i, stops, lines) { this.own[i].stops = new Set(stops.filter((n) => n <= lines)); this.app.stops(i, [...this.own[i].stops]); this.clear(); }
  next() { this.app.next(); }
  held(m) {
    const p = this.last, x = p?.pose, o = p?.calc.odo, deg = (a) => f((((a * 180) / Math.PI) % 360 + 360) % 360), line = (this.app.lines()[m.line - 1] || "").trim();
    $("dHeld").hidden = false; $("dGo").hidden = false; $("dHeld").innerHTML = `<p>Stopped before line ${m.line}: <code>${esc(line)}</code></p>` + (x ? `<table><tr><th></th><th>x</th><th>y</th><th>heading</th></tr><tr><td>Predicted</td><td>${f(o.x + 48)}</td><td>${f(48 - o.z)}</td><td>${deg(o.a)}°</td></tr><tr><td>Simulated</td><td>${f(x.x + 48)}</td><td>${f(48 - x.z)}</td><td>${deg(x.a)}°</td></tr></table>` : "") + (m.vars.length ? `<table>${m.vars.slice(-24).map((v) => `<tr><td>${esc(v.n)}</td><td>${Array.isArray(v.v) ? v.v.map((q) => +q.toFixed(3)).join(", ") : v.real ? String(+v.v.toFixed(3)).replace("-", "−") : String(v.v).replace("-", "−")}</td></tr>`).join("")}</table>` : "");
  }
  free() { $("dHeld").hidden = true; $("dGo").hidden = true; }

  // ---- the run being watched
  started(info) { this.own.forEach((o, i) => { if (info?.[i]) o.info = info[i]; o.rows = []; o.pick = -1; }); this.els.forEach((e) => e.remove()); this.els = []; this.free(); this.draw(); }
  clear() { this.cancel(); this.own.forEach((o) => { o.tests = null; o.rows = []; o.pick = -1; }); this.els.forEach((e) => e.remove()); this.els = []; this.free(); $("dRuns").textContent = ""; this.app.mark(null); this.app.paths([]); this.draw(); }
  frame(m) {
    m.bots.forEach((q, i) => { const o = this.own[i]; o.last = q; if (q && (q.rows.length || o.rows.length !== q.from)) { o.rows.length = Math.min(o.rows.length, q.from); o.rows.push(...q.rows); } });
    const now = performance.now(); if (m.state !== "running" || now - this.at > 200) { this.at = now; this.draw(); }
  }

  why(r) {
    const solid = r.hit.filter((h) => SOLID.test(h)), loose = r.hit.filter((h) => !SOLID.test(h)), out = [], big = this.over(r);
    if (solid.length) out.push(`touched ${and(solid.slice(0, 2))}`); if (Math.abs(r.pitch) > 3) out.push(`on a ${f(Math.abs(r.pitch), 0)}° slope`); if (loose.length && (big || solid.length)) out.push(`pushed ${and(loose.slice(0, 2))}`);
    if (r.k.some(Boolean)) out.push(`random slip ${f(r.k[0] * 100)}% distance, ${f(r.k[1] * 100)}% turn`); if (big && Math.max(...r.slip.map(Math.abs)) > 0.05) out.push(`wheels slipped ${f(r.slip[0], 2)} / ${f(r.slip[1], 2)} in, left / right`);
    const s = out.join("; "); return s ? s[0].toUpperCase() + s.slice(1) : "";
  }
  over(r) { return Math.max(r.off / this.set.limit.in, Math.abs(r.offA) / this.set.limit.deg) >= 1; }
  spreadOver(s) { return s && Math.max(s.worst / this.set.limit.in, s.worstA / this.set.limit.deg) >= 1; }

  draw() {
    const src = this.app.lines(), T = this.tests, rows = this.rows.length ? this.rows : T?.base?.rows || [], own = rows === T?.base?.rows; this.shown = rows; let quiet = 0;
    rows.forEach((r, i) => {
      let e = this.els[i]; if (!e) { e = this.els[i] = document.createElement("button"); e.dataset.i = i; $("dList").append(e); }
      const go = moved(r); e.hidden = !go; if (!go) { quiet++; return; } const s = this.near2(r, i, own), code = r.ln ? (src[r.ln - 1] || "").trim() : "Driving by hand", why = this.why(r);
      const h = `<b>${r.ln || ""}</b><code>${esc(code)}</code><span>${this.info.get(r.ln)?.sensor ? "sensor" : ""}</span><i>${f(r.pd)} in, ${f(r.pa)}°</i><i>${f(r.sd)} in, ${f(r.sa)}°</i><i class="${this.over(r) ? "bad" : ""}">${f(r.off, 2)} in, ${f(Math.abs(r.offA))}°</i>${why ? `<small>${esc(why)}</small>` : ""}${s ? `<small class="${this.spreadOver(s) ? "bad" : ""}">Test runs end within ${f(s.worst)} in, ${f(s.worstA)}°</small>` : ""}`;
      if (e.was !== h) { e.innerHTML = h; e.was = h; } e.setAttribute("aria-pressed", i === this.pick); e.classList.toggle("over", this.over(r));
    });
    while (this.els.length > rows.length) this.els.pop().remove();
    $("dEmpty").hidden = rows.some(moved); $("dHead").hidden = !rows.some(moved); $("dQuiet").textContent = quiet && rows.some(moved) ? `${quiet} line${quiet > 1 ? "s" : ""} with no movement left out.` : "";
    this.fix(); this.marks(); this.chart();
  }
  // the test runs' spread for a row of the run being watched
  near2(r, i, own) { const T = this.tests; if (!T?.spread) return null; if (own) return T.spread.get(i); const n = this.shown.slice(0, i + 1).filter((q) => q.ln === r.ln && q.t1 - q.t0 >= 0.02).length; const b = T.base.rows.filter((q) => q.ln === r.ln && q.t1 - q.t0 >= 0.02)[n - 1]; return b && T.spread.get(b.i); }

  // ---- what to change, worst first
  fix() {
    const out = [], src = this.app.lines(), T = this.tests, code = (n) => `<code>${esc((src[n - 1] || "").trim().replace(/;$/, "").slice(0, 34))}</code>`, at = (r) => `<button data-i="${r.i}">Line ${r.ln}</button>`, real = this.shown.filter((r) => r.ln && moved(r));
    if (T?.spread && T.runs.length > 1) {
      const go = T.base.rows.filter((r) => moved(r) && T.spread.has(r.i)), S = (r) => T.spread.get(r.i), here = (r) => at({ i: Math.max(0, this.shown.findIndex((q) => q.ln === r.ln && Math.abs(q.t0 - r.t0) < 3)), ln: r.ln }), told = new Set(); let out0 = false, check = null, grow = 0, most = null;
      go.forEach((r, i) => {
        const s = S(r), sensor = this.info.get(r.ln)?.sensor, past = this.spreadOver(s), next = go[i + 1], up = s.worst - (i ? S(go[i - 1]).worst : 0); if (up > grow) { grow = up; most = [r, i ? S(go[i - 1]).worst : 0, s.worst]; }
        if (past && !out0 && told.size < 2 && !(next && !this.spreadOver(S(next)))) { told.add(r.ln); out.push(`${here(r)} ${code(r.ln)} is where the runs drift past your limit: up to ${f(s.worst)} in and ${f(s.worstA)}° apart. ${sensor ? "It reads a sensor, but the runs still drift. End it on a black line or at a wall, not after a distance or a time." : `${check ? `The last line that read a sensor was ${check}.` : "No line has read a sensor yet."} Line up on a black line or a wall before it.`}`); }
        out0 = past; if (sensor) check = r.ln;
      });
      if (most && grow > this.set.limit.in && !told.has(most[0].ln)) out.push(`${here(most[0])} ${code(most[0].ln)} adds the most: the runs go from ${f(most[1])} in to ${f(most[2])} in apart.`);
      const b = bias(T.runs), say = []; if (b.dist && Math.abs(b.dist - 1) > 0.002) say.push(`multiply distances by ${b.dist.toFixed(3)}`); if (b.turn && Math.abs(b.turn - 1) > 0.002) say.push(`multiply turns by ${b.turn.toFixed(3)}`); if (say.length) out.push(`Every run is off by about the same share. To cancel it, ${and(say)}. What is left is random, and only a sensor or a wall can fix that.`);
      if (!out.length) out.push("All the test runs stay inside your limit.");
    }
    const bad = real.filter((r) => this.over(r)).sort((a, b) => b.off / this.set.limit.in + Math.abs(b.offA) / this.set.limit.deg - a.off / this.set.limit.in - Math.abs(a.offA) / this.set.limit.deg), had = new Set();
    for (const r of bad) { if (had.has(r.ln) || had.size > 2) continue; had.add(r.ln); const solid = r.hit.filter((h) => SOLID.test(h)), turn = Math.abs(r.offA) / this.set.limit.deg > r.off / this.set.limit.in, what = turn ? `the wheels say ${f(r.pa)}°, the robot turned ${f(r.sa)}°` : `the wheels say ${f(r.pd)} in, the robot went ${f(r.sd)} in`;
      out.push(`${at(r)} ${code(r.ln)}: ${what}. ` + (solid.length ? `It touched ${and(solid.slice(0, 2))}. Leave more room, or stop as it touches.` : Math.abs(r.pitch) > 3 ? "The wheels count the slope, not the floor under it. Stop on a line instead of a distance." : r.k.some(Boolean) ? "This is the random slip. Check with a sensor after it." : r.hit.length ? `It was pushing ${and(r.hit.slice(0, 2))}. Go slower, or clear them first.` : "The wheels lost grip. Speed up in smaller steps.")); }
    $("dFixBox").hidden = !out.length; const h = out.map((t) => `<li>${t}</li>`).join(""); if ($("dFix").was !== h) { $("dFix").innerHTML = h; $("dFix").was = h; }
  }

  marks() {
    const m = new Map(); this.shown?.forEach((r, i) => { if (!r.ln || !moved(r)) return; const s = this.near2(r, i, this.shown === this.tests?.base?.rows); if (this.over(r) || this.spreadOver(s)) m.set(r.ln, `This line ${this.over(r) ? `is off by ${f(r.off, 2)} in and ${f(Math.abs(r.offA))}°` : `ends up to ${f(s.worst)} in apart between runs`}`); });
    for (const e of this.app.gutter().children) { const n = +e.dataset.n; e.className = (this.stops.has(n) ? "stop " : "") + (m.has(n) ? "off" : ""); e.title = m.get(n) || (this.stops.has(n) ? "Stops here" : ""); }
  }
  choose(i) { const r = this.shown[i]; if (!r) return; this.pick = this.pick === i ? -1 : i; this.els.forEach((e, j) => e.setAttribute("aria-pressed", j === this.pick)); if (this.pick < 0) return this.app.mark(null); this.els[i].scrollIntoView({ block: "nearest" }); this.app.mark({ p: r.p, o: r.o, from: i ? this.shown[i - 1].p : null }); this.app.reveal(r.ln); }

  // ---- the same program again and again, each time with other random slip
  test() {
    const base = this.app.job(), n = this.set.runs, jobs = [{ id: 0, slip: null }, ...Array.from({ length: n }, (_, i) => ({ id: i + 1, slip: { ...this.set.slip, on: true, run: i + 1 } }))], got = [], size = Math.min(6, n + 1, Math.max(1, (navigator.hardwareConcurrency || 4) - 2)), far = new Map();
    this.own.forEach((o) => (o.tests = null)); $("dRuns").textContent = ""; this.app.paths([]); const tell = () => { let t = got.length; far.forEach((v) => (t += v)); $("dSay").textContent = `Testing: ${got.length} of ${n + 1} runs done.${got.length > 2 && this.tests ? " Results so far are below." : ""}`; $("dBar").hidden = false; $("dBar").value = t / (n + 1); };
    const hand = (w) => { const j = jobs.shift(); if (!j) return w.terminate(); w.job = j.id; w.postMessage({ type: "test", ...base, ...j }); };
    for (let i = 0; i < size; i++) {
      const w = new Worker(new URL("./worker.js?v=7", import.meta.url), { type: "module" }); this.pool.push(w);
      w.onerror = () => this.cancel("The tests could not start.");
      w.onmessage = ({ data: m }) => {
        if (m.type === "error") { this.cancel(""); this.app.wrong(m); return; } if (m.type === "going") { far.set(m.id, Math.min(0.95, m.t / 120)); return tell(); } if (m.type !== "tested") return;
        far.delete(m.id); got.push(m); if (got.length > n) { this.cancel(); return this.done(got, true); } if (got.length > 2) this.done(got); tell(); hand(w);
      };
      hand(w);
    }
    tell(); this.fields();
  }
  cancel(say = "") { this.pool.forEach((w) => w.terminate()); this.pool = []; $("dBar").hidden = true; $("dSay").textContent = say; $("dTest").textContent = `Test ${this.set.runs} runs`; }
  done(got, all) {
    const base = got.find((m) => m.id === 0), runs = got.filter((m) => m.id).sort((a, b) => a.id - b.id); if (!base || runs.length < 2) return;
    this.own.forEach((o, i) => { if (!base.bots[i]) return; const B = base.bots[i], R = runs.map((r) => ({ ...r.bots[i], id: r.id, score: r.score })); o.info = B.info; o.tests = { base: B, runs: R, spread: compare(B, R) }; });
    const s = runs.map((r) => r.score), avg = s.reduce((a, b) => a + b, 0) / s.length; if (all) $("dSay").textContent = `${base.score} points with no random slip. With it: ${Math.min(...s)} to ${Math.max(...s)}, ${f(avg, 0)} on average.`;
    this.watchers(); this.app.paths(this.tests?.runs.map((r) => r.path) || []); this.draw();
  }
  watchers() { const T = this.tests; $("dRuns").innerHTML = T ? `<span>Watch run</span>${T.runs.map((r) => `<button data-run="${r.id}" title="${r.score} points${r.bad ? `, stopped on line ${r.bad}` : ""}">${r.id}</button>`).join("")}` : ""; }
  watch(run) { this.app.run({ slip: { ...this.set.slip, on: true, run } }); }

  chart() {
    const T = this.tests, c = $("dChart"); $("dChartBox").hidden = !T?.spread; if (!T?.spread) return; const [g, w, h] = sized(c); if (!w || !h) return;
    const pts = T.base.rows.filter((r) => moved(r) && T.spread.has(r.i)).map((r) => ({ r, s: T.spread.get(r.i) })); if (!pts.length) return;
    const lim = this.set.limit.in, top = Math.max(lim * 1.5, ...pts.map((p) => p.s.worst)) * 1.08, l = 30, b = 16, X = (i) => l + ((i + 0.5) / pts.length) * (w - l - 4), Y = (v) => 4 + (1 - v / top) * (h - b - 6), step = [0.5, 1, 2, 5, 10, 20, 50].find((q) => top / q <= 4) || 100;
    g.font = FONT; g.lineWidth = 1; g.textAlign = "right"; g.textBaseline = "middle"; for (let v = 0; v <= top; v += step) { g.strokeStyle = "#e6eaed"; g.beginPath(); g.moveTo(l, Y(v)); g.lineTo(w - 4, Y(v)); g.stroke(); g.fillStyle = "#6b7075"; g.fillText(String(v), l - 5, Y(v)); }
    const run = (k) => pts.forEach((p, i) => (i ? g.lineTo(X(i), Y(p.s[k])) : g.moveTo(X(i), Y(p.s[k])))); g.beginPath(); run("worst"); g.lineTo(X(pts.length - 1), Y(0)); g.lineTo(X(0), Y(0)); g.fillStyle = GREEN + "33"; g.fill(); g.beginPath(); run("mid"); g.strokeStyle = GREEN; g.lineWidth = 2; g.stroke();
    g.strokeStyle = "#1b1d1f"; g.lineWidth = 1; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(l, Y(lim)); g.lineTo(w - 4, Y(lim)); g.stroke(); g.setLineDash([]);
    g.textAlign = "center"; g.textBaseline = "alphabetic"; g.fillStyle = "#6b7075"; let end = -99; pts.forEach((p, i) => { if (X(i) - end > 27) { g.fillText(p.r.ln, X(i), h - 2); end = X(i); } if (this.info.get(p.r.ln)?.sensor) { g.beginPath(); g.moveTo(X(i), Y(0) + 1); g.lineTo(X(i) - 3, Y(0) + 5); g.lineTo(X(i) + 3, Y(0) + 5); g.fill(); } });
    this.near = null; if (this.hover === null) return; const i = Math.max(0, Math.min(pts.length - 1, Math.floor(((this.hover - l) / (w - l - 4)) * pts.length))), p = pts[i], src = (this.app.lines()[p.r.ln - 1] || "").trim().slice(0, 26), t = [`${p.r.ln}  ${src}`, `half within ${f(p.s.mid)} in, worst ${f(p.s.worst)} in, ${f(p.s.worstA)}°`]; this.near = { i: Math.max(0, this.shown.findIndex((q) => q.ln === p.r.ln && Math.abs(q.t0 - p.r.t0) < 3)) };
    g.strokeStyle = "#8a9096"; g.beginPath(); g.moveTo(X(i), 2); g.lineTo(X(i), h - b); g.stroke(); const tw = Math.max(...t.map((q) => g.measureText(q).width)) + 10, tx = Math.min(w - tw - 2, Math.max(2, X(i) - tw / 2)); g.fillStyle = "#1b1d1f"; g.fillRect(tx, 2, tw, 31); g.fillStyle = "#fff"; g.textAlign = "left"; g.textBaseline = "middle"; t.forEach((q, j) => g.fillText(q, tx + 5, 11 + j * 14));
  }
}
for (const k of ["rows", "info", "stops", "tests", "pick", "last"]) Object.defineProperty(Debug.prototype, k, { get() { return this.own[this.bot][k]; }, set(v) { this.own[this.bot][k] = v; } });
