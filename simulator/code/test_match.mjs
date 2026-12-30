// Run it with:  node test_match.mjs
import RAPIER from './botball/vendor/rapier.js?v=6';
import { Sim } from './botball/js/sim.js?v=6';
import { KINDS } from './botball/js/robots.js?v=6';
import { score } from './botball/js/score.js?v=6';
import { DRUMS, COMP } from './botball/js/match.js?v=6';

await RAPIER.init();
const robots = [KINDS.drum.cfg, KINDS.claw.cfg];

for (const layout of [7, 1, 2, 3]) {
  const sim = new Sim(RAPIER, structuredClone(robots), layout);
  sim.load([DRUMS, COMP]);
  sim.run();
  while (sim.state === 'running' && sim.t < 120) sim.step();
  for (let i = 0; i < 250; i++) sim.step(); // let everything stop rolling

  const { total } = score(sim);
  const done = sim.bots.map((b) => b.endT.toFixed(1));
  console.log(`layout ${layout}: robot 1 done at ${done[0]} s, robot 2 at ${done[1]} s, ${total} points`);
}
