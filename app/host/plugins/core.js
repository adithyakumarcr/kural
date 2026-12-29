// Plugins: the skills, agents, hooks and connectors that Claude Code and Codex load. Each program has its own manager, and Kural runs that one. No host in here.
//   Claude: `claude plugin list --json --available` -> {installed, available}; `install|uninstall|enable|disable|update <id> --json --scope user|project|local` -> one JSON line,
//           outcome "ok" | "failed"; `marketplace list|add|remove|update --json`. The list has what every project of his installed for itself (projectPath): only this one's count.
//   Codex:  `codex plugin list --json --available`, `add|remove <id> --json`, `marketplace list|add|remove|upgrade --json`. It can't turn one off, and its list has no descriptions:
//           they come from each marketplace's catalogue and from the plugin's own manifest.
// Seen with Claude Code 2.1.358 and codex-cli 0.180.0 on folders of their own. Never through a shell; what comes from outside is checked before it is an argument.
const fs = require("fs"), os = require("os"), path = require("path"), contents = require("./contents"), clone = require("../projects/clone"), { show } = require("./runs");

const CAN = { claude: { turn: true, update: true, where: true }, codex: { turn: false, update: false, where: false } };
/** Marketplaces a program has without being told. */
const BUILT_IN = { "anthropic-plugin-directory": "Anthropic’s directory", "claude-plugins-official": "Anthropic’s directory" };
const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/, VERSION = /^[A-Za-z0-9][A-Za-z0-9.+_-]{0,63}$/, SCOPES = ["user", "project", "local"], SHA = /^[0-9a-f]{64}$/i;
/** "name@marketplace", never beginning with "-": that would be read as an option. */
const validId = (id) => { const l = String(id || "").split("@"); return l.length === 2 && l.every((x) => NAME.test(x)); };

const json = (t) => { try { return JSON.parse(String(t || "").trim()); } catch { return undefined; } };
/** The last line that is an object: Claude prints other lines before it. Codex prints one object over many lines. */
function lastJson(text) { for (const l of String(text || "").split(/\r?\n/).reverse()) if (l.trim()[0] === "{") { const v = json(l); if (v && typeof v === "object") return v; } const v = json(text); return v && typeof v === "object" ? v : null; }
const plain = (s) => String(s || "").replace(/\x1b\[[0-9;]*m/g, "").replace(/^\s*(?:[✘✔✓✗×!]|\[(?:ok|error)\])\s*/gim, "");
/** What went wrong, in the program's own words: one line. */
function why(r, other = "That didn’t work.") {
  if (r?.late) return "It took too long to answer.";
  const l = `${plain(r?.err)}\n${plain(r?.out)}`.split(/\r?\n/).map((x) => x.trim()).filter((x) => x && !/^[{}\]["]/.test(x) && !/^WARNING/i.test(x)), t = l.find((x) => /^error\b/i.test(x)) || l.at(-1) || other; return t.replace(/^error:\s*/i, "").replace(/^[a-z](?=[a-z]* )/, (c) => c.toUpperCase()).slice(0, 400);
}
const str = (v, max = 300) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : ""), who = (a) => str(typeof a === "string" ? a : a?.name, 120);
const web = (u) => (typeof u === "string" && /^https?:\/\/[^\s"<>]+$/i.test(u.trim()) ? u.trim().slice(0, 500) : "");
/** Where a plugin comes from, as an address he can open. */
function sourceUrl(s) {
  if (typeof s === "string") return web(s); if (!s || typeof s !== "object") return ""; const at = contents.githubOrigin(s); if (at) return contents.treeUrl(at);
  return web(str(s.url, 500).replace(/\.git$/i, ""));
}
function readJson(f, max = 1 << 20) { try { const s = fs.statSync(f); return s.isFile() && s.size <= max ? JSON.parse(fs.readFileSync(f, "utf8")) : null; } catch { return null; } }
const FILES = { claude: [".claude-plugin/plugin.json", "plugin.json"], codex: [".codex-plugin/plugin.json", ".claude-plugin/plugin.json", "plugin.json"] };
/** What a plugin says about itself. */
function manifest(dir, ai) {
  for (const f of dir ? FILES[ai] : []) { const m = readJson(path.join(dir, f)); if (m && typeof m === "object") return { version: str(m.version, 64), about: str(m.description, 2000), by: who(m.author), web: web(m.homepage) || web(typeof m.repository === "string" ? m.repository : m.repository?.url), licence: str(m.license, 60) }; }
  return {};
}
/** Is it the same folder? (On a Mac /var is a link, and capitals don't count there and on Windows.) */
function sameDir(a, b) { if (!a || !b) return false; const real = (x) => { try { return fs.realpathSync(x); } catch { return path.resolve(x); } }, [x, y] = [real(a), real(b)]; return process.platform === "linux" ? x === y : x.toLowerCase() === y.toLowerCase(); }
/** A folder inside another one, given from outside: "./plugins/x". "" when it leads out of it. */
function inside(root, rel) { if (typeof root !== "string" || !path.isAbsolute(root) || typeof rel !== "string" || !/^[\w./ -]*$/.test(rel) || path.isAbsolute(rel)) return ""; const to = path.resolve(root, rel); if (to !== path.resolve(root) && !to.startsWith(path.resolve(root) + path.sep)) return ""; try { const r = fs.realpathSync(to), base = fs.realpathSync(root); return fs.statSync(r).isDirectory() && (r === base || r.startsWith(base + path.sep)) ? r : ""; } catch { return ""; } }

/** One shape for both. key: a row (one plugin may be there for all projects and for this one). dir: where its files are on this computer. at: where they are on GitHub. */
function plugin(o) {
  const [name, market] = o.id.split("@"), scope = o.scope || "user";
  return { key: o.here && scope !== "user" ? `${o.id}#${scope}` : o.id, id: o.id, name: str(o.name, 128) || name, market, version: str(o.version, 64).replace(/-[0-9a-f]{7,40}$/i, "").replace(/^unknown$/, ""), about: str(o.about, 2000), by: str(o.by, 120), web: web(o.web), licence: str(o.licence, 60),
    here: !!o.here, on: !!o.here && o.on !== false, scope: o.here ? scope : "", fixed: !!o.here && !SCOPES.includes(scope) /* his company set it up: shown, left alone */, kept: !!o.kept, may: o.may !== false, dir: o.dir || "", from: web(o.from), at: o.at || null, ...(o.also ? { also: o.also } : {}) };
}
const byName = (a, b) => a.name.localeCompare(b.name) || a.key.localeCompare(b.key), unread = { why: "Its answer couldn’t be read. It may be newer than this Kural." };
/** What a marketplace itself says about its plugins: one may get hooks and connectors there, which its own files don't show. */
const ALSO = ["hooks", "mcpServers", "lspServers", "monitors", "skills", "agents", "commands"];
function catalogue(root) { const by = new Map(), c = typeof root === "string" ? [".claude-plugin/marketplace.json", ".agents/plugins/marketplace.json"].map((f) => readJson(path.join(root, f), 32 << 20)).find(Boolean) : null; for (const e of Array.isArray(c?.plugins) ? c.plugins : []) if (e && NAME.test(e.name || "")) { const l = ALSO.filter((k) => e[k]); by.set(e.name, { about: e.description, by: who(e.author), ...(l.length ? { also: Object.fromEntries(l.map((k) => [k, e[k]])) } : {}) }); } return by; }
function markets(listed, plugins) { const have = new Set(listed.map((m) => m.name)), more = [...new Set(plugins.map((p) => p.market))].filter((m) => !have.has(m) && m !== "skills-dir"); return [...more.map((name) => ({ name, label: BUILT_IN[name] || name, source: "", own: false })), ...listed]; }

/** p: {run(args, {cwd, ms}) -> {code, out, err, late}, cwd: the folder of the project or "", home: CODEX_HOME} -> {installed, available, markets, parts: those of Claude Code itself} or {why} */
async function listClaude(p) {
  const [l, m] = await Promise.all([p.run(["plugin", "list", "--json", "--available"], { ms: 120000 }), p.run(["plugin", "marketplace", "list", "--json"], { ms: 60000 })]); if (l.code) return { why: why(l) };
  const d = json(l.out), ml = json(m.out); if (!d || !Array.isArray(d.installed)) return unread; const roots = new Map(), says = new Map(), said = (id) => { const [name, mk] = id.split("@"); if (!says.has(mk)) says.set(mk, catalogue(roots.get(mk))); return says.get(mk).get(name)?.also; };
  const listed = (Array.isArray(ml) ? ml : []).filter((x) => x && NAME.test(x.name || "")).map((x) => { roots.set(x.name, x.installLocation); return { name: x.name, label: BUILT_IN[x.name] || x.name, source: str(x.repo || x.url || x.path || (typeof x.source === "string" ? x.source : ""), 300), own: true }; });
  const ok = d.installed.filter((x) => x && validId(x.id) && (!["project", "local"].includes(x.scope) || (p.cwd && sameDir(x.projectPath, p.cwd))));
  const parts = ok.filter((x) => x.id.endsWith("@builtin")).map((x) => plugin({ id: x.id, name: x.displayName, about: x.summary, here: true, on: x.enabled, kept: true }));
  const installed = ok.filter((x) => !x.id.endsWith("@builtin")).map((x) => { const dir = typeof x.readFromFolder === "string" && x.readFromFolder ? x.readFromFolder : str(x.installPath, 2000), m2 = manifest(dir, "claude"); return plugin({ id: x.id, name: x.displayName, version: x.version, here: true, on: x.enabled, scope: str(x.scope, 20), dir, kept: x.id.endsWith("@skills-dir"), also: said(x.id), ...m2, ...(x.version && x.version !== "unknown" ? { version: x.version } : {}) }); });
  const available = (Array.isArray(d.available) ? d.available : []).filter((x) => x && validId(x.pluginId)).map((x) => { const s = x.source, mk = x.pluginId.split("@")[1]; return plugin({ id: x.pluginId, name: x.name, version: x.version, about: x.description, by: who(x.author), web: x.homepage, dir: typeof s === "string" ? inside(roots.get(mk), s) : "", from: sourceUrl(s), at: contents.githubOrigin(s), also: said(x.pluginId) }); });
  return { installed: installed.sort(byName), available: available.sort(byName), parts: parts.sort(byName), markets: markets(listed, [...installed, ...available]) };
}
async function listCodex(p) {
  const [l, m] = await Promise.all([p.run(["plugin", "list", "--json", "--available"], { ms: 120000 }), p.run(["plugin", "marketplace", "list", "--json"], { ms: 60000 })]); if (l.code) return { why: why(l) };
  const d = json(l.out), ml = (json(m.out)?.marketplaces || []).filter?.((x) => x && NAME.test(x.name || "")) || [], about = new Map(); if (!d || !Array.isArray(d.installed)) return unread;
  for (const x of ml) for (const [n, e] of catalogue(x.root)) about.set(`${n}@${x.name}`, e);
  const one = (x, here) => {
    const [name, mk] = x.pluginId.split("@"), own = here && VERSION.test(String(x.version || "")) ? path.join(p.home, "plugins", "cache", mk, name, x.version) : "", local = x.source?.source === "local" && typeof x.source.path === "string" && path.isAbsolute(x.source.path) ? x.source.path : "", dir = [own, local].find((f) => f && fs.existsSync(f)) || "", mine = manifest(dir, "codex"), a = about.get(x.pluginId) || {};
    return plugin({ id: x.pluginId, name: x.name, version: x.version, ...mine, about: mine.about || a.about, by: mine.by || a.by, here, on: x.enabled, may: !x.installPolicy || x.installPolicy === "AVAILABLE", dir, from: sourceUrl(x.source), at: contents.githubOrigin(x.source), also: a.also });
  };
  const installed = d.installed.filter((x) => validId(x?.pluginId)).map((x) => one(x, true)), have = new Set(installed.map((x) => x.id)), available = (Array.isArray(d.available) ? d.available : []).filter((x) => validId(x?.pluginId) && !have.has(x.pluginId) && !x.installed).map((x) => one(x, false));
  return { installed: installed.sort(byName), available: available.sort(byName), parts: [], markets: markets(ml.map((x) => ({ name: x.name, label: x.name, source: str(x.marketplaceSource?.source, 300), own: true })), [...installed, ...available]) };
}
const list = (ai, p) => (ai === "claude" ? listClaude(p) : listCodex(p));

// ---------- a marketplace: owner/repo on GitHub, an https address, one over SSH (the program clones it with his own keys), or a folder on this computer
// (strict: no part may begin with "-", or ssh and git would take it for an option)
const SCP = /^([A-Za-z0-9][A-Za-z0-9._-]{0,63})@([A-Za-z0-9][A-Za-z0-9.-]{0,252}):([A-Za-z0-9._~+\/][A-Za-z0-9._~+\/-]{0,300})$/, SSH = /^ssh:\/\/(?:([A-Za-z0-9][A-Za-z0-9._-]{0,63})@)?([A-Za-z0-9][A-Za-z0-9.-]{0,252})(?::(\d{1,5}))?\/([A-Za-z0-9._~+][A-Za-z0-9._~+\/-]{0,300})$/;
function ssh(s) { let m = SCP.exec(s); if (m) return { user: m[1], host: m[2], port: "" }; m = SSH.exec(s); return m && !(+m[3] > 65535) ? { user: m[1] || "", host: m[2], port: m[3] || "" } : null; }
function place(s) {
  s = String(s || "").trim(); if (s === "~" || /^~[\\/]/.test(s)) s = path.join(os.homedir(), s.slice(1));
  if (/^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9._-]{1,100}$/.test(s) || /^https:\/\/[A-Za-z0-9.-]+(?::\d+)?\/[^\s"'<>]+$/.test(s) || ssh(s)) return { at: s };
  if (path.isAbsolute(s)) { try { if (fs.statSync(s).isDirectory()) return { at: s }; } catch { /* there is none */ } return { why: "That folder isn’t there." }; }
  return { why: "Write owner/repo for GitHub, a Git address, or the whole path of a folder." };
}
/** Why it couldn't be fetched, in the words the clone of a repository has (../projects/clone.js). Anything that isn't git's: as the program says it. */
function gitWhy(at, t) {
  if (path.isAbsolute(at) || !/fatal:|remote:|publickey|Host key|resolve host|Connection (refused|timed out)|Repository not found/i.test(t)) return t; const a = ssh(at), hint = !!a && /Host key verification failed|publickey/i.test(t);
  if (hint) return `${a.host} didn’t take your SSH key. Run “ssh -T ${a.port ? `-p ${a.port} ` : ""}${a.user ? `${a.user}@` : ""}${a.host}” in a terminal once, then add it again.`; return clone.why(t, /^https:/.test(at) || a ? at : `https://github.com/${at}`).replaceAll("'", "’");
}

// ---------- doing something. -> {ok, said} | {why} | {confirm: {command, sha}}
function claudeSays(r) {
  const v = lastJson(r.out); if (v?.outcome === "ok") return { ok: true, said: v }; const c = v?.shownCommand;      // its marketplace installs it with a command: a person must see it first
  if (c && SHA.test(String(c.sha256 || ""))) return { confirm: { sha: c.sha256, command: show([c.command, c.display, c.text].find((x) => typeof x === "string" && x.trim()) || JSON.stringify({ ...c, sha256: undefined })) } };
  return { why: str(v?.message, 400) || why(r) };
}
const codexSays = (r) => { const v = !r.code && lastJson(r.out); return v ? { ok: true, said: v } : { why: why(r) }; };
const WORD = { claude: { install: "install", remove: "uninstall", on: "enable", off: "disable", update: "update" }, codex: { install: "add", remove: "remove" } };
async function act(ai, p, what, { id, scope = "user", accept = "" }) {
  const w = WORD[ai]?.[what]; if (!w) return { why: "This program can’t do that." }; if (!validId(id)) return { why: "Kural can’t tell which plugin that is." };
  if (ai === "codex") return codexSays(await p.run(["plugin", w, "--json", "--", id], { ms: 300000 }));
  if (!SCOPES.includes(scope)) return { why: "Your company set this one up. Kural leaves it alone." }; if (scope !== "user" && !p.cwd) return { why: "Open the project and trust it, then change its plugins." };
  // (what a plugin keeps stays, so that Undo brings it back as it was. An older Claude Code doesn't know that word)
  if (what === "remove") { const r = await p.run(["plugin", w, id, "--json", "--keep-data", "--scope", scope], { ms: 300000 }); if (!/unknown option/i.test(r.err)) return claudeSays(r); }
  return claudeSays(await p.run(["plugin", w, id, "--json", "--scope", scope, ...(SHA.test(accept) && (what === "install" || what === "update") ? ["--accept-command", accept] : [])], { ms: 300000 }));
}
async function market(ai, p, what, at) {
  let to = at; if (what === "add") { const x = place(at); if (x.why) return x; to = x.at; } else if (!NAME.test(at)) return { why: "Kural can’t tell which one that is." };
  const r = await p.run(["plugin", "marketplace", what === "update" && ai === "codex" ? "upgrade" : what, "--json", "--", to], { ms: 300000 }), v = ai === "claude" ? claudeSays(r) : codexSays(r); if (what === "add" && v.why) v.why = gitWhy(to, v.why); return v;
}
/** `claude plugin details`: what it adds to every conversation, "~703 tokens", or "". */
const always = (text) => (/Always-on:\s*(~?[\d.,]+\s*k?)\s*tok/i.exec(plain(text))?.[1].trim() || "").replace(/^~?0$/, "");

module.exports = { CAN, NAME, validId, list, act, market, place, gitWhy, always, inside, sameDir, why, lastJson };
