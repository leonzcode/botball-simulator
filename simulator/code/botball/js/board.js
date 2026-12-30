// Inches, from KIPR's 2026 Full Build v1.1 drawings. x: right, y: up, z: towards team A. Team B is team A turned 180 degrees.
export const DECK = 6.16, DOCK = 1.82, PIPE_Y = 0.83, PIPE_R = 0.6575, SMALL_R = 0.42, TAPE = 1.88;
export const RAMP = { x0: -22.7, x1: 0.6, z0: 36.06, z1: 48, notchX: -16.6, notchZ: 46.37 };
export const PLAT = { x0: 0.6, x1: 47.95, z0: 30, z1: 48 };
export const rampY = (x) => DECK * Math.min(1, Math.max(0, (x - RAMP.x0) / (RAMP.x1 - RAMP.x0)));

const h = TAPE / 2;
const across = (z, x0, x1, y = "floor") => ({ x0, x1, z0: z - h, z1: z + h, on: y });
const along = (x, z0, z1, y = "floor") => ({ x0: x - h, x1: x + h, z0, z1, on: y });
export const TAPES = [
  across(16.09, -46.54, 46.4), across(29, -46.54, 46.4),
  along(-0.08, 4.86, 29), along(23.93, 4.86, 29), along(-23.54, 29, 46.54),
  across(41.1, -22.6, 0.6, "ramp"), across(41.1, 0.6, 34.9, "deck"), along(34.9, 30.1, 47.9, "deck"),
];

const p = (a, b, r = PIPE_R) => ({ a, b, r });
const Y = PIPE_Y, U = 5.17;
export const PIPES = [
  p([-47.25, Y, 0], [-47.25, Y, 47.2]), p([-47.25, Y, 47.2], [47, Y, 47.2]), p([47, Y, 0], [47, Y, 47.2]),
  p([-47.25, Y, 4.2], [47, Y, 4.2]),
  p([-42.9, Y, 4.2], [-42.9, Y, 14.4]), p([-47.25, Y, 14.4], [-42.9, Y, 14.4]),
  p([-16.3, Y, 30.85], [4, Y, 30.85]), p([-16.3, Y, 30.85], [-16.3, Y, 47.2]),
  p([23.9, Y, 34.2], [23.9, Y, 47.2]),
  p([0.67, U, 30.85], [47, U, 30.85]), p([0.67, U, 47.2], [47, U, 47.2]),
  p([0.67, U, 30.85], [0.67, U, 47.2]), p([23.9, U, 30.85], [23.9, U, 47.2]), p([47, U, 30.85], [47, U, 47.2]),
  p([47, Y, 43.84], [47, U, 43.84]), p([47, Y, 34.2], [47, U, 34.2]),
  p([23.9, Y, 43.84], [23.9, U, 43.84]), p([23.9, Y, 34.2], [23.9, U, 34.2]),
  p([4, Y, 47.2], [4, U, 47.2]), p([4, Y, 30.85], [4, U, 30.85]),
];
export const RAMP_PIPES = [p([-16.3, Y, 37.4], [0.4, U - 0.1, 37.4]), p([-16.3, Y, 43.8], [0.4, U - 0.1, 43.8])];
export const SHARED_PIPES = [p([-14.7, Y, -4.2], [-14.7, Y, 4.2]), p([14.4, Y, -4.2], [14.4, Y, 4.2])];
export const FRAME_Y = 10, FRAME_Z = 2.95;
export const FRAME = [
  p([-14.7, Y, 0], [-14.7, FRAME_Y, 0], SMALL_R), p([14.4, Y, 0], [14.4, FRAME_Y, 0], SMALL_R),
  p([-14.7, FRAME_Y, -FRAME_Z], [-14.7, FRAME_Y, FRAME_Z], SMALL_R), p([14.4, FRAME_Y, -FRAME_Z], [14.4, FRAME_Y, FRAME_Z], SMALL_R),
  p([-14.7, FRAME_Y, -FRAME_Z], [14.4, FRAME_Y, -FRAME_Z], SMALL_R), p([-14.7, FRAME_Y, FRAME_Z], [14.4, FRAME_Y, FRAME_Z], SMALL_R),
];
export const POSTS = [{ x: -36.06, z: 47.2 }, { x: 47, z: 16.1 }];
export const POST_TOP = 9.56;
export const DOCKS = [
  { x0: -48, x1: -42, z0: 3.4, z1: 15.3, corner: "x1z1" },
  { x0: -17.1, x1: 0.6, z0: 30, z1: 35.9, corner: "x0z0" },
];
const T = 0.16;
// flat walls: from (x0,z0) to (x1,z1), bottom and top heights at each end
export const WALLS = [
  { n: "F1", x0: -0.05, z0: 30, x1: 47.95, z1: 30, b: 4.5, t: 10 },
  { n: "foot", x0: -0.05, z0: 30, x1: 4.95, z1: 30, b: 0, t: 4.5 },
  { n: "F2", x0: 47.95, z0: 30, x1: 47.95, z1: 48, b: 4.69, t: 8.19 },
  { n: "D1", x0: 0.6, z0: 48, x1: 47.95, z1: 48, b: 4.69, t: 8.19 },
  { n: "E3", x0: -16.65, z0: 48, x1: 0.6, z1: 48, b: 0, t: 3.75, t1: 8.19 },
  { n: "E2", x0: -16.65, z0: 36.06, x1: 0.6, z1: 36.06, b: 0, t: 3.75, t1: 8.19 },
  { n: "D3", x0: 0, z0: 30.1, x1: 0, z1: 35.9, b: 0, t: 5.3 },
];
export const WALL_T = T;
export const DOORS = [-4, 4].map((x) => ({ x, w: 8, h: 10, y: 5.7 }));
export const DOOR_Z = 3.95;
export const DISPENSERS = [{ x: -46.6, dir: 1 }, { x: 46.4, dir: -1 }];
export const START_BOX = { x0: -46.5, x1: -24.5, z0: 30, z1: 46.5 };

export const PALLET = { w: 4, h: 0.6 };
export const BIN = { w: 8.3, l: 11.2, h: 2, t: 0.2 };
export const DRUM = { r: PIPE_R, l: 2 };

export function rng(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => ((s ^= s << 13), (s ^= s >>> 17), (s ^= s << 5), (s >>> 0) / 4294967296);
}
function shuffle(a, r) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// every game piece at its place before a match; seed picks what the judges randomise
export function setup(seed = 1) {
  const r = rng(seed + 11), out = [];
  const big = r() < 0.5 ? ["green", "red"] : ["red", "green"];
  const s1 = shuffle(["red", "green", "yellow"], r), s2 = shuffle(["red", "green", "yellow"], r);
  for (const side of [1, -1]) {
    const add = (type, color, x, y, z) => out.push({ type, color, x: x * side, y, z: z * side, ry: side < 0 ? Math.PI : 0, side });
    for (const x of [-17.4, -11.9]) add("cube", "red", x, 1, 5.9);
    for (const x of [11.7, 17.1]) add("cube", "green", x, 1, 5.9);
    add("crate", big[0], -0.08, 2, 6.9);
    add("pallet", "", 2.7, DECK + 0.3, 33.05);
    add("crate", big[1], 2.7, DECK + 2.6, 33.05);
    add("pallet", "", -20.55, 0.3, 32); add("pallet", "", -20.55, 0.9, 32);
    add("cube", "yellow", -20.55, 2.2, 32); add("cube", "yellow", -20.55, 4.2, 32);
    add("pallet", "", -15.05, DOCK + 0.3, 32.05);
    s1.forEach((c, i) => add("cube", c, -36.06, 1 + 2 * i, 45.35));
    s2.forEach((c, i) => add("cube", c, 45.1, 1 + 2 * i, 16.1));
    add("cone", "", -0.08, 0, 16.09); add("cone", "", 23.93, 0, 16.09);
    for (let i = 0; i < 6; i++) {
      add("pom", "blue", -40.54 + 6 * i, 1, 16.09);
      add("pom", "orange", -40.54 + 6 * i, 1, 29);
      add("pom", "blue", 34.9 - 6 * i, DECK + 1, 40.05);
      add("pom", "orange", 34.9 - 6 * i, DECK + 1, 42.1);
    }
    add("bin", "", 28.8, 0, 35.6); add("bin", "", 41.6, 0, 35.6);
  }
  for (const x of [-10.95, 10.65]) out.push({ type: "crate", color: "brown", x, y: 2, z: 0, ry: 0, side: 0 });
  out.push({ type: "botguy", color: "red", x: 0, y: 0, z: 0, ry: 0, side: 0 });
  DISPENSERS.forEach((d, side) => {
    shuffle(["pink", "pink", "pink", "pink", "blue", "blue", "blue", "blue"], r)
      .forEach((c, i) => out.push({ type: "drum", color: c, x: d.x, y: -20 - i * 2, z: 0, ry: 0, side: 0, from: side, n: i }));
  });
  return out;
}

// what a line sensor sees looking straight down from (x, y, z): how far the surface is and whether it is tape
export function lookDown(x, y, z) {
  let best = null;
  for (const s of [1, -1]) {
    const X = x * s, Z = z * s;
    let on = "floor", top = 0;
    if (X >= PLAT.x0 && X <= PLAT.x1 && Z >= PLAT.z0 && Z <= PLAT.z1 && y > DECK - 0.4) { on = "deck"; top = DECK; }
    else if (X >= RAMP.x0 && X < RAMP.x1 && Z >= RAMP.z0 && Z <= RAMP.z1 && y > rampY(X) - 0.4 && (X > RAMP.notchX || Z < RAMP.notchZ)) { on = "ramp"; top = rampY(X); }
    else if (DOCKS.some((d) => X >= d.x0 && X <= d.x1 && Z >= d.z0 && Z <= d.z1) && y > DOCK - 0.4) { on = "dock"; top = DOCK; }
    const black = TAPES.some((t) => t.on === on && X >= t.x0 && X <= t.x1 && Z >= t.z0 && Z <= t.z1);
    if (!best || top > best.top || (black && top === best.top)) best = { top, black };
  }
  return best;
}
