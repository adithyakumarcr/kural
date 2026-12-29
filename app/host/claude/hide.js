// A value from a secret file is never written anywhere: a card, the chat, a notification and the log say its name instead, "ROBOT_HOST from .env"
// (tester 4D8). There is one place for it, the ctx that the whole engine writes with (index.js). Inside, everything keeps the real value:
// what the guard compares with his yes is the machine, not its name. His own words stay as he wrote them.
const fs = require("fs"), path = require("path"), { isSecret } = require("../core/secrets"), { where, urls } = require("./policy/hosts");
const PLAIN = /^(?:true|false|yes|no|on|off|null|none|nil|undefined|auto|info|debug|warn|error|development|production|staging|testing|test|dev|prod|localhost|\d{1,5}|\d+\.\d+|0\.0\.0\.0)$/i;
const KEEPS = /pass|secret|token|key|cred|auth|host|addr|_?ip$|url|uri|dsn|server|robot|controller|plc/i, PAIR = /^[ \t]*(?:export[ \t]+|set[ \t]+|-[ \t]+)?["']?([A-Za-z_][\w.:/-]{0,80}?)["']?[ \t]*(?:=|:(?=[ \t"']))[ \t]*(.*)$/gm;
// A word that is a name of its own (DB_HOST=postgres, APP_NAME=cell2) would tear holes into every sentence: only what is meant to be kept, or a machine.
const TIGHT = /pass|secret|token|(?:^|_)key$|robot|controller|plc|cell|machine/i, COMMON = /^(?:postgres(?:ql)?|mysql|mariadb|mongo(?:db)?|redis|valkey|kafka|rabbitmq|database|root|admin|user|username|guest|password|changeme|change-me|example|secret|token|localhost|(?:www\.)?example\.(?:com|org|net))$/i;
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), ENV = /(^|[\\/])[^\\/]*\.env(\.[^\\/]+)?$/i, MOST = 1 << 18;
/** The fields that hold words for him. Everything else (ids, paths of files, names of repositories) is left alone. */
const WORDS = new Set("t s sub now why cmd code out raw text add steps qs q head opts cmds buttons done title ended l msg note".split(" "));

/** What must not be written, of one file: [[value, name]]. */
function values(f, text) {
  const file = path.basename(f), env = ENV.test(f), l = [], put = (v, key) => {
    v = v.trim(); const name = key ? `${key} from ${file}` : file, here = (h) => where(h) === "here"; if (v.length < 4 || PLAIN.test(v)) return; for (const h of urls(v)) if (h && !here(h) && !/[$`{]/.test(h) && (env || where(h) === "near")) l.push([h.replace(/^\[|\]$/g, ""), name]);
    const who = /:\/\/([^/?#\s'"@]+)@/.exec(v)?.[1], pass = who?.slice(who.indexOf(":") + 1); if (pass && pass.length > 3 && !PLAIN.test(pass)) l.push([pass, name]); if (/^[a-z][\w+.-]*:\/\//i.test(v)) { const h = urls(v)[0]; if (!who && (!h || here(h) || (!env && where(h) !== "near"))) return; }
    const alone = v.replace(/:\d{1,5}$/, ""); if (/^(?:127\.|localhost$|::1$)/.test(alone)) return; if (/^(?:\.{0,2}[\\/]|~)/.test(v) && !/pass|secret|token/i.test(key || "")) return;
    const address = /^\[?[\w:.-]+\]?(?::\d+)?$/.test(alone) && /[.:]/.test(alone) && where(alone) === "near"; if (/^[A-Za-z_ -]+$/.test(v) ? !TIGHT.test(key || "") : key && !KEEPS.test(key) && !address && !(v.length > 11 && /\d/.test(v) && /[A-Za-z]/.test(v) && !/\s/.test(v))) return; l.push([v, name]); if (alone !== v && alone.length > 3) l.push([alone, name]);
  };
  let pairs = 0; for (const m of text.matchAll(PAIR)) { pairs++; const v = /^"((?:\\.|[^"\\])*)"|^'([^']*)'|^([^#\r\n]*?)(?:\s+#.*|,)?\s*$/.exec(m[2]); if (v) put(v[1] ?? v[2] ?? v[3], m[1]); }
  if (!pairs) for (const w of text.split(/\s+/).slice(0, 400)) if (w.length > 5 && !/^-+/.test(w)) put(w, ""); return l;
}
function makeHide() {
  const { secrets } = require("./policy/scripts"), seen = new Map(), names = new Map(); let re = null, long = 0;
  function add(list) {
    let n = 0; for (const [v, name] of list) if (v && !names.has(v) && !COMMON.test(v) && names.size < 3000) { names.set(v, name); n++; } if (!n) return;
    const l = [...names.keys()].sort((a, b) => b.length - a.length); long = Math.min(4096 /* a key in one line, a token */, l[0].length); re = new RegExp(`(?<![A-Za-z0-9])(?:${l.map(esc).join("|")})(?![A-Za-z0-9])`, "g");
  }
  /** One secret file, as it is now. What stood in it before stays hidden. */
  function learn(f) {
    try { const s = fs.statSync(f), k = `${s.size} ${s.mtimeMs}`; if (!s.isFile() || seen.get(f) === k) return; seen.set(f, k); if (s.size > MOST) return; add(values(f, fs.readFileSync(f, "utf8"))); } catch { /* not there, or not his to read */ }
  }
  /** The secret files of these folders (not below them), and the ones that were read meanwhile. */
  function look(dirs = [], files = []) { for (const d of new Set(dirs)) { let l = []; try { l = fs.readdirSync(d); } catch { continue; } for (const n of l) if (n !== ".git" && isSecret(n)) learn(path.join(d, n)); } for (const f of files) if (!/[\\/]\.git[\\/]/.test(f) && isSecret(f)) learn(f); }
  /** What the policy read meanwhile. */
  function fresh() { if (secrets.files.size) { const l = [...secrets.files]; secrets.files.clear(); look([], l); } if (secrets.hosts.size) { const l = [...secrets.hosts]; secrets.hosts.clear(); add(l.map(([v, n]) => [v, n || "an address from a secret file"])); } }
  const text = (t) => (re && t.length > 3 ? t.replace(re, (v) => names.get(v) || "") : t);
  function all(x, words = false) {
    fresh();
    if (!re) return x; if (typeof x === "string") return words ? text(x) : x; if (Array.isArray(x)) return x.map((y) => all(y, words)); if (!x || typeof x !== "object") return x; if (x.k === "me") return x;
    return Object.fromEntries(Object.entries(x).map(([k, y]) => [k, k === "draft" || k === "chips" ? y : k === "buttons" && Array.isArray(y) ? y.map(([t, key]) => [all(t, true), key]) : typeof y === "object" ? all(y, WORDS.has(k)) : all(y, WORDS.has(k))]));
  }
  /** Of a text that is still being written: how much may go out now. The end stays when a value may begin there. */
  function until(t) { if (!re) return t.length; for (let i = Math.max(0, t.length - long); i < t.length; i++) { if (i && /[A-Za-z0-9]/.test(t[i - 1]) && /[A-Za-z0-9]/.test(t[i])) continue; const s = t.slice(i); for (const v of names.keys()) if (v.startsWith(s)) return i; } return t.length; }
  /** The same ctx, but what is written with it goes through here. */
  function exit(ctx) {
    const c = ctx.chats, me = (id, item) => (typeof id === "string" ? c.get(id) : id)?.items.find((i) => i.id === item)?.k === "me", chats = Object.create(c, Object.fromEntries(Object.entries({
      ev: (id, e, sure) => c.ev(id, e.k === "set" && me(id, e.id) ? e : all(e), sure), add: (id, item, sure) => c.add(id, all(item), sure), set: (id, set) => c.set(id, "title" in set && set.named === "his" ? { ...all(set), title: set.title } : all(set)),
    }).map(([k, value]) => [k, { value }])));
    return Object.create(ctx, { chats: { value: chats }, log: { value: (t, ...more) => fresh() || ctx.log(typeof t === "string" ? text(t) : t, ...more) }, emit: { value: (k, x) => ctx.emit(k, all(x)) } });
  }
  return { look, text, all, until, exit, fresh };
}
module.exports = { makeHide, values };
