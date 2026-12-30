// What every part of the simulation shares.
export const DT = 1 / 250, MATCH = 120, G = 386.1, MU = 0.95;
export const GROUP = { WORLD: 1, PIECE: 2, BOT1: 4, DOOR: 8, POM: 16, BOT2: 32, POST: 64 };
export const groups = (member, filter) => ((member << 16) | filter) >>> 0;
export const mul = (q, v) => {
  const [x, y, z] = v, tx = 2 * (q.y * z - q.z * y), ty = 2 * (q.z * x - q.x * z), tz = 2 * (q.x * y - q.y * x);
  return [x + q.w * tx + q.y * tz - q.z * ty, y + q.w * ty + q.z * tx - q.x * tz, z + q.w * tz + q.x * ty - q.y * tx];
};
export const yaw = (a) => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) });
export const headingOf = (q) => { const f = mul(q, [1, 0, 0]); return Math.atan2(-f[2], f[0]); };
export const along = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
