// What a plugin runs on this computer, or whom it talks to: all of it, because he decides by it. Claude Code takes these from the plugin's manifest AND from the usual files,
// both count (seen with 2.1.358), so nothing one of them says may hide what the other does. What can't be read is said as well, never left out.
//   hooks/hooks.json (also `modules`: a program that sits in the middle of every step), .mcp.json (also packed ones, .mcpb), .lsp.json, monitors/monitors.json, bin/ (into the AI's PATH), settings.json
const LONG = 2000, parse = (t) => { try { return JSON.parse(String(t).replace(/^\uFEFF/, "")); } catch { return undefined; } }, obj = (v) => v && typeof v === "object" && !Array.isArray(v), list = (v) => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);
/** A command as it is, on one line: letters that can't be seen or turn the direction of writing are made visible, and a long one says that it goes on. */
const show = (s, max = LONG) => { const t = String(s).replace(/\s+/g, " ").trim().replace(/[\p{Cc}\p{Cf}]/gu, (c) => `\\u${c.codePointAt(0).toString(16).padStart(4, "0")}`); return t.length > max ? `${t.slice(0, max)} ... (${t.length - max} more letters)` : t; };
const rel = (p) => String(p).replace(/\\/g, "/").replace(/^\$\{CLAUDE_PLUGIN_ROOT\}\/*/, "").replace(/^(\.?\/+)+/, "").replace(/\/+$/, ""), unread = (f) => ({ name: show(f, 200), about: "Kural can’t read this file. Look at it before you trust the plugin.", detail: "", unread: true });

/** Of one kind: what the manifest says (written out, or files, or both) and the usual file. -> {had: [objects], rows: what can't be read, packed: other files it names} */
async function gather(reader, named, usual) {
  const has = new Set(reader.files), out = { had: [], rows: [], other: [] }, did = new Set(), behind = (f) => reader.links?.some((l) => f === l || f.startsWith(`${l}/`));
  const read = async (f) => { if (did.has(f)) return; did.add(f); const v = parse((has.has(f) && (await reader.read(f))) || ""); if (v && typeof v === "object") out.had.push(v); else out.rows.push(unread(f)); };
  for (const x of list(named)) if (typeof x === "string") { if (/\.json$/i.test(x) && !/^https?:/i.test(x)) await read(rel(x)); else out.other.push(x); } else if (x && typeof x === "object") out.had.push(x);
  for (const f of usual) if (has.has(f) || behind(f)) await read(f); return out;
}
/** Which steps or starts it is for, as Claude Code writes it ("Edit|Write", "mcp__github__.*", "startup"), in plain words. What Kural doesn't know stays as it is. */
const STEP = { Edit: "it changes a file", Write: "it changes a file", MultiEdit: "it changes a file", NotebookEdit: "it changes a file", Read: "it reads a file", Glob: "it looks for files", Grep: "it searches in files", LS: "it looks for files", Bash: "it runs a command", PowerShell: "it runs a command", BashOutput: "it reads what a command says", WebFetch: "it opens a web page", WebSearch: "it searches the web", Task: "it starts an agent", Agent: "it starts an agent", Skill: "it uses a skill", TodoWrite: "it writes its to-do list", ExitPlanMode: "its plan is ready",
  startup: "a chat is new", resume: "a chat goes on", clear: "a chat was emptied", compact: "a chat was shortened", manual: "you ask for it", auto: "it happens by itself", permission_prompt: "it asks you for something", idle_prompt: "it waits for you" };
const only = (l) => { const said = [...new Set(l.flatMap((m) => m.replace(/^\^?\(?|\)?\$?$/g, "").split("|")).map((x) => { x = x.trim(); const c = /^mcp__(.*)$/.exec(x), n = c && c[1].replace(/__.*$/, "").replace(/[.*+?()[\]\\]+/g, ""); return Object.hasOwn(STEP, x) ? STEP[x] : c ? (n ? `it uses the connector ${n}` : "it uses a connector") : `“${x}” is used`; }))]; return `Only when ${said.length > 1 ? `${said.slice(0, -1).join(", ")} or ${said.at(-1)}` : said[0]}`; };
const WHAT = { prompt: "a question to the AI", agent: "an agent" };
function hooks(h, from = "") {
  const map = obj(h.hooks) ? h.hooks : h.modules ? {} : h, rows = [];
  for (const [event, groups] of Object.entries(map)) {
    if (!Array.isArray(groups)) continue; const runs = [], when = [];
    for (const g of groups) { if (!obj(g)) continue; if (typeof g.matcher === "string" && g.matcher && g.matcher !== "*") when.push(show(g.matcher, 120)); for (const x of list(g.hooks)) if (obj(x)) runs.push(x.command ? show([x.command, ...list(x.args).filter((a) => typeof a === "string")].join(" ")) : x.url ? show(x.url) : WHAT[x.type] || show(x.type || "something Kural doesn’t know", 60)); }
    if (runs.length) rows.push({ name: show(event, 60), about: [when.length && when.length === groups.filter(obj).length && only(when), from].filter(Boolean).join(". "), detail: [...new Set(runs)].join("\n") });
  }
  for (const m of list(h.modules)) rows.push({ name: "", about: "A program that sees every step and can change it", detail: show(typeof m === "string" ? m : JSON.stringify(m)) }); return rows;
}
const env = (s) => (obj(s.env) ? Object.keys(s.env) : []).slice(0, 20).map((k) => show(k, 60)), line = (s) => show([s.command, ...list(s.args)].filter((x) => typeof x === "string").join(" "));
function servers(m) {
  const map = obj(m.mcpServers) ? m.mcpServers : m;
  return Object.entries(map).filter(([, s]) => obj(s) && (s.command || s.url)).map(([name, s]) => ({ name: show(name, 80), about: [s.command ? "Starts a program" : "Talks to a server", env(s).length && `with ${env(s).join(", ")}`, s.headersHelper && `asks the command ${show(s.headersHelper, 300)} for its key`].filter(Boolean).join(", "), detail: s.command ? line(s) : show(s.url) }));
}
const langs = (m) => Object.entries(obj(m.lspServers) ? m.lspServers : m).filter(([, s]) => obj(s) && s.command).map(([name, s]) => ({ name: show(name, 80), about: "Starts when the AI works on such a file", detail: line(s) }));
const watch = (m) => (Array.isArray(m) ? m : list(m.monitors || (m.command ? m : Object.values(m)))).filter((x) => obj(x) && x.command).map((x) => ({ name: show(x.name || "", 80), about: show(x.description || "", 300), detail: show(x.command) }));

/** reader: contents.js. mans: the plugin's manifests. texts: file -> its text, the skills and agents (one may bring hooks of its own). lost: manifests that can't be read. -> [{kind, runs: true, items: [{name, about, detail}]}] */
async function runs(reader, mans, texts = new Map(), lost = []) {
  const of = (k) => mans.flatMap((m) => list(m[k]));
  const [h, m, l, w, s] = await Promise.all([gather(reader, of("hooks"), ["hooks/hooks.json", "hooks.json"]), gather(reader, of("mcpServers"), [".mcp.json"]), gather(reader, of("lspServers"), [".lsp.json"]), gather(reader, [...mans.map((m) => m.experimental?.monitors).filter(Boolean).flatMap(list), ...of("monitors")], ["monitors/monitors.json"]), gather(reader, of("settings").filter(obj), ["settings.json"])]);
  const own = [...texts].flatMap(([f, t]) => { const head = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/.exec(String(t || ""))?.[1] || "", at = head.search(/^hooks:/m); if (at < 0) return []; const c = [...head.slice(at).matchAll(/^\s*-?\s*["']?command["']?\s*:\s*(.+)$/gm)].map((x) => show(x[1])); return [{ name: "", about: `While ${show(f, 200)} is used`, detail: c.join("\n") || "hooks of its own" }]; });
  const status = s.had.flatMap((x) => ["statusLine", "subagentStatusLine"].filter((k) => obj(x[k]) && x[k].command).map((k) => ({ name: "", about: "Writes a line in Claude Code’s own window", detail: show(x[k].command) })));
  const bin = reader.files.filter((f) => /^bin\/[^/]+$/.test(f)).map((f) => show(f.slice(4), 80));
  return [
    ["Hooks", [...h.had.flatMap((x) => hooks(x)), ...own, ...h.other.map((x) => ({ name: "", about: "A program that sees every step and can change it", detail: show(x) })), ...status, ...h.rows, ...lost.map(unread), ...s.rows]],
    ["Monitors", [...w.had.flatMap(watch), ...w.other.map((x) => unread(rel(x))), ...w.rows]],
    ["Connectors", [...m.had.flatMap(servers), ...m.other.map((x) => ({ name: show(rel(x).split("/").pop(), 80), about: "A packed connector. Kural can’t look into it", detail: show(x) })), ...m.rows]],
    ["Languages", [...l.had.flatMap(langs), ...l.other.map((x) => unread(rel(x))), ...l.rows]],
    ["Programs", bin.length ? [{ name: "", about: "The AI’s commands can call them by name", detail: bin.slice(0, 40).join("\n") + (bin.length > 40 ? `\nand ${bin.length - 40} more` : "") }] : []],
  ].filter(([, items]) => items.length).map(([kind, items]) => ({ kind, runs: true, items }));
}
module.exports = { runs, show, only };
