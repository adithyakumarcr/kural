// What a tool does, in plain words, and the cards that ask for it.
const path = require("path"), os = require("os"), { expand } = require("./policy/paths"), { inside } = require("../projects/paths"), { TOOL: THERE } = require("./policy/computer"), { teamTool } = require("./policy/agents"), { browserTool } = require("./policy/browser");
const FILES = new Set(["Edit", "MultiEdit", "Write", "NotebookEdit"]), LOOKS = new Set(["Grep", "Glob", "LS"]);
const base = (p) => String(p || "").split(/[\\/]/).filter(Boolean).pop() || "", site = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return "a page"; } }, short = (t, n = 60) => { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
const server = (tool) => { const m = /^mcp__(.+?)__(.+)$/.exec(tool); return m ? { who: m[1].replace(/^claude_ai_/, "").replace(/[_-]+/g, " "), what: m[2] } : null; };
const fileOf = (i) => i.file_path || i.notebook_path || "", times = (n, one, many) => (n === 1 ? one : many.replace("#", n));

/** What it does now: "Reading a.py" */
function now(tool, i = {}) {
  if (tool === "Read") return `Reading ${base(i.file_path)}`; if (LOOKS.has(tool)) return i.pattern ? `Searching for ${short(i.pattern, 40)}` : "Searching"; if (tool === "Write") return `Writing ${base(i.file_path)}`; if (FILES.has(tool)) return `Changing ${base(fileOf(i))}`;
  { const t = teamTool(tool); if (t) return { start_agents: "Starting agents", wait_for_agents: "Waiting for the agents", tell_agent: `Telling ${short(i.name, 40)}`, stop_agent: `Stopping ${short(i.name, 40)}`, read_report: `Reading the report of ${short(i.name, 40)}`, start_conversation: "Bringing them together", lead_conversation: "Looking after the conversation", message_agents: `Writing to ${/^all$/i.test(i.to) ? "the others" : short(i.to, 40)}` }[t]; }
  { const t = browserTool(tool); if (t) return { browser_open: i.go === "close" ? "Closes the page" : i.url ? `Opens ${short(i.url, 60)}` : "Opens a page", browser_look: "Reads the page", browser_act: "Works in the page" }[t]; }
  if (THERE.test(tool)) return { run_command: `Running ${short(i.command, 40)}`, read_file: `Reading ${base(i.path)}`, write_file: `Writing ${base(i.path)}`, list_dir: "Looking at a folder" }[THERE.exec(tool)[1]];
  if (tool === "Bash") return i.description ? short(i.description) : `Running ${short(i.command, 40)}`; if (tool === "WebSearch") return "Searching the web"; if (tool === "WebFetch") return `Reading ${site(i.url)}`; if (tool === "Skill") return `Using ${short(i.skill || i.command || "a skill", 40)}`; const m = server(tool); return m ? `Using ${m.who}` : "Working";
}
/** Counts what one step did, so that "Read 3 files, searched twice" grows in one line. */
class Tally {
  constructor() { this.read = new Set(); this.changed = new Set(); this.looks = 0; this.cmds = []; this.web = 0; this.with = new Set(); }
  add(tool, i, where) { if (tool === "Read") this.read.add(where); else if (LOOKS.has(tool)) this.looks++; else if (FILES.has(tool)) this.changed.add(where); else if (/^Web/.test(tool)) this.web++; else if (tool === "Skill") this.with.add(short(i.skill || i.command || "a skill", 40)); else { const m = server(tool); if (m) this.with.add(m.who); } }
  /** A command that only looked: no line of its own, but he can see which it was. */
  ran(cmd, repo) { this.cmds.push({ cmd: String(cmd).slice(0, 4000), repo }); }
  words() {
    const l = []; if (this.read.size) l.push(times(this.read.size, "read 1 file", "read # files")); if (this.looks) l.push(times(this.looks, "searched", this.looks === 2 ? "searched twice" : "searched # times")); if (this.cmds.length) l.push(times(this.cmds.length, "ran 1 command", "ran # commands")); if (this.web) l.push(times(this.web, "looked on the web", "looked # times on the web"));
    if (this.with.size) l.push(`used ${[...this.with].join(", ")}`); if (this.changed.size) l.push(times(this.changed.size, "changed 1 file", "changed # files")); const t = l.join(", "); return t && t[0].toUpperCase() + t.slice(1);
  }
  /** f: what it read. What it changed stands in the answer's own list of files; w: only what that list never names, files outside the project. */
  more() { const w = [...this.changed].filter((p) => /^([~/\\]|[A-Za-z]:)/.test(p)); return { f: [...this.read].filter((p) => p && !this.changed.has(p)), ...(w.length ? { w } : {}), ...(this.cmds.length ? { cmds: [...this.cmds] } : {}) }; }
}
/** "cd /x/cell-api && npm test" -> {cwd: "/x/cell-api", cmd: "npm test"} */
function command(cmd, cwd) { const m = /^\s*cd\s+("[^"]+"|'[^']+'|[^\s;&|]+)\s*&&\s*/.exec(cmd || ""); if (!m || /[$`]/.test(m[1])) return { cwd, cmd: String(cmd || "").trim() }; return { cwd: path.resolve(cwd, expand(m[1].replace(/^["']|["']$/g, ""))), cmd: cmd.slice(m[0].length).trim() }; }
const home = (p) => { const r = path.isAbsolute(p) ? inside(os.homedir(), p) : null; return r === null ? p : r ? `~${path.sep}${r}` : "~"; };

/** The lines a file tool would change: [{p, l: [["-", text], ["+", text]]}], as on the demo's cards. */
function lines(tool, i, where) {
  const rows = (s, t) => (t ? String(t).split("\n").map((x) => [s, x]) : []), l = tool === "Write" ? rows("+", i.content) : tool === "NotebookEdit" ? rows("+", i.new_source) : (i.edits || [i]).flatMap((e) => [...rows("-", e.old_string), ...rows("+", e.new_string)]); return [{ p: where, l }];
}
const and = (l) => (l.length > 1 ? `${l.slice(0, -1).join(", ")} and ${l.at(-1)}` : l[0]);
/** The machines a command goes to, as he reads them. open: there may be one more that Kural can't name. */
const to = ({ l, open }) => and([...l.slice(0, 3), ...(l.length > 3 ? [`${l.length - 3} more`] : []), ...(open ? ["maybe another one"] : [])]);
/** What stays in the chat when he sent something to a machine: which command, where to, when. */
const clock = (t) => { const d = new Date(t); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; }, code = (t) => (/`/.test(t) ? t : `\`${t}\``);
function sent(tool, i, v, repo, when = Date.now()) { const at = clock(when), m = server(tool); if (v.computer) return `Sent to ${v.computer.name} at ${at}: ${THERE.exec(tool)[1] === "write_file" ? `the file \`${short(i.path, 200)}\`` : code(short(i.command || i.path, 300))}`; return tool === "Bash" && v.only && !v.into && v.to?.l.length ? `Started a container at ${at} that may reach ${to(v.to)}: ${code(short(i.command, 300))}` : tool === "Bash" && v.box && (v.into || !v.to?.l.length) ? `${v.into ? `Ran in the container ${v.into}` : "Started a container"} at ${at}: ${code(short(i.command, 300))}` : tool === "Bash" ? `Sent ${v.to?.l.length ? `to ${to(v.to)}` : `from ${repo}`} at ${at}: ${code(short(i.command, 300))}` : m ? `Sent to ${m.who} at ${at}: ${m.what.replace(/[_-]+/g, " ")}` : `Opened ${site(i.url)} at ${at}: ${short(i.url, 200)}`; }
/** Under a command of which one part went and another didn't: both, so that he can rely on it at the machine. no: ["10.0.0.9:30013"] */
function both(sent, no) { const hosts = new Set((sent?.l || []).map((x) => x.replace(/:\d+( \(UDP\))?$/, ""))), l = no.map((x) => { const m = /^(.*):(\d+(?: \(UDP\))?)$/.exec(x); return m && hosts.size === 1 && hosts.has(m[1]) ? `port ${m[2]}` : x; }); return `${sent?.l.length ? `Sent to ${to(sent)} at ${clock(sent.at)}. ` : ""}Nothing went to ${and(l)}: you said no.`; }
const opened = (i, s) => `A connection to ${to(s)} was opened at ${clock(s.at)}, but the command ended with an error after it had waited for you. Look at the machine whether anything arrived: ${code(short(i.command, 300))}`;
/** He said yes, and Kural saw nothing go there. */
const unseen = (i, { to: t, at }) => `You allowed this${t.l.length ? ` for ${to(t)}` : ""} at ${clock(at)}. Kural saw no program like ssh start, so it can’t tell whether anything was sent: ${code(short(i.command, 300))}`;
/** The guard stopped a program. cmd: the command it was in. card: the machines he had said yes to. */
/** Its own words, for Claude (guard.js, say): he reads them once, in what the chat says about it. */
const GUARDS = /Kural stopped [\w.-]+\.[^]{40,1500}?\basks\W{1,24}for\W{1,24}all\W{1,24}of\W{1,24}it\b\.?/g;
/** The output without it, also when a program printed it itself, with something in front or cut into several strings (tester 4D9). */
function unguard(l) { l = l.filter((x) => !/^\s*Kural (?:sent nothing to|did not start) .+ Don't try another way\.\s*$/.test(x)); const t = l.join("\n"); if (!/Kural stopped /.test(t)) return l; return t.replace(GUARDS, "\0").split("\n").filter((x) => !x.includes("\0") || /[^\0\s"'`+,;\\]/.test(x.replace(/\\n|\b(?:stderr|message|Error)\s*:/g, ""))).map((x) => x.replaceAll("\0", "")); }
const halted = (prog, v) => `Kural stopped ${prog}${v.to?.l.length ? ` to ${to(v.to)}` : ""}`;
function stopped(prog, v, cmd = "", card = null) { return `${halted(prog, v)}: ${v.main || (card ? `the card said ${card.l.length ? to(card) : "nothing of it"}.` : "nothing goes to another computer without your yes.")}${cmd ? ` It was in ${code(short(cmd, 300))}` : ""}`; }
/** The button says what it allows: the kind, not only the call on the card (../policy: allowKind). */
const every = (tool) => (tool === "Bash" ? "Always run commands in this chat" : /^Web/.test(tool) ? "Always read the web in this chat" : /^Browser/.test(tool) ? "Always use the browser in this chat" : server(tool) ? `Always use ${server(tool).who} in this chat` : "Always in this chat");
/** The card for the other computer this chat works on. A command and a write show all of it. */
function there(what, i, v) {
  const n = v.computer.name, why = v.risky?.why || "", p = String(i.path || "~").replace(/`/g, "'"), code = what === "write_file" ? { code: [{ p: `${n}: ${p}`, l: String(i.content ?? "").split("\n").map((x) => ["+", x]) }] } : what === "run_command" ? { code: String(i.command || "").trim() } : {};
  if (v.remote) return { t: what === "write_file" ? `Write \`${p}\` on ${n}?` : `Send this to ${n}?`, s: why, ...(what === "read_file" ? { code: `cat ${p}` } : code), buttons: [[`Send to ${n}`, "yes"], ["Not now", "no"]] };
  if (what === "run_command" || what === "write_file") return { t: what === "write_file" ? `Write \`${p}\` on ${n}?` : `Run this on ${n}?`, s: why, ...code, buttons: [[what === "write_file" ? "Write" : "Run", "yes"], ["Skip", "no"]] };
  return { t: v.once ? `Read files on ${n}?` : what === "list_dir" ? `Look at \`${p}\` on ${n}?` : `Read \`${p}\` on ${n}?`, s: v.once ? `It begins with ${p}. Your yes counts for reading in this chat.` : why, buttons: [v.once ? ["Allow in this chat", "always"] : ["Read", "yes"], ["Skip", "no"]] };
}
/** The card for a call that must be asked for. v: the policy's verdict. where: "repo/path", or the short absolute one. repo: where a command runs. always: may "Always in this chat" be offered. auto: in Auto he is asked once in a chat. later: the file makes the computer run something later. env: a file with settings like .env ("secret": as a rule with passwords). beside: it lies in the project's folder, next to its repositories */
function card(tool, i, v, { where, repo, always, auto, later, env, beside, out }) {
  if (v.computer) return there(THERE.exec(tool)[1], i, v);
  const more = (yes) => [[yes, "yes"], ...(always ? [[every(tool), "always"]] : []), ["Skip", "no"]], why = v.risky?.why || "", code = FILES.has(tool) ? { code: lines(tool, i, where) } : {};
  if (v.remote) {
    if (v.box && !v.rest) {
      const s = [why.replace(/^Kural can’t see what this container does, so it asks each time\./, v.suite ? "Kural can’t see what it does. Counts for this command in this chat until its files change." : "Kural can’t see what it does, so it asks each time."), ...(v.to?.l.length ? [`${v.into ? "It names" : "Its files name"} ${to({ l: v.to.l })}.`] : [])].join(" ");
      return { t: v.into ? `Let this run in the container ${v.into}?` : `Let this start a container in ${repo}?`, s, code: String(i.command || "").trim(), buttons: [[v.into ? "Run" : "Start", "yes"], ["Not now", "no"]] };
    }
    // The title names the machine: then the text says it too, not only which program.
    const m = server(tool), s = v.to?.l.length ? why.replace(/^(?:It works on another computer( \([^()]+\))\.|Kural can’t see the machine[^.]*\.)/, (_, by) => `It goes to ${to(v.to)}${by || ""}.`).replace(/^(?=Kural can’t see what this container)/, () => `It names ${to({ l: v.to.l })}. `) : why.replace(/^It works on another computer(?: \([^()]+\))?\./, (x) => (tool === "Bash" ? `${x} Kural can’t see which one.` : x)); return { t: tool === "Bash" ? `${v.to?.l.length ? `Send this to ${to(v.to)}` : `Send this from ${repo}`}?` : m ? `Use ${m.who}: ${m.what.replace(/[_-]+/g, " ")}?` : `Open ${site(i.url)}?`, s, code: tool === "Bash" ? String(i.command || "").trim() : m ? JSON.stringify(i, null, 1) : String(i.url || ""), buttons: [["Send", "yes"], ["Not now", "no"]] }; }
  const whole = tool === "Bash" ? { code: String(i.command || "").trim() } : code;       // all of it: nothing may hide behind a "…"
  if (v.access === "context") return { t: `This needs a change in ${and(v.repos)}. ${v.repos.length > 1 ? "They are" : "It is"} context only.`, s: "", ...whole, buttons: [["Allow in this chat", "allow"], ["Skip", "no"]] };
  if (v.access === "ask") return { t: `May I change ${and(v.repos)}?`, s: "You want to be asked first. Your yes counts for this answer.", ...whole, buttons: [["Change it", "yes"], ["Skip", "no"]] };
  if (tool === "Bash") { const c = String(i.command || "").trim(), long = c.length > 80 || /[\n`]/.test(c); return { t: long ? `Run this in ${repo}?` : `Run \`${c}\` in ${repo}?`, s: [i.description, why, v.reads].filter(Boolean).map((x) => x.replace(/\.$/, "")).join(". ") + (i.description || why || v.reads ? "." : ""), ...(long ? { code: c } : {}), buttons: more("Run") }; }
  if (tool === "Read") return { t: `Read ${where}?`, s: why || out || "It is outside this project.", buttons: more("Read") }; if (LOOKS.has(tool)) return { t: `Search in ${where || repo}?`, s: why || out || "It is outside this project.", buttons: more("Search") };
  if (FILES.has(tool)) return { t: `Change ${where}?`, s: why || out || (!later && beside ? "It is in the project’s folder, but in none of its repositories." : !later && (path.isAbsolute(where) || where.startsWith("~")) ? "It is outside this project." : env ? `The project’s programs read their settings here${env === "secret" ? ", often passwords and keys too" : ""}.` : "This file can make the computer run something later."), ...code, buttons: more("Change it") };
  if (tool === "WebFetch") return { t: `Read ${site(i.url)}?`, s: short(i.url, 200), buttons: more("Allow") }; if (tool === "WebSearch") return { t: `Search the web for “${short(i.query, 120)}”?`, s: "", buttons: more("Allow") };
  const m = server(tool); return { t: m ? `Use ${m.who}: ${m.what.replace(/[_-]+/g, " ")}?` : `Use ${tool}?`, s: why, code: JSON.stringify(i, null, 1), buttons: auto && !v.main ? [["Allow in this chat", "always"], ["Skip", "no"]] : more("Allow") };
}
/** The card of the barrier at the connection (barrier.c): the real address, and which program wants to go there. */
function reach(r, prog, cmd, repo) {
  const at = `${r.what}${r.port ? `, port ${r.port}${r.proto === "udp" ? " (UDP)" : ""}` : ""}`;
  if (r.near?.box) return { t: r.near.into ? `Let ${prog} run this in the container ${r.near.into}?` : `Let ${prog} start a container in ${repo}?`, s: `${r.near.l.length ? `It names ${to({ l: r.near.l })}. ` : ""}${r.near.box} The command waits for you.`, code: `${cmd.trim()}\n# ${short([prog, ...r.argv.slice(1)].join(" "), 400)}`, buttons: [[r.near.into ? "Run" : "Start", "yes"], ["Not now", "no"]] };
  if (r.net === "engine") return { t: `Let ${prog} use the containers of this computer?`, s: `${prog} talks to their engine by itself (${r.what}). Kural can’t see what a container does. The command waits for you.`, code: cmd.trim(), buttons: [["Allow", "yes"], ["Not now", "no"]] };
  if (r.near?.root) return { t: r.near.l.length ? `Send this to ${to({ l: r.near.l })}?` : `Let ${prog} run this in ${repo}?`, s: `${r.near.root} The command waits for you.`, code: cmd.trim(), buttons: [["Send", "yes"], ["Not now", "no"]] };
  const it = r.near ? (r.near.l.length ? `${prog} goes to ${to({ l: r.near.l })}.` : `Kural can’t see where ${prog} sends to: it is built so that Kural can’t watch its connections.`) : r.net === "open" ? `${prog} opens the device ${r.what}.` : `${prog} opens a connection to ${at}.`;
  return { t: r.near && !r.near.l.length ? `Let ${prog} run in ${repo}?` : `Send this to ${r.near ? to({ l: r.near.l }) : at}?`, s: `${it} The command waits for you.`, code: r.near ? `${cmd.trim()}\n# ${short([prog, ...r.argv.slice(1)].join(" "), 400)}` : cmd.trim(), buttons: [["Send", "yes"], ["Not now", "no"]] };
}
module.exports = { both, opened, reach, and, sent, unseen, halted, stopped, unguard, FILES, LOOKS, now, Tally, command, home, card, short, base, fileOf, server };
