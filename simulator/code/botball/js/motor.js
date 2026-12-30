// One motor port as the controller's own firmware runs it: 250 passes a second, speed read from the
// motor's back EMF, motor(p, v) and mav() held by a PID loop (2, 0.2, 0.001), motor_power() straight through.
import { TICKS } from "./robots.js?v=7";
export const FREE = 1750; // counts a second at full battery with nothing to push
export const TAU = 0.045, RUB = 0.08; // seconds to get up to speed, and the gears' friction as a share of the stall torque
export const STALL = 3.7; // pounds of push at the wheel's edge with the motor held still
const clamp = (v, m) => Math.max(-m, Math.min(m, v));

export class Motor {
  constructor() { Object.assign(this, { mode: 0, goal: 0, to: 0, done: true, duty: 0, bridge: "off", w: 0, filt: 0, pos: 0, sum: 0, last: 0, share: 1, kp: 2, ki: 0.2, kd: 0.001, asked: 0 }); }
  speed(v) { this.goal = clamp(Math.trunc(v), TICKS); this.asked = (this.goal / TICKS) * 100; this.mode = 1; this.done = false; this.bridge = "on"; }
  position(v, to) { this.speed(Math.abs(v) * (this.count() > to ? -1 : 1)); this.to = to; this.mode = 2; }
  power(v) { this.mode = 0; this.asked = clamp(v, 100); this.duty = clamp(v, 100) / 100; this.bridge = v ? "on" : "off"; }
  off() { this.power(0); }
  freeze() { this.mode = 0; this.asked = this.duty = 0; this.bridge = "on"; }
  count() { return Math.trunc(this.pos); }
  // the firmware's pass
  pass() {
    const raw = Math.round(this.w), seen = Math.abs(raw) < 8 ? 0 : raw;
    this.filt = Math.trunc(0.25 * raw + 0.75 * this.filt); if (Math.abs(this.filt) < 10) this.filt = 0;
    this.pos += this.filt / 250;
    if (!this.mode || this.done) { if (this.mode) this.duty = 0; return; }
    const err = this.goal * this.share - seen; this.sum = clamp(this.sum + err, 10000); let cmd = clamp(Math.trunc(this.kp * err + this.ki * this.sum + this.kd * (err - this.last)), 400); this.last = err;
    if (this.mode === 2 && (this.goal < 0 ? this.pos < this.to : this.pos > this.to)) { cmd = 0; this.done = true; }
    this.duty = cmd / 400;
  }
  // the motor and its gears, before the wheel's grip on the floor is taken off
  turn(dt) {
    if (this.bridge === "on") this.w = (this.w + (dt / TAU) * this.duty * FREE * this.share) / (1 + dt / TAU);
    const f = (RUB * FREE * dt) / TAU; this.w = Math.abs(this.w) <= f ? 0 : this.w - Math.sign(this.w) * f;
  }
}
