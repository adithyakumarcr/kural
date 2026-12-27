// What may an address in a program be? net.js asks for every place where a client is used. A literal address is easy. This one follows an address that is put
// together: from a config file of the project, the environment, .env, an argument, a function's parameter (tester 3D6). It reads as far as one can
// without running the program. What it can't find is a "hole", and far.js asks: then nobody has said where it goes.
//
// A value that stands in the code itself counts as code.js always did it (a bare name like "backend" is mostly another container); one that comes from
// outside is what the program will really use, so there where() decides alone. What a server answered (\x02: a list of downloads) counts as that server. A test that replaces fetch or requests may have a hole.
const fs = require("fs"), path = require("path"), F = require("./scripts"), { where } = require("./hosts"), { isSecret } = require("../../core/secrets"), { within } = require("./paths");
const HOLE = "\0", ANSWER = "\x02", UNSET = [{ s: HOLE, unset: true }], SAID = /(?<!\breq(?:uest)?)\.json\(\)|\burlopen\s*\(|(?<![\w$.])fetch\s*\(|\b(?:requests|httpx|axios|got|ky|session)(?:\.\w+)?\s*\(|\bjson\.loads?\(\s*(?:r|res|resp|response)\b/, esc = (n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), V = "(?:get|post|put|patch|delete|del|head|options|request|stream|fetch|send)", STEPS = 500;
const MOCK = /\b(?:fetch|stubGlobal|spyOn)\s*(?:=(?!=)|\(\s*(?:globalThis|global|window)?["',\s]*fetch)|\b(?:mock\.)?patch(?:\.object)?\s*\(\s*["'(]?\s*[\w.]*(?:requests|httpx|urlopen|aiohttp|urllib|session)|\b(?:nock|setupServer|MockAgent|requests_mock|respx|httpretty|HTTPretty|MockTransport|MockAdapter|fetchMock|fetch-mock|WebMock)\b|\bresponses\.(?:activate|add)|\bmock\.method\(|jest\.mock\(|vi\.mock\(/;
/** Behind the quote that opens at i. */
function quote(t, i) {
  const q = t[i], z = Math.min(t.length, i + 4000); if (q !== "`" && t.startsWith(q + q + q, i)) { const e = t.indexOf(q + q + q, i + 3); return e < 0 || e > z ? z : e + 3; }
  for (i++; i < z; i++) { if (t[i] === "\\") i++; else if (t[i] === q) return i + 1; else if (t[i] === "\n" && q !== "`") return i; else if (q === "`" && t[i] === "$" && t[i + 1] === "{") { i = stop(t, i + 2, ""); } } return z;
}
/** Where the expression at i ends: before one of these, a bracket that closes something else, or a line end that ends it. */
function stop(t, i, at = ",;") {
  let d = 0; const z = Math.min(t.length, i + 1500), from = i; for (; i < z; i++) { const c = t[i]; if (c === '"' || c === "'" || c === "`") { i = quote(t, i) - 1; continue; } if (c === "(" || c === "[" || c === "{") d++; else if (c === ")" || c === "]" || c === "}") { if (!d) return i; d--; } else if (!d && at) { if (at.includes(c)) return i; if (c === "\n" && t.slice(from, i).trim() && !/[+|?:&%(,.=]\s*$/.test(t.slice(Math.max(from, i - 20), i)) && !/^\s*(?:[+|?:&%]|\.\w)/.test(t.slice(i + 1, i + 60))) return i; if ((c === "#" && /\s/.test(t[i - 1] || " ")) || (c === "/" && t[i + 1] === "/" && /\s/.test(t[i - 1] || " "))) return i; } } return i;
}
/** Cut at an operator that is not inside something. */
function split(e, op) { const out = []; let d = 0, from = 0; for (let i = 0; i < e.length; i++) { const c = e[i]; if (c === '"' || c === "'" || c === "`") { i = quote(e, i) - 1; continue; } if ("([{".includes(c)) d++; else if (")]}".includes(c)) d--; else if (!d) { op.lastIndex = i; const m = op.exec(e); if (m) { out.push(e.slice(from, i)); i += m[0].length - 1; from = i + 1; } } } out.push(e.slice(from)); return out.map((x) => x.trim()); }
const list = (e) => split(e, /,/y).filter(Boolean);
/** The project around a folder: only there an address is read out of a file. */
const top = (d) => { for (let x = d; ; x = path.dirname(x)) { if (fs.existsSync(path.join(x, ".git"))) return x; if (path.dirname(x) === x) return d; } };

/** o: {texts: [the files of this program], file, at, args: [words behind it] or null, shell(name): what the command gives a variable} */
class Program {
  constructor(o) { Object.assign(this, o); this.n = 0; this.cur = this.texts[0]; this.dirs = [...new Set([this.at, this.file && path.isAbsolute(this.file) ? path.dirname(this.file) : null].filter(Boolean))]; this.roots = this.dirs.map(top); this.memo = new Map(); this.busy = new Set(); }
  /** The file that is read now comes first: the same name may be something else in another one. */
  get near() { return [this.cur, ...this.texts.filter((t) => t !== this.cur)]; }
  within(t, f) { const was = this.cur; this.cur = t; try { return f(); } finally { this.cur = was; } }
  read(f) { const l = path.isAbsolute(f) ? [f] : this.dirs.map((d) => path.resolve(d, f)); for (const x of l) { if (!within(x, this.roots)) continue; const t = F.text(x); if (t) return { f: x, t }; } return null; }
  /** The config files that the program names. */
  get conf() { return (this.files ||= [...new Set(this.texts.flatMap((t) => [...t.matchAll(/["'`]([^"'`\n]{0,200}\.(?:json5?|ya?ml|toml|ini|cfg|conf|properties|env))["'`]/g)].slice(0, 20).map((m) => m[1])))].map((f) => this.read(f) || (/[\\/]/.test(f) ? this.read(path.basename(f)) : null)).filter(Boolean)); }
  value(t, key) { const out = [], go = (x, n) => { if (!x || typeof x !== "object" || n > 8 || out.length > 12) return; for (const [k, v] of Object.entries(x)) { if (k === key) out.push(...(Array.isArray(v) ? v : [v]).filter((y) => /^(string|number)$/.test(typeof y)).map(String)); go(v, n + 1); } }; try { go(JSON.parse(t), 0); return out; } catch { /* not JSON */ } return [...t.matchAll(new RegExp(`^[ \\t-]{0,40}(?:export[ \\t]+)?["']?${esc(key)}["']?[ \\t]{0,20}[:=][ \\t]{0,20}(["']?)([^\\n"']{1,300})\\1`, "gm"))].slice(0, 12).map((m) => m[2].replace(/\s+#.*$/, "").trim()); }
  config(key) { return this.conf.flatMap(({ f, t }) => this.value(t, key).map((s) => ({ s, o: isSecret(f) ? `${key} from ${path.basename(f)}` : "file", dark: isSecret(f) }))); }
  env(name) {
    const said = this.shell(name); if (said.length) return said.map((s) => (/[$`]/.test(s) ? { s: HOLE } : { s, o: "env" })); for (const n of [".env", ".env.local", ".env.development"]) { const x = this.read(n), l = x ? this.value(x.t, name) : []; if (l.length) return l.map((s) => ({ s, o: `${name} in ${n}`, dark: true })); } return process.env[name] ? [{ s: process.env[name], o: name, dark: true }] : UNSET;
  }
  /** --key of the command, or what the program says it is without it. null: there is no such option. */
  option(key, n) {
    if (!(this.opts ??= !!this.args?.some((t) => /^--/.test(t)) || this.texts.some((t) => /add_argument|[oO]ption\s*\(/.test(t)))) return null;
    const names = [key, key.replace(/_/g, "-"), key.replace(/([a-z])([A-Z])/g, "$1-$2").toLowerCase()].map((k) => `--${k}`), a = this.args || []; for (const [i, t] of a.entries()) { if (names.includes(t) && a[i + 1]) return [this.word(a[i + 1])]; const m = names.find((k) => t.startsWith(`${k}=`)); if (m) return [this.word(t.slice(m.length + 1))]; }
    for (const t of this.texts) { const m = new RegExp(`(?:add_argument|option|Option)\\s*\\([^\\n()]{0,80}["'](-\\w[^"']{0,30}\\s)?-{0,2}(?:${names.map((k) => esc(k.slice(2))).join("|")})(?:[ =][^"']*)?["']`).exec(t); if (!m) continue; const l = list(t.slice(t.indexOf("(", m.index) + 1, stop(t, t.indexOf("(", m.index) + 1, ""))), kw = l.map((x) => /^(?:default\s*=(?!=)|\{?[^{}]*\bdefault\s*:)\s*([\s\S]+)/.exec(x)?.[1].replace(/\}\s*$/, "")).find(Boolean); if (kw) return this.vals(kw, n + 1); if (!/["']-/.test(l[0]) && /add_argument/.test(m[0])) return this.words(); if (/ption/.test(m[0]) && l.length > 2) return this.vals(l[2], n + 1); return UNSET; } return null;
  }
  word(t) { return /[$`\0]/.test(t) ? { s: HOLE } : { s: t, o: "arg" }; }
  words() { return this.args ? this.args.filter((t) => !/^-/.test(t)).map((t) => this.word(t)) : [{ s: HOLE }]; }
  get heads() {
    if (this.fs) return this.fs; const out = (this.fs = []), re = /(?:\bdef[ \t]+|\bfunction\b[ \t*]{0,4})([\w$]{1,80})[ \t]{0,4}\(([^()]{0,400})\)|\b(?:const|let|var)[ \t]+([\w$]{1,80})[ \t]{0,4}=[ \t]{0,4}(?:async[ \t]{0,4})?(?:function[ \t]{0,4})?\(([^()]{0,400})\)|^[ \t]{0,40}(?:(?:async|static)[ \t]+){0,2}([\w$]{1,80})[ \t]{0,4}\(((?:[^()]|\([^()]{0,80}\)){0,400})\)[ \t]{0,4}\{|(?<![\w$.])([\w$]{1,60})[ \t]{0,4}=>|\(([^()]{0,400})\)[ \t]{0,4}=>|\blambda[ \t]+([\w, \t]{1,200}):/gm;
    for (const t of this.texts) for (const m of [...t.matchAll(re)].slice(0, 400)) { let name = m[1] || m[3] || m[5] || ""; if (/^(if|for|while|switch|catch|with|return|function)$/.test(name)) continue; let ps = list(m[2] ?? m[4] ?? m[6] ?? m[7] ?? m[8] ?? m[9] ?? ""); if (/^(self|cls)$/.test(ps[0])) ps = ps.slice(1); if (/^(__init__|constructor)$/.test(name)) name = [...t.slice(0, m.index).matchAll(/\bclass[ \t]+(\w+)/g)].at(-1)?.[1] || ""; const before = t.slice(Math.max(0, m.index - 300), m.index).split("\n").slice(-5, -1).join("\n"); out.push({ name, t, own: !!m[5] || /^[ \t]+def\b/.test(t.slice(t.lastIndexOf("\n", m.index) + 1, m.index + 4)) || /^[A-Z]/.test(name), at: m.index, end: m.index + m[0].length, ps: ps.map((p) => { const x = /^\*{0,2}\.{0,3}([\w$]+)(?:\s*:\s*[^=]*)?(?:=\s*([\s\S]+))?$/.exec(p); return x ? { n: x[1], or: x[2] } : { n: "", in: p }; }), dec: /^\s*@/m.test(before) ? before : "" }); } return out;
  }
  /** What the callers give a parameter. null: it is none. []: nobody calls it. */
  param(name, n) {
    const l = this.heads.filter((h) => h.t === this.cur && h.ps.some((p) => p.n === name || (p.in && new RegExp(`\\b${esc(name)}\\b`).test(p.in)))); if (!l.length) return null; const out = [];
    for (const h of l.slice(0, 6)) {
      const i = h.ps.findIndex((p) => p.n === name || p.in), p = h.ps[i], or = p.or || (p.in && new RegExp(`[{,]\\s*(?:\\w+\\s*:\\s*)?${esc(name)}\\s*=\\s*`).exec(p.in)); if (or) out.push(...this.vals(p.or || p.in.slice(or.index + or[0].length, stop(p.in, or.index + or[0].length)), n + 1)); if (!h.name) {
        // (list.map((u) => …), fetch(…).then((d) => …))
        const up = h.t.slice(Math.max(0, h.at - 700), h.at), of = /([\w$.]{1,80}(?:\([\w$.]{0,80}\))?|\[[^[\]]{0,600}\])\s*\.\s*(?:map|forEach|flatMap|filter|some|every|find)\s*\(\s*(?:async\s*)?\(?$/.exec(up)?.[1]; if (of) out.push(...(p.in ? this.key(of, name, n + 1) : this.each(of, n + 1))); else out.push({ s: /\.then\s*\(\s*(?:async\s*)?\(?$/.test(up) && SAID.test(up.slice(-300)) ? ANSWER : HOLE }); continue; } if (/@(?:click|\w+\.(?:command|option|argument))/.test(h.dec)) { out.push(...(this.option(name, n) || this.words())); continue; } if (h.dec && !/@(?:pytest|staticmethod|classmethod|property|\w*patch|mock|\w*cache|functools|contextmanager|responses|retry)/.test(h.dec)) out.push({ s: HOLE });
      let used = 0; for (const t of this.texts) for (const m of [...t.matchAll(new RegExp(`(?<!${t === h.t && !h.own ? "(?<!\\bself|\\bthis)[.]|" : ""}[\\w$])${esc(h.name)}\\b`, "g"))].slice(0, 40)) {
        if (t === h.t && m.index >= h.at && m.index < h.end) continue; const line = t.slice(t.lastIndexOf("\n", m.index) + 1, m.index), rest = t.slice(m.index + h.name.length, m.index + h.name.length + 40), of = /([\w$]+)\.$/.exec(line)?.[1]; if (of && !h.own && t !== h.t && !new RegExp(`\\bimport\\b[^\\n]*\\b${esc(of)}\\b|\\b${esc(of)}\\b[^\\n]{0,40}(?:require|import)\\s*\\(`).test(t)) continue;        // (another thing with a method of that name)
        if (/^\s*(from|import|export\s*\{|module\.exports|exports\.)|\b(def|function|class)\s+$|(#|\/\/)/.test(line) || /["'`]$/.test(line)) continue; const o = /^\s*(?:\?\.)?\(/.exec(rest); if (++used > 12) break;
        if (!o) { const of = /\bmap\s*\(\s*$/.test(line) && /^\s*,\s*/.exec(rest); if (of) { const a = m.index + h.name.length + of[0].length; out.push(...this.within(t, () => this.each(t.slice(a, stop(t, a)), n + 1))); } else if (!/^\s*[=:]/.test(rest) && !/require\(|\bfrom\b/.test(line + rest)) out.push({ s: HOLE }); continue; } const a = m.index + h.name.length + o[0].length, args = list(t.slice(a, stop(t, a, ""))), kw = args.map((x) => new RegExp(`^${esc(name)}\\s*=(?!=)\\s*([\\s\\S]+)`).exec(x)?.[1]).find(Boolean), v = kw || (args[i] && !/^\w+\s*=(?!=)/.test(args[i]) ? args[i] : ""); if (/^[*.]{2}/.test(args.at(-1) || "") && !v) out.push({ s: HOLE }); else if (v && !(p.in && /^\{/.test(v) && !/\.\.\./.test(v) && !new RegExp(`\\b${esc(name)}\\b`).test(v))) out.push(...this.within(t, () => (p.in ? this.key(v, name, n + 1) : this.vals(v, n + 1))));
      }
    } return out;
  }
  /** name: a variable. */
  ident(name, n) {
    const id = `${this.texts.indexOf(this.cur)} ${name}`; if (this.memo.has(id)) return this.memo.get(id); if (this.busy.has(id)) return []; this.busy.add(id); let out = null; const add = (l) => { out = [...(out || []), ...l]; }, N = esc(name), p = this.param(name, n), last = p ? [this.cur] : this.near;
    for (const t of last) this.within(t, () => { if (out) return;
      for (const m of [...t.matchAll(new RegExp(`(?:^|[^\\w.$"'\`-])\\$?${N}[ \\t]{0,20}(?::[ \\t]{0,4}[\\w.|\\[\\] ]{1,60}?)?[ \\t]{0,20}:?=(?![=>])[ \\t]{0,20}`, "g"))].slice(0, 12)) { const a = m.index + m[0].length; add(this.vals(t.slice(a, stop(t, a)), n + 1)); }
      for (const m of [...t.matchAll(new RegExp(`\\{([^{}]{0,300}\\b${N}\\b[^{}]{0,300})\\}[ \\t]{0,8}(?:=(?![=>])|\\bof\\b)[ \\t]{0,8}`, "g"))].slice(0, 6)) { const a = m.index + m[0].length, was = new RegExp(`([\\w$]+)\\s*:\\s*${N}\\b`).exec(m[1])?.[1] || name; add(this.key(t.slice(a, stop(t, a)), was, n + 1)); }
      for (const m of [...t.matchAll(new RegExp(`\\bfor\\b[ \\t(]{0,8}(?:const|let|var)?[ \\t]{0,8}(?:${N}|[[(]?[\\w$, \\t]{0,80}\\b${N}\\b[\\w$, \\t]{0,80}[\\])]?)[ \\t]+(?:in|of)[ \\t]+`, "g"))].slice(0, 6)) { const a = m.index + m[0].length; add(this.each(t.slice(a, stop(t, a, ":;")), n + 1)); }
    });
    if (p) add(p); out ||= [{ s: HOLE }]; out = out.slice(0, 24); this.busy.delete(id); this.memo.set(id, out); return out;
  }
  /** One of the things in a list: of pairs and objects the texts that are addresses. */
  each(e, n) {
    e = e.trim().replace(/^(?:Object\.(?:entries|values)|enumerate|sorted|list|tqdm)\s*\(([\s\S]*)\)$/, "$1").replace(/\.(?:items|values|entries)\(\)$/, "").trim(); let body = /^[[{(]/.test(e) ? e : ""; if (/^[\w$]+$/.test(e)) for (const t of this.texts) { const m = new RegExp(`(?<![\\w$.])${esc(e)}[ \\t]{0,8}(?::[^=\\n]{1,60})?=(?!=)[ \\t]{0,8}(?=[[{(])`).exec(t); if (m) { const a = m.index + m[0].length; body = t.slice(a, stop(t, a)); break; } }
    if (/[[{(]/.test(body.trim().slice(1)) || /^\{/.test(body)) { const l = [...body.matchAll(/["'`]([a-z][\w+.-]*:\/\/[^"'`\n]{1,300})["'`]/gi)].map((m) => ({ s: m[1].replace(/\$?\{[^}]*\}/g, HOLE) })); if (l.length) return l.slice(0, 24); } return this.vals(e, n);
  }
  /** base.key, base["key"] */
  key(b, key, n) {
    b = b.trim(); if (/^(?:process|import\.meta|Bun|Deno|os)\.env(?:iron)?$|^(?:os\.)?environ$|^ENV$/.test(b)) return this.env(key); if (/\.address\(\)$/.test(b)) return [{ s: key === "port" ? "0" : "localhost" }]; if (key === "port") return [{ s: "0" }];
    const o = this.option(key, n); if (o) return o; const c = this.config(key); if (c.length) return c; if (SAID.test(b)) return [{ s: ANSWER }]; if (b && !/^(self|this|cls)$/.test(b)) { const v = this.vals(b, n + 1); if (!v.length) return []; if (v.some((x) => x.s.includes(ANSWER))) return [{ s: ANSWER }]; }
    const out = []; for (const t of this.near) { this.within(t, () => { for (const m of [...t.matchAll(new RegExp(`(?:["'\`]${esc(key)}["'\`]\\]?|(?<![\\w$])${esc(key)})[ \\t]{0,8}(?::[ \\t]{0,4}\\w+[ \\t]{0,4}=|[:=])(?![=>:])[ \\t]{0,8}`, "g"))].slice(0, 8)) { const a = m.index + m[0].length, e = t.slice(a, stop(t, a)); if (e.trim() && !new RegExp(`^[\\w$.]*\\b${esc(key)}$`).test(e.trim()) ) out.push(...this.vals(e, n + 1)); else if (/^[\w$]+$/.test(e.trim())) out.push(...this.ident(e.trim(), n + 1)); } }); if (out.length) break; } return out.length ? out : [{ s: HOLE }];
  }
  /** test ? a : b. "process.env.X ? … : …" without X is b. */
  either(test, a, b, n) {
    const m = /\bargv\b/.test(test) && this.args ? this.args.length > 0 : /^!?[\w$.[\]"'()-]+$/.test(test) && test[0] !== "!" ? this.vals(test, n + 1).some((x) => !x.unset) : null; if (m !== null) return m ? (/\bargv\b/.test(test) ? this.vals(a, n + 1) : [...this.vals(a, n + 1), ...this.vals(b, n + 1)]) : this.vals(b, n + 1); return [...this.vals(a, n + 1), ...this.vals(b, n + 1)];
  }
  /** What an expression may be: [{s: text with \0 where nobody knows, o: where it came from, dark: never shown}]. []: it is not set, or nobody calls it. */
  vals(e, n = 0) {
    e = e.trim(); const hole = [{ s: HOLE }]; if (n > 9 || ++this.n > STEPS || !e) return hole; let m; while (/^\(/.test(e) && stop(e, 1, "") === e.length - 1) e = e.slice(1, -1).trim(); e = e.replace(/^(?:await|new|return|yield)\s+/, "").replace(/\s+as\s+\w+$/, "").replace(/!$/, "");
    let l = split(e, /\|\||\?\?|\bor\b/y); if (l.length > 1) { for (const x of l) { const v = this.vals(x, n + 1); if (v.length && !v.every((y) => y.unset)) return v.some((y) => y.s.includes(HOLE)) ? [...v, ...l.slice(l.indexOf(x) + 1).flatMap((y) => this.vals(y, n + 1))] : v; } return hole; }
    l = split(e, /\?(?![.?])/y); if (l.length === 2) { const s = split(l[1], /:/y); if (s.length > 1) return this.either(l[0], s[0], s[1], n); } l = split(e, /\bif\b|\belse\b/y); if (l.length === 3) return this.either(l[1], l[0], l[2], n);
    const join = (a, b) => a.flatMap((x) => b.map((y) => ({ s: x.s + y.s, o: x.o || y.o, dark: x.dark || y.dark }))).slice(0, 16), all = (ps) => ps.reduce(join, [{ s: "" }]); l = split(e, /\+|\.(?=\s*(?:["'$]))/y); if (l.length > 1) return all(l.map((x) => (x ? this.vals(x, n + 1) : [{ s: "" }])));
    if (/^\d+$/.test(e)) return [{ s: e }]; if (/^(None|null|undefined|nil|true|false|True|False|)$/.test(e)) return UNSET;
    if ((m = /^([rbuf]{0,2})(["'`])/i.exec(e))) {
      const a = m[1].length, z = quote(e, a), q = e.startsWith(m[2].repeat(3), a) ? 3 : 1, raw = e.slice(a + q, z - q), rest = e.slice(z).trim(); let ps = [], from = 0; const f = /f/i.test(m[1]), put = (i, len, x) => { ps.push([{ s: raw.slice(from, i) }], x); from = i + len; };
      if (m[2] === "`" || f || /^(?!["'])[^\n]*#\{/.test(raw)) for (let i = 0; i < raw.length; i++) { const two = m[2] === "`" ? raw.startsWith("${", i) : !f ? raw.startsWith("#{", i) : raw[i] === "{" && raw[i + 1] !== "{", skip = f ? 1 : 2; if (f && raw[i] === "{" && raw[i + 1] === "{") { i++; continue; } if (!two) continue; const s = i + skip, k = stop(raw, s, ""); put(i, k + 1 - i, this.vals(f ? split(raw.slice(s, k), /[:!](?!=)/y)[0] : raw.slice(s, k), n + 1)); i = k; }
      else if (/^%(?!=)/.test(rest)) { const x = rest.slice(1).trim(), r = /^\(/.test(x) ? list(x.slice(1, stop(x, 1, ""))) : [x]; let k = 0; for (const h of raw.matchAll(/%(?:\((\w+)\))?[-\d.]*[sdrif]/g)) put(h.index, h[0].length, h[1] ? this.key(x, h[1], n + 1) : r[k] ? this.vals(r[k++], n + 1) : hole); }
      else if ((m = /^\.format\s*\(/.exec(rest))) { const r = list(rest.slice(m[0].length, stop(rest, m[0].length, ""))); let k = 0; for (const h of raw.matchAll(/\{(\w*)(?:[:!][^{}]*)?\}/g)) { const x = /^\D/.test(h[1]) ? r.map((y) => new RegExp(`^${esc(h[1])}\\s*=\\s*([\\s\\S]+)`).exec(y)?.[1]).find(Boolean) : r[h[1] ? +h[1] : k++]; put(h.index, h[0].length, x ? this.vals(x, n + 1) : hole); } }
      else if ((m = /^\.join\s*\(/.exec(rest))) { const x = rest.slice(m[0].length, stop(rest, m[0].length, "")).trim(), r = /^[[(]/.test(x) ? list(x.slice(1, -1)) : null; return r ? all(r.flatMap((y, i) => [...(i ? [[{ s: raw }]] : []), this.vals(y, n + 1)])) : hole; }
      ps.push([{ s: raw.slice(from) }]); return all(ps);
    }
    if (/^\[/.test(e)) { const z = stop(e, 1, ""); if (z === e.length - 1) return list(e.slice(1, z)).slice(0, 12).flatMap((x) => this.vals(x, n + 1)); } if (/^\{/.test(e)) { m = /\bdefault\s*:\s*/.exec(e); return m ? this.vals(e.slice(m.index + m[0].length, stop(e, m.index + m[0].length)), n + 1) : hole; }
    if (SAID.test(e)) return [{ s: ANSWER }];
    // a file that holds only the address
    if (/\b(?:open|readFileSync|readFile|Path|read_text|file_get_contents)\b/.test(e) && !/\b(?:JSON|json|yaml|toml|load|parse)\b/.test(e)) { const f = (/\b(?:open|readFileSync|readFile|Path|file_get_contents)\s*\(\s*["'`]([^"'`\n]{1,300})["'`]/.exec(e) || /["'`]([^"'`\n]{1,300})["'`]/.exec(e))?.[1], x = f && this.read(f); return x && x.t.length < 2000 ? x.t.split(/\s+/).filter(Boolean).slice(0, 12).map((s) => ({ s, o: isSecret(x.f) ? path.basename(x.f) : "file", dark: isSecret(x.f) })) : hole; }
    if ((m = /^([\s\S]+?)\??\.(?:strip|rstrip|lstrip|trim|trimEnd|toString|encode|decode|lower|toLowerCase|geturl|replace|replaceAll|href|origin|text|chomp)(?:\s*\([^()]*\))?$/.exec(e))) return this.vals(m[1], n + 1); if ((m = /^([\s\S]+)\.split\s*\([^()]*\)(?:\s*\[\d+\])?$/.exec(e))) return this.vals(m[1], n + 1).flatMap((x) => x.s.split(/[,;\s]+/).map((s) => ({ ...x, s })));
    if ((m = /^(?:os\.)?(?:getenv|environ\.get|environ\.setdefault)\s*\(|^(?:ENV\.fetch|Deno\.env\.get|config|env)\s*\(/.exec(e))) { const a = list(e.slice(m[0].length, stop(e, m[0].length, ""))), k = /^["'`](\w+)["'`]$/.exec(a[0] || "")?.[1], v = k ? this.env(k) : hole; return a[1] && v.every((x) => x.unset) ? this.vals(a[1].replace(/^default\s*=\s*/, ""), n + 1) : v; } if ((m = /^\$?ENV\{["']?(\w+)["']?\}$/.exec(e))) return this.env(m[1]);
    if ((m = /^(sys\.argv|process\.argv|Bun\.argv|Deno\.args|argv|ARGV|\$ARGV|\$argv)(?:\.slice\((\d)\))?(?:\s*\[\s*(\d+)\s*\])?$/.exec(e))) { if (!this.args || m[3] === undefined) return this.words(); const k = +m[3] + (+m[2] || 0) - (/^(process|Bun)/.test(m[1]) ? 2 : /^(sys|\$argv|argv)/.test(m[1]) ? 1 : 0); return this.args[k] === undefined ? UNSET : [this.word(this.args[k])]; }
    if ((m = /^[\w.]+\.get\s*\(\s*["']([\w.-]+)["']\s*,\s*["']([\w.-]+)["']\s*(?:,\s*fallback\s*=\s*([\s\S]+))?\)$/.exec(e)) && this.near.some((t) => /\bconfigparser\b/i.test(t))) return this.key("", m[2], n + 1);
    if ((m = /^([\s\S]+?)\s*(?:\?\.)?\[\s*["'`]([\w.-]+)["'`]\s*\]$/.exec(e)) || (m = /^([\s\S]+)\.get\s*\(\s*["'`]([\w.-]+)["'`]\s*(?:,\s*([\s\S]+))?\)$/.exec(e))) { const v = this.key(m[1], m[2], n + 1); return m[3] ? [...v.filter((x) => x.s !== HOLE), ...this.vals(m[3], n + 1)] : v; }
    if (/^[$@]?[\w$]+$/.test(e)) return this.ident(e.replace(/^[$@](?=\w)/, ""), n); if ((m = /^([\s\S]+?)\??\.(\w+)$/.exec(e)) && !/\)$/.test(e)) return this.key(m[1], m[2], n + 1); if ((m = /^([\s\S]+)\[\s*[\w-]+\s*\]$/.exec(e))) return this.vals(m[1], n + 1);
    if ((m = /^([\w.:$]+)\s*\(/.exec(e)) && stop(e, m[0].length, "") === e.length - 1) {
      const a = list(e.slice(m[0].length, -1)), f = m[1].split(/[.:]+/).at(-1); if (/^(URL|URI|parse|Url|str|String|Request|encodeURI|quote|input_url|HttpUrl|urlparse|Array|list|tuple)$/.test(f)) { const v = a[0] ? this.vals(a[0], n + 1) : hole; return a[1] && /^URL$/.test(f) && v.every((x) => !/^[a-z]+:/i.test(x.s)) ? join(this.vals(a[1], n + 1), v) : v; } if (f === "urljoin" && a[0]) return this.vals(a[0], n + 1);
      const h = this.heads.find((x) => x.name === f && x.t === this.cur) || this.heads.find((x) => x.name === f); if (h) { const s = h.t.slice(h.end, h.end + 2000), end = /\n(?=\S)/.exec(s.slice(1)), r = [...(/^\s*=>\s*[^{\s]/.test(s) ? [/^\s*=>\s*/.exec(s)[0].length] : []), ...[...s.slice(0, end ? end.index + 1 : undefined).matchAll(/\breturn[ \t]+/g)].slice(0, 4).map((x) => x.index + x[0].length)]; if (r.length) return this.within(h.t, () => r.flatMap((i) => this.vals(s.slice(i, stop(s, i)), n + 1))); }
    }
    return hole;
  }
}

module.exports = { Program, HOLE, list, stop, MOCK };
