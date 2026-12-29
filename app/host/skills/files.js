// Skills as files. They are Claude Code's own: <home>/skills/<name>/SKILL.md and commands/<name>.md, the same two in a project's .claude, and those of
// plugins. Kural keeps no copy: what stands on the disk is the list. Read again only when a file changed.
const fs = require("fs"), os = require("os"), path = require("path"), files = require("../core/files"), { within, real } = require("../claude/policy/paths"), { isSecret } = require("../core/secrets");
const MOST = 1 << 20, DEEP = 4, MANY = 2000;

/** Claude Code's own folder and its file, for the environment it is started with. */
const home = (env = process.env) => env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude");
const config = (env = process.env) => (env.CLAUDE_CONFIG_DIR ? path.join(env.CLAUDE_CONFIG_DIR, ".claude.json") : path.join(os.homedir(), ".claude.json"));

// ---------- the head of such a file: a few lines of YAML between "---". Only what Claude Code reads there is needed
const plain = (v) => { v = v.trim(); if (/^"(?:[^"\\]|\\.)*"$/.test(v)) try { return JSON.parse(v); } catch { return v.slice(1, -1); } if (/^'(?:[^']|'')*'$/.test(v)) return v.slice(1, -1).replace(/''/g, "'"); return v.replace(/\s+#.*$/, ""); };
function parse(text) {
  text = String(text).replace(/^\uFEFF/, "").replace(/\r\n/g, "\n"); const m = /^---[ \t]*\n(?:([\s\S]*?)\n)??---[ \t]*(?:\n|$)/.exec(text); if (!m) return { head: {}, body: text, raw: "" };
  const head = {}, l = (m[1] || "").split("\n"); for (let i = 0; i < l.length; i++) {
    const k = /^([A-Za-z][\w-]*):(?:[ \t]+(.*)|[ \t]*)$/.exec(l[i]); if (!k) continue; const more = []; while (i + 1 < l.length && (/^[ \t]+\S/.test(l[i + 1]) || /^- /.test(l[i + 1]) || (!l[i + 1].trim() && /^[ \t]+\S/.test(l[i + 2] || "")))) more.push(l[++i]);
    const v = (k[2] || "").trim(), block = /^([|>])[+-]?\d?$/.exec(v), in1 = more.map((x) => x.trim());
    head[k[1]] = block ? in1.join(block[1] === "|" ? "\n" : " ").replace(/ {2,}/g, "\n").trim() : !v && in1.length && in1.every((x) => x.startsWith("- ")) ? in1.map((x) => plain(x.slice(2))).join(", ") : plain([v, ...in1].join(" "));
  }
  return { head, body: text.slice(m[0].length), raw: m[1] || "" };
}
const yes = (v) => /^(true|yes|on)$/i.test(v || ""), no = (v) => /^(false|no|off)$/i.test(v || "");
/** What a skill would start by itself as it is read: !`command`, and blocks that begin with ```! */
const starts = (body) => [...body.matchAll(/(?:^|[\s(])!`([^`\n]+)`/g)].map((m) => m[1].trim()).concat([...body.matchAll(/^```!\s*\n([\s\S]*?)^```/gm)].map((m) => m[1].trim())).filter(Boolean).slice(0, 20);

const seen = new Map();      // file -> {at: its stamp, v}
function read(file) {
  let s; try { s = fs.statSync(file); } catch { seen.delete(file); return null; } if (!s.isFile() || s.size > MOST) return null; const at = `${s.mtimeMs} ${s.size}`, was = seen.get(file); if (was?.at === at) return was.v;
  const is = real(file); if (is !== path.resolve(file) && isSecret(is)) return null;      // a link to a file with a password is no skill: its text would go to the AI
  let text; try { text = fs.readFileSync(file, "utf8"); } catch { return null; } const { head, body } = parse(text), first = body.split("\n").map((l) => l.replace(/^#+\s*/, "").trim()).find(Boolean) || "", cmds = starts(body);
  const v = { say: String(head.description || first).replace(/\s+/g, " ").trim().slice(0, 400), hint: String(head["argument-hint"] || "").slice(0, 80), hand: !no(head["user-invocable"]), self: !yes(head["disable-model-invocation"]), body, ...(cmds.length ? { cmds } : {}) };
  if (seen.size > MANY) seen.clear(); seen.set(file, { at, v }); return v;
}
const list = (d) => { try { return fs.readdirSync(d, { withFileTypes: true }).filter((e) => !e.name.startsWith(".")).sort((a, b) => a.name.localeCompare(b.name)); } catch { return []; } };
const isDir = (d, e) => { if (e.isDirectory()) return true; if (!e.isSymbolicLink()) return false; try { return fs.statSync(path.join(d, e.name)).isDirectory(); } catch { return false; } };
/** The skills of one folder "skills". Its name is the folder's name: what stands in the head doesn't count (as Claude Code does it). */
const skillsIn = (d) => list(d).filter((e) => isDir(d, e)).map((e) => ({ name: e.name, file: path.join(d, e.name, "SKILL.md"), dir: path.join(d, e.name) }));
/** The older form: commands/<name>.md, in folders "folder:name". */
function commandsIn(d, pre = "", deep = 0) { return deep > DEEP ? [] : list(d).flatMap((e) => (isDir(d, e) ? commandsIn(path.join(d, e.name), `${pre}${e.name}:`, deep + 1) : /\.md$/i.test(e.name) ? [{ name: pre + e.name.slice(0, -3), file: path.join(d, e.name), dir: d, old: true }] : [])); }
const of = (d) => [...skillsIn(path.join(d, "skills")), ...commandsIn(path.join(d, "commands"))];

const json = (f) => { try { const v = JSON.parse(fs.readFileSync(f, "utf8")); return v && typeof v === "object" ? v : {}; } catch { return {}; } };
/** What Claude Code keeps for a folder, out of {folder: something}. It writes the folder's real name (a Mac's /var is a link), on Windows with "/", and there and on a Mac capitals don't count. */
function forDir(o, dir, platform = process.platform) {
  if (!dir || !o) return undefined; if (Object.hasOwn(o, dir)) return o[dir]; const P = platform === "win32" ? path.win32 : path, name = (d) => { d = P.resolve(String(d)); return platform === "linux" ? d : d.normalize("NFC").toLowerCase(); };
  let real = dir; try { real = fs.realpathSync.native(dir); } catch { /* it isn't there now */ } const l = [name(dir), name(real)]; return Object.entries(o).find(([k]) => l.includes(name(k)))?.[1];
}
/** The plugins that count: on in his own settings, or in those of a folder he trusts. -> [{id, name, dir}] */
function plugins(env, dirs = []) {
  const all = json(path.join(home(env), "plugins", "installed_plugins.json")).plugins || {}, on = Object.assign({}, ...[path.join(home(env), "settings.json"), ...dirs.flatMap((d) => [path.join(d, ".claude", "settings.json"), path.join(d, ".claude", "settings.local.json")])].map((f) => json(f).enabledPlugins || {})), out = [];
  for (const [id, l] of Object.entries(all)) { const x = (Array.isArray(l) ? l : []).find((p) => p?.installPath && (p.scope === "user" || !p.projectPath || dirs.some((d) => forDir({ [p.projectPath]: true }, d)))); if (x && on[id] === true && fs.existsSync(x.installPath)) out.push({ id, name: id.split("@")[0], dir: x.installPath }); }
  return out;
}
function ofPlugin(p) {
  const top = path.resolve(p.dir), m = json(path.join(p.dir, ".claude-plugin", "plugin.json")), own = (v) => (Array.isArray(v) ? v : [v]).filter((x) => typeof x === "string").map((x) => path.resolve(p.dir, x)).filter((x) => x === top || x.startsWith(top + path.sep));
  const l = [...of(p.dir), ...own(m.skills).flatMap((d) => (fs.existsSync(path.join(d, "SKILL.md")) ? [{ name: path.basename(d), file: path.join(d, "SKILL.md"), dir: d }] : skillsIn(d))), ...own(m.commands).flatMap((d) => (/\.md$/i.test(d) ? [{ name: path.basename(d).slice(0, -3), file: d, dir: path.dirname(d), old: true }] : commandsIn(d)))];
  return l.map((x) => ({ ...x, name: `${p.name}:${x.name}`, ...(within(x.dir, [top]) ? {} : { away: true }) }));      // away: a link leads out of the plugin. The skill is there, but its folder is none that Claude reads without a question (index.js, roots)
}
/** Everything there is. repos: the folders whose authors he trusts, [{id, name, dir}]; nothing of another one is even looked at.
 *  Two of one name: his own is the one that counts, as in Claude Code. */
function scan({ env, repos = [] }) {
  const out = [], had = new Set(), take = (l, more) => { for (const x of l) { const v = read(x.file); if (!v || had.has(`${more.from} ${x.name}`)) continue; const twin = out.some((o) => o.name === x.name); had.add(`${more.from} ${x.name}`); out.push({ id: x.file, ...x, ...more, ...v, ...(twin ? { twin } : {}) }); } };
  take(of(home(env)), { from: "own" }); for (const r of repos) take(of(path.join(r.dir, ".claude")), { from: "project", repo: r.id });
  for (const p of plugins(env, repos.map((r) => r.dir))) take(ofPlugin(p), { from: "plugin", plugin: p.name });
  return out;
}

// ---------- writing one
const NAME = /^[a-z0-9][a-z0-9-]{0,63}$/, TAKEN = /^(con|prn|aux|nul|com\d|lpt\d)$/;      // (names Windows can't make a folder of)
const nameOk = (n) => NAME.test(n) && !TAKEN.test(n);
const slug = (t) => { const s = String(t || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48).replace(/-+$/, ""); return nameOk(s) ? s : ""; };
const quoted = (t) => JSON.stringify(String(t).replace(/\s+/g, " ").trim());
/** The text of the file. old: how it was: everything in its head that the page doesn't show stays. */
function compose({ name, say, text, old = "" }) {
  const was = parse(old), say1 = `description: ${quoted(say)}`, body = `${String(text).replace(/\r\n/g, "\n").trim()}\n`; if (!old) return `---\nname: ${name}\n${say1}\n---\n\n${body}`;
  const l = was.raw ? was.raw.split("\n") : [], at = l.findIndex((x) => /^description:/.test(x)); if (at < 0) l.push(say1); else { let n = at + 1; while (n < l.length && (/^[ \t]/.test(l[n]) || !l[n].trim())) n++; l.splice(at, n - at, say1); }
  return `---\n${l.join("\n")}\n---\n\n${body}`;
}
module.exports = { home, config, forDir, parse, starts, read, scan, compose, nameOk, slug, json, write: files.write };
