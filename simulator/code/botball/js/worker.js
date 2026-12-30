import RAPIER from "../vendor/rapier.js?v=7";
import { Sim } from "./sim.js?v=7";
import { DT } from "./world.js?v=7";
import { CError } from "./cc.js?v=7";
import { score } from "./score.js?v=7";

let sim, cfg, slip = null, stops = [[], []], sent = [0, 0], seed = 1, speed = 1, paused = false, last = 0, owed = 0, lines = [0, 0], scored = 0, coast = 0;
const send = (type, o = {}, move) => postMessage({ type, ...o }, move || []);
const slipped = (s, i) => (s ? { ...s, run: s.run * 2 + i } : null); // the two robots never slip alike
const mark = (i) => { const vm = sim?.bots[i]?.vm; if (vm) vm.stops = stops[i].length ? new Set(stops[i]) : null; };

function report() {
  const f = sim.frame(), now = performance.now(); let sc; if (now - scored > 400 || sim.state === "done") { sc = score(sim); scored = now; }
  const bots = sim.bots.map((b, i) => {
    if (!b) return null; const log = b.out.slice(lines[i]), from = sent[i]; lines[i] = b.out.length; sent[i] = Math.max(0, b.trace.list.length - 2);
    return { state: b.state, line: b.line, hand: b.hand, seen: [b.seen.L, b.seen.R], wheels: [b.wheels[0].w, b.wheels[1].w], pose: b.pose(), calc: b.calc(), log, from, rows: b.trace.rows(from) };
  });
  send("frame", { f, t: sim.t, state: sim.state, lamp: sim.lamp(), score: sc, paused, bots }, [f.buffer]);
}
function fresh() { if (sim) { sim.cfg = cfg; sim.seed = seed; } else sim = new Sim(RAPIER, cfg, seed); sim.reset(); sim.each((b) => (b.slip = slipped(slip, b.id))); sent = [0, 0]; lines = [0, 0]; owed = 0; coast = 0; report(); }

function beat() {
  const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
  const moving = sim && (sim.state === "running" || coast > 0);
  if (moving && !paused) {
    owed = Math.min(owed + dt * speed, 0.25 * speed); let n = 0; const end = now + 24;
    while (owed >= DT && (n++ & 3 || performance.now() < end)) {
      const was = sim.state, ran = sim.bots.map((b) => b?.state === "running"); sim.step();
      if (sim.held >= 0) { const vm = sim.bots[sim.held].vm; paused = true; owed = 0; report(); send("held", { bot: sim.held, line: vm.held.line, vars: vm.vars() }); break; } owed -= DT;
      sim.bots.forEach((b, i) => { if (ran[i] && b.state !== "running") { report(); send("ended", { bot: i, why: b.why, line: b.badLine, t: b.endT }); } });
      if (was === "running" && sim.state !== "running") { coast = 1.5; report(); send("done", { why: sim.why, t: sim.t }); }
      if (sim.state !== "running" && (coast -= DT) <= 0) break;
    }
    if (n) report();
  }
  setTimeout(beat, moving ? 6 : 40);
}

// one whole match as fast as it goes, for the test runs
async function test(m) {
  await RAPIER.init(); const s = new Sim(RAPIER, m.cfg, m.seed); s.each((b) => (b.slip = slipped(m.slip, b.id)));
  try { s.load(m.codes); } catch (e) { if (!(e instanceof CError)) throw e; send("error", { bot: e.bot, line: e.line, msg: e.message }); return; }
  s.run(); let told = 0; while (s.state === "running") { s.step(); if (s.t - told > 4) { told = s.t; send("going", { id: m.id, t: s.t }); } }
  for (let i = 0; i < 375; i++) s.step();
  send("tested", { id: m.id, score: score(s).total, bots: s.bots.map((b) => b && { info: b.info, rows: b.trace.rows(), path: b.trace.path, why: b.why, bad: b.badLine || 0 }) }); s.world.free();
}

onmessage = async ({ data: m }) => {
  if (m.type === "init") { cfg = m.cfg; seed = m.seed; await RAPIER.init(); last = performance.now(); fresh(); send("ready"); beat(); return; }
  if (m.type === "speed") { speed = m.speed; return; }
  if (m.type === "keys") { if (sim) sim.keys[m.bot] = m.keys; return; }
  if (m.type === "stops") { stops[m.bot] = m.lines; mark(m.bot); return; }
  if (m.type === "test") return test(m);
  if (m.type === "spin") { const b = sim?.bots[m.bot]; if (b) { b.cfg.L.spin = m.L; b.cfg.R.spin = m.R; } return; }
  if (!sim) return;
  if (m.type === "go") { if (sim.state === "running") { sim.bots[m.bot]?.vm?.go(m.next); if (sim.held >= 0 && sim.held !== m.bot) sim.bots[sim.held].vm.go(false); paused = false; last = performance.now(); } return; }
  if (m.type === "reset") { cfg = m.cfg; seed = m.seed; paused = false; fresh(); }
  if (m.type === "pause") { paused = m.on; report(); }
  if (m.type === "stop") { if (sim.state === "running") { sim.stop("Stopped"); coast = 1; report(); send("done", { why: "Stopped", t: sim.t }); } }
  if (m.type === "run" || m.type === "drive") {
    cfg = m.cfg; seed = m.seed; slip = m.slip; paused = false; fresh(); const run = m.type === "run";
    try { if (run) sim.load(m.codes); } catch (e) { if (!(e instanceof CError)) throw e; send("error", { bot: e.bot, line: e.line, msg: e.message }); return; }
    if (run) { sim.run(); mark(0); mark(1); if (m.next !== undefined && sim.bots[m.next]?.vm) sim.bots[m.next].vm.next = true; } else sim.drive(m.bot);
    last = performance.now(); send("started", { hand: !run, bot: m.bot, info: sim.bots.map((b) => b?.info) });
  }
};
