// The Wheels panel: how fast each wheel spins, and spinning each one by hand.
import { KINDS } from "./robots.js?v=7";
const $ = (id) => document.getElementById(id), f = (v, d = 1) => v.toFixed(d).replace("-", "−");

export class Wheels {
  constructor(app) {
    this.app = app; this.power = { L: 0, R: 0 };
    for (const k of ["L", "R"]) {
      const set = (v) => { const c = app.cfg(); c[k].spin = Math.max(0, Math.min(150, Math.round(v))); app.spin(); this.show(); };
      $("sp" + k).oninput = (e) => set(+e.target.value); $("sn" + k).onchange = (e) => { if (e.target.value !== "") set(+e.target.value); this.show(); };
      $("pw" + k).oninput = (e) => { this.power[k] = Math.abs(+e.target.value) < 3 ? 0 : +e.target.value; this.show(); app.power(this.power); };
    }
    $("spSame").onclick = () => { const c = app.cfg(); c.L.spin = c.R.spin = 100; app.spin(); this.show(); }; $("pwZero").onclick = () => { this.zero(); app.power(this.power); }; this.show();
  }
  zero() { this.power = { L: 0, R: 0 }; this.show(); }
  path(vl, vr, track) { const v = (vl + vr) / 2, w = (vr - vl) / track; if (Math.abs(v) < 0.05 && Math.abs(w) < 0.005) return "Standing still."; if (Math.abs(w) < 0.002) return `Straight ${v < 0 ? "back" : "ahead"} at ${f(Math.abs(v))} in/s.`; const side = w > 0 ? "left" : "right", rate = f(Math.abs((w * 180) / Math.PI)); return Math.abs(v) < 0.05 ? `Turns ${side} on the spot, ${rate}° a second.` : `${v < 0 ? "Backs up" : "Drives"} at ${f(Math.abs(v))} in/s and turns ${side} ${rate}° a second: a circle ${f(Math.abs(v / w))} in in radius, ${f(Math.abs((w / v) * 12 * 180) / Math.PI)}° for every foot.`; }
  show() {
    const c = this.app.cfg(), spin = (k) => c[k].spin ?? 100, full = (k) => (c[k].speed * spin(k)) / 100, RPM = 60 / (2 * Math.PI * KINDS[c.kind].wheelR);
    for (const k of ["L", "R"]) { $("sp" + k).value = spin(k); if (document.activeElement !== $("sn" + k)) $("sn" + k).value = spin(k); $("so" + k).textContent = `${f(full(k) * RPM, 0)} rpm, ${f(full(k))} in/s at full power`; $("pw" + k).value = this.power[k]; $("po" + k).textContent = `${this.power[k]}`.replace("-", "−"); }
    $("spSay").textContent = `Both motors at 100: ${this.path(full("L"), full("R"), c.track).replace(/^./, (s) => s.toLowerCase())}`; $("pwSay").textContent = this.path((full("L") * this.power.L) / 100, (full("R") * this.power.R) / 100, c.track);
  }
}
