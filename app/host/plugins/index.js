// Settings > Plugins: what Claude Code and Codex have installed, what their marketplaces offer, and what a plugin would bring and run, read before it is installed (contents.js).
// The programs' own commands do it all (core.js). Nothing is asked of a folder he doesn't trust: without that, only what counts for all projects is listed and changed.
// A change reaches the open chats of Claude with their next message (event "claude:setup"). Kural's chats with ChatGPT run without plugins (../chatgpt/process.js).
const os = require("os"), path = require("path"), core = require("./core"), contents = require("./contents"), kids = require("../claude/kids"), { killTree } = require("../claude/killtree"), { findClaude, cleanEnv } = require("../claude/find"), { held, HELD } = require("../core/hold"), ai = require("../ai/run");
const FRESH = 60000, BIG = 64 << 20, WORK = { install: "Installing", remove: "Removing", on: "Turning on", off: "Turning off", update: "Updating" }, NAMES = { claude: "Claude Code", codex: "Codex" };
const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;

/** Runs a program to its end: {code, out, err, late}. (kids.run keeps only the last megabyte, and Anthropic's directory is longer than that.) */
const run = (start) => (args, { ms }) => new Promise((done) => {
  const p = start(args), out = []; let err = "", size = 0, late = false, over = false; const end = (code, more = "") => { if (over) return; over = true; clearTimeout(t); done({ code: code ?? 1, out: Buffer.concat(out).toString("utf8"), err: err || more, late }); }, t = setTimeout(() => { late = true; killTree(p); end(1); }, ms);
  p.stdout.on("data", (d) => { if ((size += d.length) <= BIG) out.push(d); }); p.stderr.setEncoding("utf8").on("data", (d) => (err = (err + d).slice(-65536))); p.on("error", (e) => end(1, e.message)); p.on("close", (c) => end(c));
});
/** What a plugin brings, in words. */
function brings(d) {
  const n = (k) => d.groups.find((g) => g.kind === k)?.items.length || 0, l = [[n("Skills") + n("Commands"), "skill", "skills"], [n("Agents"), "agent", "agents"], [n("Connectors"), "connector", "connectors"]].filter(([x]) => x).map((x) => many(...x));
  if (n("Languages")) l.push("checks code"); if (n("Hooks") + n("Monitors")) l.push("runs commands by itself"); return l.join(", ");
}

module.exports = (ctx) => {
  const kept = new Map(), seen = new Map(), remote = new Map(), chain = {}, fetchImpl = ctx.options.plugins?.fetch;      // kept: ai + folder -> {t, job}. seen: an installed one's folder and version -> what it brings
  ctx.S.plugins = { claude: { n: 0, busy: {} }, codex: { n: 0, busy: {} } };
  const set = (a, x) => ctx.set("plugins", { ...ctx.S.plugins, [a]: { ...ctx.S.plugins[a], ...x } });
  const busy = (a, key, word) => { const b = { ...ctx.S.plugins[a].busy }; if (word) b[key] = word; else delete b[key]; set(a, { busy: b }); };
  /** The folder Claude would start in for this project, if he trusts it: the plugins a project has for itself count only there. */
  const folder = (id) => { const r = (ctx.S.projects.find((p) => p.id === id)?.repos || []).filter((x) => !x.missing)[0]; return r?.trust === "yes" ? r.dir : ""; };
  function program(a, project) {
    if (!core.CAN[a]) throw ctx.no("wrong", "This AI has no plugins."); const cwd = a === "claude" ? folder(project) : "", x = a === "claude" ? { bin: ctx.areas.claude?.account.bin() || "", env: cleanEnv(ctx.areas.claude?.account.env) } : ctx.areas.ai?.program("codex") || { bin: "" };
    if (!x.bin) throw ctx.no("missing", `${NAMES[a]} isn’t on this computer yet.`); if (held(x.bin, a === "claude" ? findClaude("") : ai.find("codex"))) throw ctx.no("test", HELD);
    const at = cwd || os.tmpdir(), start = a === "claude" ? (args) => kids.spawn(x.bin, args, { cwd: at, env: x.env, stdio: ["ignore", "pipe", "pipe"] }) : (args) => ai.start(x.bin, args, { cwd: at, env: x.env, stdin: "ignore" });
    return { run: run(start), cwd, home: x.env?.CODEX_HOME || path.join(os.homedir(), ".codex") };
  }
  async function all(a, project, anew) {
    const p = program(a, project), k = `${a} ${p.cwd}`, was = kept.get(k); if (was && !anew && Date.now() - was.t < FRESH) return was.job;
    const job = core.list(a, p).then(async (v) => { if (v.why) throw ctx.no("list", `${NAMES[a]} couldn’t list its plugins. ${v.why}`); await Promise.all(v.installed.map(async (x) => { x.brings = brings(await look(x).catch(() => ({ groups: [] }))); })); return v; });
    kept.set(k, { t: Date.now(), job }); job.catch(() => { if (kept.get(k)?.job === job) kept.delete(k); }); return job;
  }
  const look = async (x) => { const k = `${x.dir} ${x.version}`; if (!x.dir) return { groups: [] }; if (x.here && seen.has(k) && x.market !== "skills-dir") return seen.get(k); const d = await contents.fromFolder(x.dir, x.also); if (x.here) seen.set(k, d); return d; };
  /** What the page gets of one: no folders of his. */
  const row = ({ dir, at, also, ...x }) => ({ ...x, about: x.about.slice(0, 400) });
  const find = async (a, project, key) => { const v = await all(a, project), x = [...v.installed, ...v.parts, ...v.available].find((y) => y.key === key); if (!x) throw ctx.no("gone", "This plugin is not in the list any more."); return x; };
  /** One after another: each writes the program's settings. */
  const turn = (a, f) => { const p = (chain[a] || Promise.resolve()).then(f, f); chain[a] = p.catch(() => {}); return p; };
  function changed(a) { for (const k of kept.keys()) if (k.startsWith(`${a} `)) kept.delete(k); seen.clear(); set(a, { n: ctx.S.plugins[a].n + 1 }); if (a === "claude") { ctx.fire("claude:setup"); ctx.emit("skills", {}); } }

  return {
    handlers: {
      "plugins.list": async ({ ai: a, project, anew }) => { const v = await all(a, project, anew); return { installed: v.installed.map(row), parts: v.parts.map(row), markets: v.markets.map((m) => ({ ...m, n: v.available.filter((x) => x.market === m.name).length })), can: { ...core.CAN[a], where: core.CAN[a].where && !!folder(project) } }; },
      "plugins.find": async ({ ai: a, project, q, market = "", n = 30 }) => {
        const v = await all(a, project), w = q.toLowerCase().trim().split(/\s+/).filter(Boolean), here = new Set(v.installed.map((x) => x.id));
        const rank = (x) => { const name = x.name.toLowerCase(), t = `${name} ${x.about} ${x.by}`.toLowerCase(); if (!w.every((y) => t.includes(y))) return 0; return !w.length ? 1 : name === w.join("-") || name === w.join(" ") ? 5 : name.startsWith(w[0]) ? 4 : w.every((y) => name.includes(y)) ? 3 : name.includes(w[0]) ? 2 : 1; };
        const l = v.available.filter((x) => (!market || x.market === market) && !here.has(x.id)).map((x) => [rank(x), x]).filter(([r]) => r).sort((x, y) => y[0] - x[0]); return { list: l.slice(0, Math.min(n, 300)).map(([, x]) => row(x)), of: l.length };
      },
      "plugins.look": async ({ ai: a, project, key }) => {
        const x = await find(a, project, key), d = x.dir ? await look(x) : x.at ? await contents.fromGitHub(x.at, { cache: remote, fetchImpl, also: x.also }) : { error: x.here ? "Kural can’t find its files." : "Kural can’t look into this one before it is installed." }, groups = d.groups || [];
        const parts = groups.map((g) => ({ kind: g.kind, ...(g.runs ? { runs: true } : {}), items: g.items.slice(0, 200).map((i) => ({ name: i.name, about: i.about || "", runs: i.detail || "" })) })), m = d.manifest || {};
        const always = a === "claude" && x.here && !x.kept ? core.always((await program(a, project).run(["plugin", "details", x.id], { ms: 30000 })).out) : "";
        return { p: { ...row(x), about: x.about || m.description || "", by: x.by || m.author || "", version: x.version || m.version || "", licence: x.licence || m.license || "" }, parts, runs: groups.some((g) => g.runs), always, ...(d.error ? { why: d.error } : {}), ...(d.truncated ? { cut: true } : {}) };
      },
      "plugins.do": async ({ ai: a, project, key, what, scope, accept }) => {
        const p = program(a, project), x = await find(a, project, key), at = x.here ? x.scope : scope || "user"; if (ctx.S.plugins[a].busy[key]) throw ctx.no("busy", "Kural is at it already."); if (x.fixed || (x.kept && !["on", "off"].includes(what))) throw ctx.no("fixed", x.fixed ? "Your company set this one up. Kural leaves it alone." : "This one isn’t from a marketplace. Its folder is the plugin.");
        busy(a, key, WORK[what]); try {
          const r = await turn(a, () => core.act(a, p, what, { id: x.id, scope: at, accept })); if (r.confirm) return r; if (r.why) throw ctx.no("program", r.why); changed(a); const s = r.said || {}, news = s.updateOutcome === "up_to_date" ? "is up to date" : `is now ${String(s.newVersion || "up to date").slice(0, 40)}`;
          return { t: `${x.name} ${{ install: "is installed", remove: "is removed", on: "is on", off: "is off", update: news }[what]}` };
        } finally { busy(a, key, ""); }
      },
      "plugins.market": async ({ ai: a, project, what, at }) => {
        const p = program(a, project), key = `market ${at}`; if (ctx.S.plugins[a].busy[key]) throw ctx.no("busy", "Kural is at it already."); busy(a, key, { add: "Fetching", remove: "Removing", update: "Updating" }[what]);
        try { const r = await turn(a, () => core.market(a, p, what, at)); if (r.why) throw ctx.no("program", r.why); changed(a); return { name: String(r.said?.marketplace || r.said?.marketplaceName || "") }; } finally { busy(a, key, ""); }
      },
    },
  };
};
