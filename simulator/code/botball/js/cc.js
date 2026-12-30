// A small C compiler: C source to JavaScript generator functions, with C's own types and integer maths.
export class CError extends Error { constructor(line, msg) { super(msg); this.line = line; } }
const fail = (ln, msg) => { throw new CError(ln, msg); };

const I = (b, u = false) => ({ t: "int", b, u });
export const T = { int: I(32), uint: I(32, true), char: I(8), uchar: I(8, true), short: I(16), ushort: I(16, true), long: I(64), dbl: { t: "dbl" }, flt: { t: "flt" }, bool: { t: "bool" }, void: { t: "void" } };
const ptr = (to) => ({ t: "ptr", to });
const isNum = (t) => t.t === "int" || t.t === "dbl" || t.t === "flt" || t.t === "bool";
const isF = (t) => t.t === "dbl" || t.t === "flt";
const isP = (t) => t.t === "ptr" || t.t === "arr";
const TYPE_WORDS = new Set("void char short int long float double signed unsigned bool _Bool struct enum const volatile static extern register auto inline".split(" "));
const RESERVED = new Set([..."if else while for do switch case default break continue return sizeof typedef goto union".split(" "), ...TYPE_WORDS]);

const TOK = /\s+|0[xX][0-9a-fA-F]+[uUlL]*|0[bB][01]+[uUlL]*|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?[fFuUlL]*|[A-Za-z_]\w*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|<<=|>>=|\.\.\.|->|\+\+|--|<<|>>|<=|>=|==|!=|&&|\|\||[-+*\/%&|^]=|[-+*\/%&|^~!<>=?:;,.()[\]{}#]/y;
const ESC = { n: 10, t: 9, r: 13, 0: 0, a: 7, b: 8, f: 12, v: 11, "\\": 92, "'": 39, '"': 34, "?": 63 };
function chars(s, ln) {
  const out = [];
  for (let i = 0; i < s.length; i++) {
    if (s[i] !== "\\") { out.push(s.charCodeAt(i)); continue; }
    const c = s[++i];
    if (c === "x") { const m = /^[0-9a-fA-F]{1,2}/.exec(s.slice(i + 1)); if (!m) fail(ln, "bad \\x escape"); out.push(parseInt(m[0], 16)); i += m[0].length; }
    else if (c in ESC) out.push(ESC[c]);
    else out.push(c.charCodeAt(0));
  }
  return out;
}
function lexLine(s, ln) {
  const out = []; TOK.lastIndex = 0;
  while (TOK.lastIndex < s.length) {
    const at = TOK.lastIndex, m = TOK.exec(s);
    if (!m) fail(ln, s[at] === '"' ? 'missing closing " on this line' : s[at] === "'" ? "missing closing ' on this line" : `stray '${s[at]}' in program`);
    const v = m[0];
    if (/^\s/.test(v)) continue;
    const k = /^[A-Za-z_]/.test(v) ? "id" : /^[\d.]/.test(v) && v !== "." && v !== "..." ? "num" : v[0] === '"' ? "str" : v[0] === "'" ? "chr" : "p";
    out.push({ k, v, ln });
  }
  return out;
}

function preprocess(src) {
  let s = src.replace(/\r\n?/g, "\n");
  s = s.replace(/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (m) => (m[0] === "/" ? m.replace(/[^\n]/g, " ") : m));
  const open = s.indexOf("/*"); if (open >= 0) fail(s.slice(0, open).split("\n").length, "this /* comment is never closed");
  const lines = s.split("\n"), macros = new Map(), out = [], on = [];
  const one = (v) => [{ k: "num", v, ln: 0 }];
  for (const [n, v] of [["true", "1"], ["false", "0"], ["NULL", "0"], ["M_PI", "3.14159265358979323846"], ["RAND_MAX", "2147483647"], ["INT_MAX", "2147483647"]]) macros.set(n, { body: one(v) });
  const live = () => on.every((x) => x);
  function expand(toks, hide = new Set()) {
    const r = [];
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i], m = t.k === "id" && !hide.has(t.v) && macros.get(t.v);
      if (!m) { r.push(t); continue; }
      const h2 = new Set(hide).add(t.v);
      if (!m.params) { r.push(...expand(m.body.map((b) => ({ ...b, ln: t.ln })), h2)); continue; }
      if (toks[i + 1]?.v !== "(") { r.push(t); continue; }
      const args = [[]]; let d = 0, j = i + 1;
      for (; j < toks.length; j++) {
        const v = toks[j].v;
        if (toks[j].k === "p" && v === "(") { if (d++) args.at(-1).push(toks[j]); }
        else if (toks[j].k === "p" && v === ")") { if (!--d) break; args.at(-1).push(toks[j]); }
        else if (toks[j].k === "p" && v === "," && d === 1) args.push([]);
        else args.at(-1).push(toks[j]);
      }
      if (j >= toks.length) fail(t.ln, `the call to macro ${t.v} has no closing )`);
      const body = [];
      for (const b of m.body) { const q = b.k === "id" ? m.params.indexOf(b.v) : -1; if (q >= 0) body.push(...(args[q] || [])); else body.push({ ...b, ln: t.ln }); }
      r.push(...expand(body, h2)); i = j;
    }
    return r;
  }
  let pend = [];
  const flush = () => { if (pend.length) { out.push(...expand(pend)); pend = []; } };
  for (let i = 0; i < lines.length; i++) {
    const ln = i + 1; let L = lines[i];
    while (L.endsWith("\\") && i + 1 < lines.length) L = L.slice(0, -1) + lines[++i];
    const d = /^\s*#\s*(\w*)\s*(.*)$/.exec(L);
    if (!d) { if (live()) pend.push(...lexLine(L, ln)); continue; }
    flush();
    const [, cmd, rest] = d;
    if (cmd === "ifdef" || cmd === "ifndef") { on.push(macros.has(rest.trim()) === (cmd === "ifdef")); continue; }
    if (cmd === "if") { on.push(!/^\s*0\s*$/.test(rest)); continue; }
    if (cmd === "elif") { if (!on.length) fail(ln, "#elif without #if"); on[on.length - 1] = false; continue; }
    if (cmd === "else") { if (!on.length) fail(ln, "#else without #if"); on[on.length - 1] = !on.at(-1); continue; }
    if (cmd === "endif") { if (!on.length) fail(ln, "#endif without #if"); on.pop(); continue; }
    if (!live() || cmd === "include" || cmd === "pragma" || cmd === "") continue;
    if (cmd === "undef") { macros.delete(rest.trim()); continue; }
    if (cmd !== "define") fail(ln, `#${cmd} is not supported`);
    const m = /^([A-Za-z_]\w*)(\(([^)]*)\))?\s*(.*)$/.exec(rest); if (!m) fail(ln, "bad #define");
    macros.set(m[1], { params: m[2] ? m[3].split(",").map((x) => x.trim()).filter(Boolean) : null, body: lexLine(m[4], ln) });
  }
  flush();
  return out;
}

const BIN = [["||"], ["&&"], ["|"], ["^"], ["&"], ["==", "!="], ["<", ">", "<=", ">="], ["<<", ">>"], ["+", "-"], ["*", "/", "%"]];
const ASSIGN = new Set(["=", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "<<=", ">>="]);

function parse(toks, extraTypes) {
  let i = 0;
  const end = { k: "eof", v: "end of file", ln: toks.at(-1)?.ln ?? 1 };
  const pk = (o = 0) => toks[i + o] || end, nx = () => toks[i++] || end;
  const is = (v) => pk().v === v && pk().k !== "str" && pk().k !== "chr";
  const eat = (v) => is(v) && (i++, true);
  const need = (v, what) => {
    if (eat(v)) return;
    const prev = toks[i - 1];
    if (v === ";" && prev) fail(prev.ln, "missing ; at the end of this line");
    fail(pk().ln, `expected ${v}${what ? " " + what : ""} before '${pk().v}'`);
  };
  const types = new Map(Object.entries(extraTypes)), structs = new Map(), enums = new Map();
  const isType = (o = 0) => pk(o).k === "id" && (TYPE_WORDS.has(pk(o).v) || (types.has(pk(o).v) && pk(o + 1).v !== "=" ));

  function spec() {
    const ln = pk().ln, w = []; let st = {}, base = null;
    for (;;) {
      const t = pk();
      if (t.k !== "id") break;
      if (["const", "volatile", "register", "auto", "inline"].includes(t.v)) { i++; continue; }
      if (t.v === "static") { st.static = true; i++; continue; }
      if (t.v === "extern") { st.extern = true; i++; continue; }
      if (t.v === "struct") { i++; base = structType(); continue; }
      if (t.v === "enum") { i++; base = enumType(); continue; }
      if (TYPE_WORDS.has(t.v)) { w.push(t.v); i++; continue; }
      if (!base && !w.length && types.has(t.v)) { base = types.get(t.v); i++; continue; }
      break;
    }
    if (!base) {
      if (!w.length) fail(ln, `expected a type before '${pk().v}'`);
      const has = (x) => w.includes(x), u = has("unsigned");
      base = has("void") ? T.void : has("bool") || has("_Bool") ? T.bool : has("float") ? T.flt : has("double") ? T.dbl
        : has("char") ? (u ? T.uchar : T.char) : has("short") ? (u ? T.ushort : T.short) : w.filter((x) => x === "long").length > 1 ? T.long : u ? T.uint : T.int;
    }
    return { base, ...st };
  }
  function structType() {
    const name = pk().k === "id" ? nx().v : "anon" + i;
    let s = structs.get(name); if (!s) structs.set(name, (s = { t: "struct", name, fields: null }));
    if (eat("{")) {
      s.fields = new Map();
      while (!eat("}")) { const b = spec(); do { const d = decl(b.base); s.fields.set(d.name, d.ty); } while (eat(",")); need(";"); }
    }
    return s;
  }
  function enumType() {
    if (pk().k === "id") nx();
    if (eat("{")) { let v = 0; while (!eat("}")) { const n = nx(); if (eat("=")) v = constant(cond()); enums.set(n.v, v++); if (!eat(",") && !is("}")) need("}"); } }
    return T.int;
  }
  function constant(e) {
    if (e.k === "num") return e.v;
    if (e.k === "un" && e.op === "-") return -constant(e.a);
    if (e.k === "un" && e.op === "~") return ~constant(e.a);
    if (e.k === "bin") { const a = constant(e.a), b = constant(e.b); switch (e.op) { case "+": return a + b; case "-": return a - b; case "*": return a * b; case "/": return Math.trunc(a / b); case "%": return a % b; case "<<": return a << b; case ">>": return a >> b; case "|": return a | b; case "&": return a & b; } }
    fail(e.ln, "this has to be a constant number");
  }
  function decl(base, abstract) {
    let ty = base;
    while (eat("*")) { while (eat("const") || eat("volatile")); ty = ptr(ty); }
    let name = null, ln = pk().ln, fnPtr = false;
    if (is("(") && pk(1).v === "*") { i += 2; name = pk().k === "id" ? nx().v : null; need(")"); fnPtr = true; }
    else if (pk().k === "id" && !RESERVED.has(pk().v)) name = nx().v;
    else if (!abstract) fail(pk().ln, `expected a name before '${pk().v}'`);
    if (is("(")) {
      nx(); const params = []; let va = false;
      if (is("void") && pk(1).v === ")") nx();
      if (!eat(")")) { do { if (eat("...")) { va = true; break; } const b = spec(), d = decl(b.base, true); if (d.ty.t === "arr") d.ty = ptr(d.ty.to); if (d.ty.t === "fn") d.ty = ptr(d.ty); params.push(d); } while (eat(",")); need(")"); }
      const f = { t: "fn", ret: ty, params, va };
      return { name, ty: fnPtr ? ptr(f) : f, ln };
    }
    const dims = [];
    while (eat("[")) { dims.push(is("]") ? -1 : constant(cond())); need("]"); }
    for (const n of dims.reverse()) ty = { t: "arr", to: ty, n };
    return { name, ty, ln };
  }
  function init() {
    if (!is("{")) return assign();
    const ln = nx().ln, items = [];
    while (!eat("}")) { items.push(init()); if (!eat(",") && !is("}")) need("}", "to close the list"); }
    return { k: "list", items, ln };
  }

  function expr() { let e = assign(); while (is(",")) { const ln = nx().ln; e = { k: "comma", a: e, b: assign(), ln }; } return e; }
  function assign() {
    const a = cond();
    if (pk().k === "p" && ASSIGN.has(pk().v)) { const t = nx(); return { k: "as", op: t.v, a, b: assign(), ln: t.ln }; }
    return a;
  }
  function cond() {
    const c = binary(0); if (!is("?")) return c;
    const ln = nx().ln, a = expr(); need(":"); return { k: "cond", c, a, b: cond(), ln };
  }
  function binary(l) {
    if (l === BIN.length) return unary();
    let a = binary(l + 1);
    while (pk().k === "p" && BIN[l].includes(pk().v)) { const t = nx(); a = { k: "bin", op: t.v, a, b: binary(l + 1), ln: t.ln }; }
    return a;
  }
  function unary() {
    const t = pk();
    if (t.k === "p") {
      if (["-", "+", "!", "~", "*", "&"].includes(t.v)) { nx(); return { k: "un", op: t.v, a: unary(), ln: t.ln }; }
      if (t.v === "++" || t.v === "--") { nx(); return { k: "pre", op: t.v, a: unary(), ln: t.ln }; }
      if (t.v === "(" && isType(1)) { nx(); const b = spec(), d = decl(b.base, true); need(")"); return { k: "cast", ty: d.ty, a: unary(), ln: t.ln }; }
    }
    if (t.v === "sizeof" && t.k === "id") {
      nx();
      if (is("(") && isType(1)) { nx(); const b = spec(), d = decl(b.base, true); need(")"); return { k: "size", ty: d.ty, ln: t.ln }; }
      return { k: "size", a: unary(), ln: t.ln };
    }
    return postfix();
  }
  function postfix() {
    let e = primary();
    for (;;) {
      const t = pk(); if (t.k !== "p") return e;
      if (t.v === "(") { nx(); const args = []; if (!eat(")")) { do args.push(assign()); while (eat(",")); need(")", "to close the call"); } e = { k: "call", f: e, args, ln: e.ln }; }
      else if (t.v === "[") { nx(); const x = expr(); need("]"); e = { k: "idx", a: e, x, ln: t.ln }; }
      else if (t.v === "." || t.v === "->") { nx(); e = { k: "mem", a: e, n: nx().v, arrow: t.v === "->", ln: t.ln }; }
      else if (t.v === "++" || t.v === "--") { nx(); e = { k: "post", op: t.v, a: e, ln: t.ln }; }
      else return e;
    }
  }
  function primary() {
    const t = nx();
    if (t.k === "num") {
      const hex = /^0[xX]/.test(t.v), fl = !hex && /[.eE]/.test(t.v), body = t.v.replace(hex ? /[uUlL]+$/ : /[fFuUlL]+$/, "");
      const v = /^0[bB]/.test(t.v) ? parseInt(body.slice(2), 2) : !hex && !fl && /^0\d/.test(body) ? parseInt(body, 8) : Number(body);
      return { k: "num", v, ty: fl ? (/f$/i.test(t.v) ? T.flt : T.dbl) : v > 2147483647 ? T.long : T.int, ln: t.ln };
    }
    if (t.k === "chr") return { k: "num", v: chars(t.v.slice(1, -1), t.ln)[0], ty: T.int, ln: t.ln };
    if (t.k === "str") { const v = chars(t.v.slice(1, -1), t.ln); while (pk().k === "str") v.push(...chars(nx().v.slice(1, -1), t.ln)); return { k: "str", v, ln: t.ln }; }
    if (t.k === "id" && !RESERVED.has(t.v)) return enums.has(t.v) ? { k: "num", v: enums.get(t.v), ty: T.int, ln: t.ln } : { k: "id", n: t.v, ln: t.ln };
    if (t.v === "(") { const e = expr(); need(")"); return e; }
    fail(t.k === "eof" ? t.ln : (toks[i - 2]?.ln ?? t.ln), `expected a value before '${t.v}'`);
  }

  function declList(b) {
    const list = [];
    if (is(";")) return list;
    do { const d = decl(b.base); d.static = b.static; if (d.ty.t !== "fn" && eat("=")) d.init = init(); list.push(d); } while (eat(","));
    return list;
  }
  function typedef() { const b = spec(); do { const d = decl(b.base); types.set(d.name, d.ty); } while (eat(",")); need(";"); }
  function stmt() {
    const t = pk(), ln = t.ln;
    if (eat("{")) { const list = []; while (!eat("}")) { if (pk().k === "eof") fail(ln, "this { is never closed"); list.push(stmt()); } return { k: "block", list, ln }; }
    if (eat(";")) return { k: "empty", ln };
    if (t.k === "id") switch (t.v) {
      case "if": { nx(); need("("); const c = expr(); need(")"); const a = stmt(); return { k: "if", c, a, b: eat("else") ? stmt() : null, ln }; }
      case "while": { nx(); need("("); const c = expr(); need(")"); return { k: "while", c, a: stmt(), ln }; }
      case "do": { nx(); const a = stmt(); if (!eat("while")) fail(pk().ln, "expected while after do { ... }"); need("("); const c = expr(); need(")"); need(";"); return { k: "do", c, a, ln }; }
      case "for": {
        nx(); need("("); let a = null, c = null, s = null;
        if (isType()) { a = { k: "decl", list: declList(spec()), ln }; need(";"); } else { if (!is(";")) a = { k: "expr", e: expr(), ln }; need(";"); }
        if (!is(";")) c = expr(); need(";"); if (!is(")")) s = expr(); need(")");
        return { k: "for", i: a, c, s, a: stmt(), ln };
      }
      case "switch": { nx(); need("("); const c = expr(); need(")"); return { k: "switch", c, a: stmt(), ln }; }
      case "case": { nx(); const v = constant(cond()); need(":"); return { k: "case", v, ln }; }
      case "default": nx(); need(":"); return { k: "default", ln };
      case "break": case "continue": nx(); need(";"); return { k: t.v, ln };
      case "return": { nx(); const e = is(";") ? null : expr(); need(";"); return { k: "return", e, ln }; }
      case "typedef": nx(); typedef(); return { k: "empty", ln };
      case "else": fail(ln, "else without an if before it");
      case "goto": case "union": fail(ln, `${t.v} is not supported here`);
    }
    if (isType()) { const b = spec(), list = declList(b); need(";"); return { k: "decl", list, ln }; }
    const e = expr(); need(";"); return { k: "expr", e, ln };
  }

  const prog = { fns: new Map(), protos: new Map(), globals: [] };
  while (pk().k !== "eof") {
    if (eat(";")) continue;
    if (eat("typedef")) { typedef(); continue; }
    if (pk().v === "}") fail(pk().ln, "there is one } too many");
    const b = spec(); if (eat(";")) continue;
    const d = decl(b.base);
    if (d.ty.t === "fn") {
      if (is("{")) { if (prog.fns.has(d.name)) fail(d.ln, `${d.name} is written twice`); d.body = stmt(); prog.fns.set(d.name, d); continue; }
      prog.protos.set(d.name, d); while (eat(",")) { const e = decl(b.base); prog.protos.set(e.name, e); } need(";"); continue;
    }
    if (is("{")) fail(d.ln, `${d.name} needs () before its {`);
    if (eat("=")) d.init = init(); prog.globals.push(d);
    while (eat(",")) { const e = decl(b.base); if (eat("=")) e.init = init(); prog.globals.push(e); }
    need(";");
  }
  return prog;
}

function sizeOf(t) { return t.t === "int" ? t.b / 8 : t.t === "dbl" ? 8 : t.t === "bool" ? 1 : t.t === "arr" ? t.n * sizeOf(t.to) : t.t === "struct" ? [...t.fields.values()].reduce((s, f) => s + sizeOf(f), 0) : 4; }
const stride = (t) => (t.t === "arr" ? t.n * stride(t.to) : 1);
const tyName = (t) => (t.t === "int" ? (t.u ? "unsigned " : "") + ({ 8: "char", 16: "short", 32: "int", 64: "long long" })[t.b] : t.t === "dbl" ? "double" : t.t === "flt" ? "float" : t.t === "ptr" ? tyName(t.to) + "*" : t.t === "arr" ? tyName(t.to) + "[]" : t.t === "struct" ? "struct " + t.name : t.t);

function generate(prog, api) {
  const boxed = new Set();
  (function walk(n) {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) return n.forEach(walk);
    if (n instanceof Map) return n.forEach(walk);
    if (n.k === "un" && n.op === "&" && n.a.k === "id") boxed.add(n.a.n);
    for (const key in n) if (key !== "ty") walk(n[key]);
  })([prog.fns, prog.globals]);

  // what each function does, for the debugger: does it take time, does it read a sensor, is it a list of moves
  const nodes = (n, f) => { if (!n || typeof n !== "object") return; if (Array.isArray(n)) return n.forEach((x) => nodes(x, f)); if (n.k && f(n) === false) return; for (const key in n) if (key !== "ty") nodes(n[key], f); };
  const some = (n, f) => { let yes = false; nodes(n, (x) => (yes ? false : f(x) ? ((yes = true), false) : true)); return yes; };
  const isLoop = (n) => n.k === "while" || n.k === "do" || n.k === "for", callee = (n) => (n.k === "call" && n.f.k === "id" ? n.f.n : ""), known = { slow: new Map(), reads: new Map() };
  const does = (what, test) => (name) => { const m = known[what]; if (!m.has(name)) { m.set(name, false); m.set(name, some(prog.fns.get(name).body, (n) => test(n) || (prog.fns.has(callee(n)) && does(what, test)(callee(n))))); } return m.get(name); };
  const short = (n) => /sleep|milli/.test(callee(n)) && n.args[0]?.k === "num" && n.args[0].v < 50;
  const slow = does("slow", (n) => isLoop(n) || (!!api[callee(n)]?.gen && !short(n))), senses = (n) => /^(analog|digital|get_motor_done|gyro|accel)/.test(callee(n)), reads = does("reads", senses);
  const slowCall = (n) => prog.fns.has(callee(n)) && slow(callee(n));
  const tight = (s) => !some([s.c, s.a], (n) => slowCall(n) || isLoop(n) || (api[callee(n)]?.gen && (!/sleep|milli/.test(callee(n)) || (n.args[0]?.k === "num" && n.args[0].v >= 200))));
  const uses = (n) => senses(n) || (prog.fns.has(callee(n)) && reads(callee(n)));
  const moves = (name) => { let c = 0; nodes(prog.fns.get(name).body, (n) => { if (isLoop(n) && some(n, uses)) return false; if (slowCall(n)) c++; }); return name === "main" || c > 1; };
  const lines = new Map(); let listed = false, within = 0, round = 0, vars = [];
  const note = (ln, n) => { if (!lines.has(ln)) lines.set(ln, { fn: listed, sensor: false }); if (n && some(n, uses)) lines.get(ln).sensor = true; };

  let uid = 0, scopes = [new Map()], temps = null, head = [], fnRet = null;
  const find = (n) => { for (let j = scopes.length - 1; j >= 0; j--) if (scopes[j].has(n)) return scopes[j].get(n); };
  const temp = () => { const n = "t" + uid++; temps.push(n); return n; };

  function conv(e, to, ln) {
    const f = e.ty;
    if (to.t === "void") return e.c;
    if (f.t === "void") fail(ln, "this call gives no value to use");
    if (isNum(f) && isNum(to)) {
      if (to.t === "bool") return f.t === "bool" ? e.c : `(${e.c}?1:0)`;
      if (to.t === "dbl") return e.c;
      if (to.t === "flt") return f.t === "flt" ? e.c : `Math.fround(${e.c})`;
      if (isF(f)) { const i = `Math.trunc(${e.c})`; return to.b === 64 ? i : narrow(i, to); }
      if (f.t === "bool" || (f.b < to.b && !f.u) || (f.b === to.b && f.u === to.u) || (f.b < to.b && f.u)) return to.u && f.t === "int" && !f.u ? narrow(e.c, to) : e.c;
      return to.b === 64 ? e.c : narrow(e.c, to);
    }
    if (isP(to) && (isP(f) || f.t === "fn")) return e.c;
    if (to.t === "ptr" && f.t === "int") return e.c;
    if (to.t === "int" && isP(f)) return `(${e.c}?1:0)`;
    if (to.t === "bool" && isP(f)) return `(${e.c}?1:0)`;
    if (to.t === "struct" && f === to) return `A.cp(${e.c})`;
    fail(ln, `cannot use ${tyName(f)} where ${tyName(to)} is needed`);
  }
  const narrow = (c, t) => (t.b === 8 ? (t.u ? `(${c}&255)` : `(${c}<<24>>24)`) : t.b === 16 ? (t.u ? `(${c}&65535)` : `(${c}<<16>>16)`) : t.u ? `(${c}>>>0)` : `(${c}|0)`);
  const promote = (t) => (t.t === "bool" || (t.t === "int" && t.b < 32) ? T.int : t.t === "flt" ? T.dbl : t);
  const common = (a, b) => { a = promote(a); b = promote(b); if (isF(a) || isF(b)) return T.dbl; if (a.b === 64 || b.b === 64) return T.long; return a.u || b.u ? T.uint : T.int; };

  function arith(op, a, b, ln) {
    if (isP(a.ty) || isP(b.ty)) {
      if (op === "+" || op === "-") {
        if (isP(a.ty) && isP(b.ty) && op === "-") return { c: `((${a.c}.i-${b.c}.i)/${stride(a.ty.to)}|0)`, ty: T.int };
        const [p, n] = isP(a.ty) ? [a, b] : [b, a];
        if (isNum(n.ty)) return { c: `A.pa(${p.c},${op === "-" ? "-" : ""}(${conv(n, T.int, ln)})*${stride(p.ty.to)})`, ty: ptr(p.ty.to) };
      }
      fail(ln, `${op} cannot be used on ${tyName(isP(a.ty) ? a.ty : b.ty)}`);
    }
    if (!isNum(a.ty) || !isNum(b.ty)) fail(ln, `${op} cannot be used on ${tyName(isNum(a.ty) ? b.ty : a.ty)}`);
    if (op === "<<" || op === ">>") { const t = promote(a.ty); return { c: t.u && op === ">>" ? `(${a.c}>>>${b.c})` : narrow(`(${a.c}${op}${b.c})`, t.b ? t : T.int), ty: t }; }
    const t = common(a.ty, b.ty), x = conv(a, t, ln), y = conv(b, t, ln);
    if (isF(t)) { if ("%&|^".includes(op)) fail(ln, `${op} needs whole numbers, not double`); return { c: `(${x}${op}${y})`, ty: t }; }
    if (op === "/") return { c: t.b === 64 ? `Math.trunc(A.nz(${x},${y}))` : narrow(`A.nz(${x},${y})`, t), ty: t };
    if (op === "%") return { c: `A.md(${x},${y})`, ty: t };
    if (t.b === 64) return { c: "&|^".includes(op) ? `Number(BigInt(${x})${op}BigInt(${y}))` : `(${x}${op}${y})`, ty: t };
    return { c: op === "*" ? (t.u ? `(Math.imul(${x},${y})>>>0)` : `Math.imul(${x},${y})`) : narrow(`(${x}${op}${y})`, t), ty: t };
  }
  const test = (e) => {
    if (e.k === "bin" && (e.op === "&&" || e.op === "||")) return `(${test(e.a)}${e.op}${test(e.b)})`;
    if (e.k === "un" && e.op === "!") return `!(${test(e.a)})`;
    if (e.k === "as" && e.op === "=") { /* allowed in C, a common slip */ }
    const g = ex(e); if (g.ty.t === "void") fail(e.ln, "this call gives no value to test"); if (g.ty.t === "struct") fail(e.ln, "a struct cannot be tested"); return g.raw || g.c;
  };

  // an lvalue: how to read it, and how to write a value into it
  function lv(e) {
    if (e.k === "id") {
      const s = find(e.n);
      if (!s) { if (prog.fns.has(e.n) || api[e.n]) fail(e.ln, `${e.n} is a function, not a variable`); fail(e.ln, `'${e.n}' is not declared`); }
      if (s.ty.t === "arr") return { arr: s.js, ty: s.ty };
      const c = s.box ? `${s.js}.a[0]` : s.js;
      return { get: c, set: (v) => `(${c}=${v})`, ty: s.ty, addr: s.box ? s.js : null };
    }
    let p, ty;
    if (e.k === "un" && e.op === "*") { const a = rv(e.a); if (!isP(a.ty)) fail(e.ln, "* needs a pointer"); p = a.c; ty = a.ty.to; }
    else if (e.k === "idx") { const a = rv(e.a), x = ex(e.x); if (!isP(a.ty)) fail(e.ln, "only an array or a pointer can take [ ]"); p = `A.pa(${a.c},(${conv(x, T.int, e.ln)})*${stride(a.ty.to)})`; ty = a.ty.to; }
    else if (e.k === "mem") {
      const a = e.arrow ? rv(e.a) : lvOrVal(e.a), st = e.arrow ? a.ty.to : a.ty;
      if (!st || st.t !== "struct") fail(e.ln, `${e.arrow ? "->" : "."}${e.n} needs a struct`);
      if (!st.fields?.has(e.n)) fail(e.ln, `struct ${st.name} has no ${e.n}`);
      const o = e.arrow ? `A.ld(${a.c})` : a.get || a.c; ty = st.fields.get(e.n);
      if (ty.t === "arr") return { arr: `${o}.${e.n}`, ty };
      return { get: `${o}.${e.n}`, set: (v) => `(${o}.${e.n}=${v})`, ty, addr: `{a:${o},i:"${e.n}"}` };
    }
    else fail(e.ln, "this cannot be assigned to");
    if (ty.t === "arr") return { arr: p, ty };
    if (ty.t === "fn") return { get: p, ty };
    return { ptr: p, get: `A.ld(${p})`, set: (v) => `A.st(${p},${v})`, ty, addr: p };
  }
  const lvOrVal = (e) => (e.k === "call" || e.k === "cond" || e.k === "as" ? ex(e) : lv(e));
  // a value, with arrays turned into pointers
  const rv = (e) => { const g = ex(e); return g.ty.t === "arr" ? { c: g.c, ty: ptr(g.ty.to) } : g; };

  function update(e, op, rhs, post) {
    const l = lv(e.a); if (l.arr) fail(e.ln, "an array cannot be assigned to");
    const mk = (g) => { const cur = { c: g, ty: l.ty }; return conv(op ? arith(op, cur, rhs, e.ln) : rhs, l.ty, e.ln); };
    if (!l.ptr) {
      if (post) { const t = temp(); return { c: `(${t}=${l.get},${l.set(mk(t))},${t})`, ty: l.ty }; }
      return { c: l.set(mk(l.get)), ty: l.ty };
    }
    const p = temp(), v = temp();
    if (rhs.c.includes("yield")) { const r = temp(); const k = rhs; rhs = { c: r, ty: k.ty }; return { c: `(${p}=${l.ptr},${r}=${k.c},A.st(${p},${mk(`A.ld(${p})`)}))`, ty: l.ty }; }
    if (post) return { c: `(${p}=${l.ptr},${v}=A.ld(${p}),A.st(${p},${mk(v)}),${v})`, ty: l.ty };
    return { c: `(${p}=${l.ptr},A.st(${p},${mk(`A.ld(${p})`)}))`, ty: l.ty };
  }

  function ex(e) {
    switch (e.k) {
      case "num": return { c: e.v < 0 ? `(${e.v})` : String(e.v), ty: e.ty };
      case "str": return { c: `A.s(${JSON.stringify(e.v)})`, ty: ptr(T.char) };
      case "id": {
        const s = find(e.n);
        if (!s && prog.fns.has(e.n)) return { c: `f_${e.n}`, ty: ptr(prog.fns.get(e.n).ty) };
        const l = lv(e); return { c: l.arr || l.get, ty: l.ty };
      }
      case "idx": case "mem": { const l = lv(e); return { c: l.arr || l.get, ty: l.ty }; }
      case "list": fail(e.ln, "a { } list can only start off an array or a struct");
      case "comma": return { c: `(${ex(e.a).c},${ex(e.b).c})`, ty: ex(e.b).ty };
      case "cast": { const a = rv(e.a); return { c: conv(a, e.ty, e.ln), ty: e.ty }; }
      case "size": return { c: String(sizeOf(e.ty || ex(e.a).ty)), ty: T.uint };
      case "un": {
        if (e.op === "*") { const l = lv(e); return { c: l.arr || l.get, ty: l.ty }; }
        if (e.op === "&") {
          if (e.a.k === "id" && !find(e.a.n) && prog.fns.has(e.a.n)) return ex(e.a);
          const l = lv(e.a); if (l.arr) return { c: l.arr, ty: ptr(l.ty.to) };
          if (!l.addr) fail(e.ln, "& needs a variable"); return { c: l.addr, ty: ptr(l.ty) };
        }
        if (e.op === "!") return { c: `(${test(e.a)}?0:1)`, ty: T.int };
        const a = ex(e.a); if (!isNum(a.ty)) fail(e.ln, `${e.op} cannot be used on ${tyName(a.ty)}`);
        const t = promote(a.ty); if (e.op === "+") return { c: a.c, ty: t };
        if (e.op === "~") { if (isF(t)) fail(e.ln, "~ needs a whole number"); return { c: narrow(`(~${a.c})`, t), ty: t }; }
        return { c: isF(t) || t.b === 64 ? `(-${a.c})` : narrow(`(-${a.c})`, t), ty: t };
      }
      case "pre": return update(e, e.op[0], { c: "1", ty: T.int }, false);
      case "post": return update(e, e.op[0], { c: "1", ty: T.int }, true);
      case "as": return update(e, e.op === "=" ? null : e.op.slice(0, -1), rv(e.b), false);
      case "cond": {
        const a = rv(e.a), b = rv(e.b), ty = isNum(a.ty) && isNum(b.ty) ? common(a.ty, b.ty) : a.ty;
        return { c: `(${test(e.c)}?${ty.t === "void" ? a.c : conv(a, ty, e.ln)}:${ty.t === "void" ? b.c : conv(b, ty, e.ln)})`, ty };
      }
      case "bin": {
        if (e.op === "&&" || e.op === "||") { const c = `(${test(e.a)}${e.op}${test(e.b)})`; return { c: `(${c}?1:0)`, raw: c, ty: T.int }; }
        const a = rv(e.a), b = rv(e.b);
        if (["==", "!=", "<", ">", "<=", ">="].includes(e.op)) {
          let c;
          if (isP(a.ty) || isP(b.ty)) c = `A.pc(${a.c},${b.c})${e.op}0`;
          else { if (!isNum(a.ty) || !isNum(b.ty)) fail(e.ln, "these cannot be compared"); const t = common(a.ty, b.ty); c = `${conv(a, t, e.ln)}${e.op}${conv(b, t, e.ln)}`; }
          return { c: `(${c}?1:0)`, raw: `(${c})`, ty: T.int };
        }
        return arith(e.op, a, b, e.ln);
      }
      case "call": return call(e);
    }
    fail(e.ln, "this expression is not supported");
  }

  function call(e) {
    let name = e.f.k === "id" && !find(e.f.n) ? e.f.n : null, sig, head;
    if (name && prog.fns.has(name)) { sig = prog.fns.get(name).ty; head = `yield* f_${name}`; }
    else if (name && api[name]) { const s = api[name]; sig = { ret: s.ret, params: s.args.map((ty) => ({ ty })), va: s.va, opt: s.opt }; head = `${s.gen ? "yield* " : ""}A.${name}`; }
    else if (name) {
      if (prog.protos.has(name)) fail(e.ln, `${name}() is declared but never written`);
      if (/^(camera_|get_object|get_channel|set_camera|get_camera)/.test(name)) fail(e.ln, `${name}(): the camera is not simulated`);
      if (/^(create_|get_create)/.test(name)) fail(e.ln, `${name}(): the Create robot is not simulated`);
      const near = [...prog.fns.keys(), ...Object.keys(api)].find((n) => n.toLowerCase() === name.toLowerCase());
      fail(e.ln, `there is no function called ${name}()${near ? `, did you mean ${near}()?` : ""}`);
    }
    else { const f = ex(e.f), t = f.ty.t === "ptr" ? f.ty.to : f.ty; if (t.t !== "fn") fail(e.ln, "this is not a function"); sig = t; head = `yield* (${f.c})`; }
    const n = sig.params.length, label = name || "this function";
    if (e.args.length < n - (sig.opt || 0) || (e.args.length > n && !sig.va)) fail(e.ln, `${label}() takes ${n} value${n === 1 ? "" : "s"}, not ${e.args.length}`);
    const args = e.args.map((a, j) => { const v = rv(a); return j < n ? conv(v, sig.params[j].ty, a.ln || e.ln) : v.c; });
    return { c: `(${head}(${args.join(",")}))`, ty: sig.ret };
  }

  function zero(ty) {
    if (ty.t === "arr") return `{a:A.fill(${stride(ty)},()=>${zero(leaf(ty))}),i:0}`;
    if (ty.t === "struct") { if (!ty.fields) fail(0, `struct ${ty.name} is not defined`); return `{${[...ty.fields].map(([k, t]) => `${k}:${zero(t)}`).join(",")}}`; }
    return "0";
  }
  const leaf = (t) => (t.t === "arr" ? leaf(t.to) : t);
  function start(ty, i, ln) {
    if (ty.t === "arr") {
      if (i.k === "str") { const v = [...i.v, 0]; if (ty.n < 0) ty.n = v.length; while (v.length < ty.n) v.push(0); return `{a:${JSON.stringify(v.slice(0, ty.n))},i:0}`; }
      if (i.k !== "list") fail(ln, "an array starts with a { } list");
      if (ty.n < 0) ty.n = i.items.length; if (i.items.length > ty.n) fail(ln, `too many values for an array of ${ty.n}`);
      const flat = []; (function put(t, x) { for (let j = 0; j < t.n; j++) { const it = x?.items?.[j]; if (t.to.t === "arr") put(t.to, it); else flat.push(it ? start(t.to, it, ln) : zero(t.to)); } })(ty, i);
      return `{a:[${flat.join(",")}],i:0}`;
    }
    if (ty.t === "struct" && i.k === "list") { const fs = [...ty.fields]; return `{${fs.map(([k, t], j) => `${k}:${i.items[j] ? start(t, i.items[j], ln) : zero(t)}`).join(",")}}`; }
    if (i.k === "list") { if (i.items.length !== 1) fail(ln, "one value is needed here"); return start(ty, i.items[0], ln); }
    return conv(rv(i), ty, ln);
  }
  function declare(d, global) {
    if (d.ty.t === "void") fail(d.ln, `${d.name} cannot be void`);
    const sc = scopes.at(-1); if (sc.has(d.name)) fail(d.ln, `${d.name} is declared twice`);
    const js = `v${uid++}_${d.name}`, box = boxed.has(d.name) && d.ty.t !== "arr";
    if (d.ty.t === "arr" && d.ty.n < 0 && !d.init) fail(d.ln, `${d.name}[] needs a size`);
    const v = d.init ? start(d.ty, d.init, d.ln) : zero(d.ty);
    sc.set(d.name, { js, ty: d.ty, box }); seen(d.name, js, d.ty, box, d.ln);
    const code = `var ${js}=${box ? `{a:[${v}],i:0}` : v};`;
    if (d.static && !global) { head.push(code); return ""; }
    return code;
  }

  const seen = (name, js, ty, box, ln) => { const e = ty.t === "arr" ? isNum(ty.to) && `${js}&&${js}.a.slice(0,8)` : isNum(ty) && (box ? `${js}&&${js}.a[0]` : js); if (e) vars.push(`[${JSON.stringify(name)},${ln || 0},${e},${isF(ty.t === "arr" ? ty.to : ty) ? 1 : 0}]`); };
  const K = (ln, n) => { if (!listed) return `if(A.k(${ln},$v))yield;`; note(within || ln, within ? null : n); return `if(A.q(${ln},${within || ln},${round},$v))yield;`; };
  function st(s) {
    if (listed && !within && isLoop(s) && tight(s)) { within = s.ln; note(s.ln, [s.c, s.a]); const c = st(s); within = 0; return c; }
    if (listed && !within && isLoop(s) && round !== s.ln) { const was = round; round = s.ln; const c = st(s); round = was; return c; }
    switch (s.k) {
      case "empty": return ";";
      case "block": { scopes.push(new Map()); const c = s.list.map(st).join("\n"); scopes.pop(); return `{${c}}`; }
      case "decl": return s.list.map((d) => (d.ty.t === "fn" ? "" : declare(d))).join("") .replace(/^(?=.)/, () => K(s.ln, s));
      case "expr": return `${K(s.ln, s.e)}${ex(s.e).c};`;
      case "if": return `${K(s.ln, s.c)}if(${test(s.c)}){${st(s.a)}}${s.b ? `else{${st(s.b)}}` : ""}`;
      case "while": return `while(${test(s.c)}){${K(s.ln)}${st(s.a)}}`;
      case "do": return `do{${K(s.ln)}${st(s.a)}}while(${test(s.c)});`;
      case "for": { scopes.push(new Map()); const c = `{${s.i ? st(s.i) : ""}for(;${s.c ? test(s.c) : ""};${s.s ? ex(s.s).c : ""}){${K(s.ln)}${st(s.a)}}}`; scopes.pop(); return c; }
      case "switch": return `${K(s.ln, s.c)}switch(${conv(ex(s.c), T.int, s.ln)}){${s.a.k === "block" ? st(s.a).slice(1, -1) : st(s.a)}}`;
      case "case": return `case ${s.v}:`;
      case "default": return "default:";
      case "break": case "continue": return s.k + ";";
      case "return": {
        if (!s.e) return `${K(s.ln)}return 0;`;
        if (fnRet.t === "void") { const g = ex(s.e); if (g.ty.t !== "void") fail(s.ln, "this function is void, it cannot return a value"); return `${K(s.ln, s.e)}{${g.c};return 0;}`; }
        return `${K(s.ln, s.e)}return ${conv(rv(s.e), fnRet, s.ln)};`;
      }
    }
    fail(s.ln, "this statement is not supported");
  }

  const out = []; temps = [];
  for (const d of prog.globals) out.push(declare(d, true));
  const gt = temps, all = vars; const fns = [];
  for (const [name, d] of prog.fns) {
    scopes = [scopes[0], new Map()]; temps = []; fnRet = d.ty.ret; vars = []; within = 0; listed = moves(name) && name; const ps = [], pre = [];
    for (const p of d.ty.params) {
      if (!p.name) fail(d.ln, `${name}() has an input with no name`);
      const js = `v${uid++}_${p.name}`, box = boxed.has(p.name); ps.push(js); scopes[1].set(p.name, { js, ty: p.ty, box }); seen(p.name, js, p.ty, box, d.ln); if (box) pre.push(`${js}={a:[${js}],i:0};`);
    }
    const body = d.body.list.map(st).join("\n");
    fns.push(`function* f_${name}(${ps.join(",")}){var $v=()=>[${vars.join(",")}];${pre.join("")}${temps.length ? `var ${temps.join(",")};` : ""}\n${body}\nreturn 0;}`);
  }
  if (!prog.fns.has("main")) fail(1, "the program has no main()");
  const js = `"use strict";${gt.length ? `var ${gt.join(",")};` : ""}${out.join("\n")}\n${head.join("\n")}\n${fns.join("\n")}\nA.globals=()=>[${all.join(",")}];return f_main;`;
  return { js, lines };
}

export function compile(src, api, types = {}) {
  const { js, lines } = generate(parse(preprocess(src), types), api);
  return { js, lines, make: (A) => new Function("A", js)(A) };
}
