// The robots, in inches: x forward from the drive axle, y up, z to the robot's right.
const rad = (d) => (d * Math.PI) / 180;
export const TICKS = 1500; // motor counts a second at motor(port, 100)
export const SERVO_DEG = 180 / 2047, SERVO_RAD = rad(SERVO_DEG);
const wheels = (o = {}) => ({ R: { port: 0, speed: 11.6, dir: -1, ...o.R }, L: { port: 1, speed: 11.6, dir: -1, ...o.L } });

export const KINDS = {
  drum: {
    name: "Drum robot", eye: [[1, 17, 15], [8, 0, 1]], model: "models/bot1.glb", back: -4.5, front: 6.6, tip: 8.55, half: 4.45, wheelR: 1.45, caster: [5.4, 0.6], mass: 5, com: [1.9, 2.6, 0], size: [11, 5, 8],
    solids: [
      { box: [-3.2, 6.6, 2.15, 2.4, -3.6, 3.6], mu: 0.2 }, { box: [-3.2, -2.1, 2.45, 7.3, -2.1, 2.1], mu: 0.3 }, { box: [-4.5, -3.7, 1, 2.3, -4, 4], mu: 0.3, overPoms: true }, { box: [4.9, 5.9, 0.7, 2.1, -0.8, 0.8], mu: 0.2 },
    ],
    // the trough hangs from a parallel linkage and keeps level as it swings
    link: { at: [2, 2.4], length: 7, max: rad(48) },
    trough: { x: [4.05, 6.55], y: [-7.07, -5.4], z: [-3.7, 7.1], wall: 0.05, pitch: 1.315, first: 6.32, slots: 8 },
    plate: [-0.8, 6.6, -0.15, 0.1, -1.2, 1.2], rods: [4.2, 6.4, -5.4, 1.5, 0, 3],
    cfg: { kind: "drum", on: true, start: { x: -37.4, z: 39.6, deg: 90 }, track: 8.4, ...wheels(), sensors: { R: 0, L: 1, ahead: 6.2, apart: 2.4 }, light: 2, arm: { port: 0, up: 400 }, flaps: { port: 1, open: 1500, hold: 600 }, feed: { port: 2, ticks: 900 }, eye: 3 },
  },
  claw: {
    name: "Claw robot", eye: [[5.2, 11.5, 0], [15.5, 0, 0]], model: "models/bot2.glb", back: -4, front: 7.7, tip: 12.9, half: 4, wheelR: 1.45, caster: [3.5, 0.55], mass: 4, com: [1.5, 1.8, 0], size: [12, 3.5, 7.5],
    solids: [
      { box: [-3.5, 4.6, 1.75, 3.5, -3.3, 3.3], mu: 0.2 }, { box: [4.4, 4.6, 0.45, 1.9, -2.9, 2.9], mu: 0.2 }, { box: [4.4, 7.2, 0.5, 2.2, 2.9, 3.15], mu: 0.2 }, { box: [4.4, 7.2, 0.5, 2.2, -3.15, -2.9], mu: 0.2 },
      { box: [4.3, 7.7, 2.22, 2.35, -3.1, 3.1], mu: 0.2 }, { box: [4.9, 6.4, 2.35, 4.9, -1.9, 1.9], mu: 0.2 }, { box: [-4, -3.7, 1.25, 2.2, -3.5, 3.5], mu: 0.3 },
    ],
    bar: { from: 4.6, to: 10.4, y: 0.75, r: 0.2 }, hinge: [7, 0.75, 2.9], arm: { length: 5.9, tall: 0.7, deep: 0.45 }, shut: rad(24.8), grip: 0.3,
    cfg: { kind: "claw", on: true, start: { x: -28.4, z: 42.4, deg: 90 }, track: 7.6, ...wheels(), sensors: { R: 0, L: 1, ahead: 4.1, apart: 2.4 }, light: 2, servos: { R: 1, L: 2, closedR: 300, closedL: 1700, startR: 527, startL: 1473 } },
  },
  lift: {
    name: "First claw robot", eye: [[1.5, 7.5, 0], [16, 0, 0]], back: -1.9, front: 9.15, tip: 14.2, half: 4.55, wheelR: 1.6, caster: [8.05, 0.75], mass: 4, com: [2.3, 1.7, 0], size: [11, 5, 6.4],
    solids: [{ box: [-1.9, 9.15, 1.45, 2.05, -3.2, 3.2], mu: 0.25 }, { box: [-1.9, 3.1, 2.1, 3.9, -2.6, 2.6], mu: 0.25 }],
    bar: { from: 9.15, to: 14.2, y: 1, r: 0.25 }, hinge: [9.15, 1, 3.6], arm: { length: Math.hypot(5.05, 3.6), r: 0.25 }, shut: Math.atan2(3.6, 5.05), rise: 2.25,
    cfg: { kind: "lift", on: true, start: { x: -35.5, z: 42, deg: 81 }, track: 8.4, ...wheels(), sensors: { R: 0, L: 1, ahead: 6.35, apart: 2.6 }, light: 2, servos: { R: 1, L: 2, closedR: 0, closedL: 2000 }, lift: { on: false, port: 0, down: 0, up: 1000 } },
  },
};
export const PAINT = ["#2e8b57", "#a83279"]; // the two robots in the map, the paths and the console
export const DEFAULTS = [KINDS.drum.cfg, KINDS.claw.cfg];

// where the hanging trough's top pivot is when the arm has swung forward by `a`
export const carriageAt = (K, a) => [K.link.at[0] + K.link.length * Math.sin(a), K.link.at[1] + K.link.length * Math.cos(a), 0];
