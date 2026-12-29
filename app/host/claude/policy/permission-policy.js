// Does a tool call the AI wants to make run at once, or ask you first? The decision only, no cards: ../gate.js does the rest
// (the card, the checkpoint). ../test/permissions.test.js has the whole table of 1.x: it is the specification.
// New in 2.0 (../test/policy2.test.js): `repos` (each repository of a project is edit, ask or context), `plain` (commands that
// only read run without a card, also in Plan), secret files, and commands that work on another computer.

const fs = require("fs"), path = require("path"), { within, runsLater, expand, follow, once, real, isHomeOrAbove, privateFolder, privateUse, privateWords } = require("./paths");
const { dangerous } = require("./danger");
const WIN = process.platform === "win32";
const { isAtlassianRead } = require("./atlassian");
const { plainRead, touches, secretAt } = require("./plain"), { starts, base } = require("./shell");
const { lasting, into, boxNames, remote, machine, machines, where, BOX } = require("./far");
const { beyond, lookOutside, privateNames, targets, temp } = require("./beyond");
const { changesMain, repo } = require("./main");
const { onComputer } = require("./computer");
const { isRule } = require("../../rules/core");
const { onOther } = require("./other"), { onAgents } = require("./agents");
const { onBrowser } = require("./browser");
const { changesCode, goesOut, sends } = require("./plan");      // Plan: everything but the code of the project

const READ_TOOLS = ["Read", "Grep", "Glob"];
const EDIT_TOOLS = new Set(["Edit", "Write", "NotebookEdit"]);
const SUBAGENT_TOOLS = new Set(["Task", "Agent"]);   // Claude Code's tool for starting a helper agent
const DEVICE_TOOLS = ["run_command", "read_file", "write_file", "list_dir"];   // a linked device's tools (lib/devices)
const DEVICE_TOOL_RE = new RegExp(`^mcp__device__(${DEVICE_TOOLS.join("|")})$`);
const WEB_TOOLS = new Set(["WebSearch", "WebFetch"]);
// Kural's browser (lib/browser), asked through the chat's approveBrowser: BrowserSite = the AI may use a site in this chat
// (read it, in Ask and Plan); BrowserAction = Submit, Pay, Delete, Discard and the like; BrowserUpload = a file from this
// computer for a page. Nothing that publishes ever gets here: Kural refuses that itself, in every mode (browser/guard.js).
// "Browser" is Gemini's own browser (Antigravity's, through its gate): Kural can't see what it clicks, so it can't keep the
// AI from publishing there; each action asks, in Auto too, with no "Allow all".

// A connector's (MCP server's) tool: mcp__<server>__<tool> → { server, name }.
function connectorTool(tool) {
  const m = /^mcp__(.+?)__(.+)$/.exec(String(tool || ""));
  return m ? { server: m[1], name: m[2] } : null;
}
// Does a connector tool only look things up, by its name? (get_issue, listProjects, notion-search, resolve-library-id)
// Only for Ask and Plan, where everything else from a connector is refused; it still asks you there. A name with a word
// that changes things (get_or_create_page, search_and_replace) is not a lookup.
const LOOKUP_VERBS = new Set(["get", "list", "search", "find", "fetch", "read", "query", "lookup", "view", "show", "describe", "retrieve",
  "resolve", "browse", "inspect", "count", "preview"]);
// (Verbs that are rarely nouns: "get_release", "get_workflow_run", "get_comment" are lookups.)
const CHANGE_WORDS = new Set(["create", "add", "insert", "update", "upsert", "edit", "set", "put", "modify", "write", "delete", "remove", "destroy",
  "drop", "replace", "rename", "move", "send", "push", "apply", "execute", "exec", "invoke", "approve", "reject", "assign", "invite", "upload",
  "refund", "charge", "pay", "transfer", "subscribe", "unsubscribe", "enable", "disable", "install", "uninstall", "archive", "restore", "cancel",
  "submit", "save", "duplicate", "publish", "clear", "reset"]);
function isLookup(tool) {
  const c = connectorTool(tool);
  if (!c) return false;
  const words = c.name.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  // (A server's own prefix comes first in some names: notion-search, notion-fetch. Skip a first word that is the server's name.)
  const server = c.server.toLowerCase().replace(/^claude_ai_/, "").split(/[^a-z0-9]+/).filter(Boolean);
  const verbs = words.length > 1 && server.includes(words[0]) ? words.slice(1) : words;
  return verbs.length > 0 && LOOKUP_VERBS.has(verbs[0]) && !verbs.some((w) => CHANGE_WORDS.has(w));
}

/** What the repository of a connector's call calls its own main branch: the name, or null: no clone of it here says so. (origin/HEAD) */
function mainOf(input, repos) {
  const s = (...k) => k.map((x) => input[x]).find((x) => typeof x === "string" && x) || "", name = s("repo", "repository", "repo_slug", "project_id", "repositoryId", "projectId"), owner = s("owner", "workspace", "org", "organization"), full = (name.includes("/") || !owner ? name : `${owner}/${name}`).toLowerCase().replace(/^\W+|(\.git)?\/?$/g, "").replace(/^\w+:\/\/[^/]+\//, ""); if (!full) return null;
  for (const { dir } of repos) { const r = repo(dir); if (!r) continue; let t = ""; try { t = fs.readFileSync(path.join(r.common, "config"), "utf8"); } catch { continue; } for (const m of t.matchAll(/^\s*url\s*=\s*(\S+?)(?:\.git)?\/?\s*$/gm)) if (/[/:]/.test(m[1]) && `/${m[1].toLowerCase().replace(/:/g, "/")}`.endsWith(`/${full}`)) { if (r.def) return r.def; for (const b of ["main", "master", "trunk"]) if (fs.existsSync(path.join(r.common, "refs/remotes/origin", b))) return b; return null; } }
  return null;
}
/** A connector that merges, or puts files into a repository on the server: main changes there, unless it names another branch (rules that don't bend, 3).
 *  Which branch is main there Kural reads from a clone in the project; where there is none, it asks. One that releases or starts a workflow acts for everybody: it asks each time, too. */
function mainThere(tool, input = {}, repos = [], any = false) {      // any: true when it puts or merges files at all, on whatever branch
  const { server, name } = connectorTool(tool), t = [name, input.method, input.action, input.operation].filter((x) => typeof x === "string").join("_").replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase().replace(/merge_?request(s?)/g, "mr$1").slice(0, 300), git = /git|bitbucket|forgejo|azure.?devops|\bado\b/i.test(server) || ["repo", "repository", "repo_slug", "project_id", "repositoryId"].some((k) => k in input);
  if (/(^|_)(run|rerun|re_run|start|restart|trigger|dispatch|retry|play|queue|execute|launch)(_|$)/.test(t) && /(^|_)(workflows?|pipelines?|builds?|jobs?|dags?|deployments?)(_|$)/.test(t) && !/(^|_)(cancel|stop|delete|disable)(_|$)/.test(t)) return "It starts a workflow on the server."; if (/(^|_)(deploy|redeploy|promote|rollback)(_|$)/.test(t) || (/(^|_)create(_|$)/.test(t) && /(^|_)deployment(_|$)/.test(t))) return "It deploys something on the server."; if (/(^|_)create_pipeline$/.test(t)) return "It starts a workflow on the server."; if (!git) return "";
  if (/(^|_)(release|releases|publish|tags?)(_|$)/.test(t) && !/comment|note_|label/.test(t)) return "It changes a release or a tag on the server."; if (/pull_?request|(^|_)(pr|mr)(_|$)/.test(t) && (/^(completed|merged)$/i.test(String(input.status ?? input.state ?? "")) || ["autoComplete", "autoCompleteSetBy", "auto_merge", "autoMerge", "merge_when_pipeline_succeeds"].some((k) => input[k]))) return "It merges on the server.";
  const merges = /(^|_)(merge|accept)(_|$)/.test(t) && /pull|(^|_)(pr|mr|branch|merge)(_|$)/.test(t), puts = /(^|_)(push|commit|create|update|delete|edit|put|write|upload|replace|remove|move|rename|revert)(_|$)/.test(t) && /(^|_)(files?|contents?|commits?|tree|refs?|branch|git_push)(_|$)/.test(t) && !/comment|status|check|pull_?request|(^|_)mrs?(_|$)/.test(t); if (!merges && !puts) return ""; if (any) return true;
  const b = String(input[merges ? "base" : "branch"] ?? input[merges ? "target_branch" : "branch_name"] ?? input.branchName ?? input.ref ?? "").trim().replace(/^(refs\/)?heads\//, ""); if (merges && /pull|request|(^|_)(pr|mr)(_|$)/.test(t)) return "It merges on the server.";        /* (its number says where to, no word of the call does) */ const fresh = /create/.test(t) && /(^|_)branch(_|$)/.test(t), of = b && !fresh && !/^(main|master|trunk)$/i.test(b) ? mainOf(input, repos) : ""; if (of === null) return `Kural can’t tell whether ${b.slice(0, 100)} is the main branch there.`;
  return b && b !== of && !/^(main|master|trunk)$/i.test(b) ? "" : merges ? "It merges on the server." : `It changes ${b || "the main branch"} on the server.`;
}
// What "Allow all" on a card covers: one kind of call, for the rest of this chat (in this mode, with this model and
// conversation: allowAllNow). Commands; web searches and pages; one connector's tools; Kural's browser (every site, and
// Submit and the like; never an upload from outside the project, never publishing).
// null: a card that never gets "Allow all" (a file outside the project, a tool Kural can't classify, Gemini's own browser:
// yes or no each time).
function allowKind(tool) {
  if (tool === "Bash") return "command";
  if (WEB_TOOLS.has(tool)) return "web";
  if (tool === "BrowserSite" || tool === "BrowserAction") return "browser";
  const c = connectorTool(tool);
  if (c && !DEVICE_TOOL_RE.test(tool)) return `connector:${c.server}`;
  return null;
}
// The kinds "Allow all" was given for. (Chats saved by 1.1.0-rc.1 and older have `true`: that was given on a command card.)
const allowedKinds = (allowAll) => Array.isArray(allowAll) ? allowAll : allowAll === true ? ["command"] : [];

// → { allow: true } | { question: true } (AskUserQuestion: a card with options) | { ask: true, risky? } | { deny: true, message }
//   tool, input: the call. mode: agent / debug (the same) / auto / plan / ask. allowAll: the kinds "Allow all" was given for in this chat
//   (allowKind; `true` = commands, from older chats); allowAllDevice: the
//   device it was given for. device: the chat's linked device. writeRoots / readRoots: where the AI may write / read
//   without asking (ws.aiRoots). granted: files and folders you attached (and the handoff file). cwd: the project
//   folder (what "outside" means for rm). notice: the program only tells, it doesn't wait: never a card (no provider
//   uses it any more; Gemini asks through Kural's gate). unclassified: a call Kural can't classify (Gemini's gate: an
//   unknown tool, or one whose file couldn't be found): refused in Ask/Plan, asks in Agent, runs in Auto. guard(file): files
//   that keep an approval gate working (agy's hooks, Kural's launcher): writing one asks, even in Auto. Auto runs everything else.
//   privateFolders: check the AI's looks into Desktop, Documents, Downloads, Music, Pictures… (on a Mac, where macOS asks).
function decide({ tool, input = {}, mode, allowAll = false, allowAllDevice = null, device = null, writeRoots = [], readRoots = [], granted = [], cwd = "/", notice = false, unclassified = false, guard = null, privateFolders, repos = [], plain = false, strange = [], known = null, watched = false, computer = null, agent = false, browser = null, made = "" }) {
  if (made && !writeRoots.includes(made)) writeRoots = [...writeRoots, made];      // the chat's own folder for pictures it makes: written without a question, no part of the project
  const call = arguments[0]; if (plain && mode === "plan") return inPlan(call); if (input.cwd) input = { ...input, cwd: expand(input.cwd) };
  // (Kural reads bash. Claude Code has this one on Windows only, and Kural doesn't offer it: it never runs unread.)
  if (plain && tool === "PowerShell") return { deny: true, message: "Kural doesn’t run PowerShell. Use Bash: it is Git Bash here." };
  // Auto asks for nothing that happens on this computer or in its repositories (Adithya, 29 Dec 2026: "god mode"): main, a merge, a release, a connector, a
  // rule, a private folder. What is left: what may move a machine, the locks he set himself, what guards both, and a few things on websites (./browser.js).
  // On Windows only Git Bash meets the guard in front of ssh: what cmd, node or Python start doesn't. So a command that starts such a one asks there as in Agent.
  if (plain && WIN && mode === "auto" && tool === "Bash" && !simple(input.command, input.cwd || cwd)) mode = "agent";
  // (Where macOS doesn't ask by itself: in every mode but Auto. "Always" for commands is no yes to look through his Downloads.)
  const mac = privateFolders ?? process.platform === "darwin"; privateFolders = plain && mode === "auto" ? false : privateFolders ?? (mac || plain);
  // The other computer this chat works on: a rule of its own, before any other could say yes. (computer: see ./computer.js)
  if (plain) { const there = onComputer(tool, input, mode, computer); if (there) return there; }
  // Kural's own tool that asks another AI (ChatGPT, Gemini): at once, in every mode; a card for a secret file or one from outside (./other.js)
  if (plain) { const other = onOther(tool, input, { cwd, roots: [...readRoots, ...granted] }); if (other) return other; }
  // Agents of this chat: starting and leading them is no question by itself, what they do is (./agents.js). agent: the chat is one
  if (plain) { const team = onAgents(tool, input, agent); if (team) return team; }
  // The browser that Kural drives for the AI: every call has its own rule (./browser.js). browser: what Kural saw of the page
  if (plain) { const page = onBrowser(tool, input, { mode, browser, cwd, writeRoots, granted, roots: readRoots }); if (page) return page; }
  // A command that only reads, inside the project, and no secret file: like Read. (plain: 2.0 asks for this rule.)
  if (plain && tool === "Bash" && !input.run_in_background && plainRead(input.command, { cwd: input.cwd || cwd, roots: [...readRoots, ...granted], strange })) return { allow: true };
  // Enforce read-only modes here, even after a live transition or a provider sends an unexpected call.
  if ((mode === "ask" || mode === "plan") && (EDIT_TOOLS.has(tool) || ["Bash", "DeviceCommand", "DeviceWrite", "Browser", "BrowserAction", "BrowserUpload"].includes(tool)))
    return { deny: true, message: `${mode} mode cannot run commands or change files.` };
  if (tool === "Browser") return { ask: true, risky: { why: "This is Gemini's own browser, not Kural's: Kural can't see what it clicks, so it can't keep it from publishing, posting or sending something." } };
  // Your private folders: on a Mac the AI looking there makes macOS ask about Kural ("…would like to access files in your
  // Downloads folder", Apple Music, Photos), so Kural asks first, in every mode but Auto, and
  // "Allow all" doesn't cover it. Not for what you attached.
  if (privateFolders) {
    const why = privateWhy(tool, input, cwd, [...granted, ...readRoots, ...writeRoots], mac, writeRoots);
    // It is one sentence more on the card, never the whole verdict: the same command may also send something to a robot, change main or
    // a locked repository (2.0). A lock asks for itself first; this one comes again behind his yes to it.
    if (why) { const rest = plain ? decide({ ...call, privateFolders: false }) : {}; if (rest.deny || rest.access) return rest; delete rest.reads; return { ...(rest.ask ? rest : { ask: true }), private: true, risky: { ...rest.risky, why: [why, rest.risky?.why].filter(Boolean).join(" ") } }; }
  }
  // Repositories he locked (2.0): "context" is only for reading, "ask" wants one yes per answer. In every mode, Auto too, and
  // "Allow all" never covers it. (The host turns a yes into access "edit" before it asks here again.)
  const locked = lockedBy(tool, input, cwd, repos);
  // "No, only read" to "Do you trust the authors?": nothing is changed or run there, and no card offers it.
  if (locked?.access === "closed") return { deny: true, closed: locked.repos, message: `Kural only reads ${locked.repos.join(", ")}: the user has not said that they trust its authors. Don't try it another way. They can change it in Manage project.` };
  if (locked) return { ask: true, ...locked };
  // Two things that "Always in this chat" never covers (testers D5, D6): passwords, and files outside the project. (Not in Auto.)
  let past = null; const over = () => (past ||= beyond(input.command, { cwd: input.cwd || cwd, write: writeRoots, read: readRoots, strange }));
  if (plain) {
    const plan = mode === "ask" || mode === "plan", c = connectorTool(tool), changes = c && !isLookup(tool) && !isAtlassianRead(tool);
    if (plan && changes) return { deny: true, message: `Plan mode doesn't use connector tools that may change things (${tool}). The user can switch to Agent for it.` };
    // Nothing is sent to a machine without a key held by a person, in no mode, and "Always" never covers it (rules that don't bend, 1).
    // The card names everything else that is special about the command, so that his one yes knows it.
    // (watched: the barrier at the connection is in place, so only a machine that can be named is asked for before: ../barrier.c)
    // (known: what the guard in front of the programs stopped in this very command: ../guard.js)
    const main = tool === "Bash" ? changesMain(input.command, input.cwd || cwd) || known?.main || "" : changes ? mainThere(tool, input, repos) : "", danger = tool === "Bash" ? dangerous(input.command, cwd)?.why || "" : "", all = (...l) => l.filter(Boolean).join(" ");
    const seen = watched && !/\b(sudo|doas|pkexec)\b/.test(input.command || "");      // (the barrier doesn't reach what runs as root; what goes to another program: far.js, away)
    const far = tool === "Bash" ? remote(input.command, input.cwd || cwd, { watched: seen, alone: !watched }) || known?.far || "" : tool === "WebFetch" && near(input.url) ? "It opens a page of a computer in your network." : changes && machine(tool) ? `${c.server.replace(/^claude_ai_/, "").replace(/[_-]+/g, " ")} may move something.` : "";
    if (far) { const box = tool === "Bash" && far.includes(BOX), y = tool === "Bash" ? over() : {}, keep = box && !known?.far && !main && !danger && lasting(input.command, input.cwd || cwd), rest = box && !!remote(input.command, input.cwd || cwd, { watched: seen, boxes: false }), to = tool === "Bash" ? machines(input.command, input.cwd || cwd, known?.to, seen) : null; if (box) to.l = keep ? [] : [...new Set([...to.l, ...boxNames(input.command, input.cwd || cwd)])]; return { ask: true, remote: true, main: !!main, ...(tool === "Bash" ? { to, ...(keep && !y.outside && !y.secret ? { suite: true } : {}), ...(box ? { box: true, ...(rest ? { rest } : { into: into(input.command, input.cwd || cwd) }) } : {}) } : {}), risky: { why: all(far, main, danger, y.outside, y.secret) } }; }
    // Main is never changed without a question (rule 3): in every mode but Auto, and "Always" doesn't cover it.
    if (main && mode !== "auto") { const y = tool !== "Bash" ? {} : over(); return { ask: true, main: true, risky: { why: all(main, danger, y.outside, y.secret) } }; }
  }
  // A rule of a project (../../rules): every chat follows it from the next message. So the AI writes one only with a yes (not in Auto), and "Always" never covers it.
  if (plain && mode !== "auto" && EDIT_TOOLS.has(tool)) { const f = input.file_path || input.notebook_path; if (f && isRule(path.resolve(cwd, expand(f)))) return { ask: true, risky: { why: "It is a rule: every chat of this project follows it from the next message on." } }; }
  // Auto is unrestricted (Adithya, 14 Oct 2026): nothing asks, not a dangerous command, not a file outside the project,
  // not a tool Kural can't classify. The chat reports what was done instead (PROMPTS.auto). Two things stay: a question
  // the AI asks you (AskUserQuestion), and a write to the files that keep Gemini's approval gate working (otherwise one
  // Auto answer could switch the gate off for every later one).
  if (mode === "auto" && tool !== "AskUserQuestion") {
    const file = input.file_path || input.notebook_path;
    if (EDIT_TOOLS.has(tool) && file && typeof guard === "function" && guard(file)) return { ask: true, risky: { why: "It changes what Kural uses to check commands." } };
    return { allow: true };
  }
  if (unclassified) return mode === "ask" || mode === "plan" ? { deny: true, message: `${mode} mode: Kural doesn't know what this tool does, so it isn't run.` }
    : { ask: true, risky: { why: "Kural doesn't know what this tool does." } };
  const fileInput = input.file_path || input.notebook_path || input.path;
  if (fileInput) input = { ...input, ...(input.file_path ? { file_path: require("path").resolve(cwd, require("./paths").expand(input.file_path)) } : {}),
    ...(input.notebook_path ? { notebook_path: require("path").resolve(cwd, require("./paths").expand(input.notebook_path)) } : {}),
    ...(input.path ? { path: require("path").resolve(cwd, require("./paths").expand(input.path)) } : {}) };
  if (EDIT_TOOLS.has(tool)) {
    const file = input.file_path || input.notebook_path;
    if (file && typeof guard === "function" && guard(file)) return { ask: true, risky: { why: "It changes what Kural uses to check commands." } };
    // Inside your project (or Kural's own work folder): no asking, that's what Agent mode is for. Anywhere else
    // (~/.zshrc, a LaunchAgent, Claude Code's own settings with its hooks), and inside the project a file that runs code
    // later (a git hook, a task, a workflow, package.json), a write can make the computer run something later, so it
    // asks like a command does (Auto doesn't ask).
    if (!file || notice || (within(file, writeRoots) && !runsLater(file))) return { allow: true };
  }
  // Reading inside your project: no asking. Elsewhere (your Documents, Desktop…) it asks, like a command: on a Mac
  // reading there also makes macOS ask about Kural.
  if (READ_TOOLS.includes(tool)) {
    const where = input.file_path || globs(tool, input, cwd) || input.path;
    // (A file that may hold a password or a key leaves the computer when the AI reads it: he decides. Attached or not.)
    if (plain && where && tool !== "Glob" && secretAt(where, readRoots)) return { ask: true, secret: true, risky: { why: "This file may hold a password." } };
    if (!where || within(where, readRoots) || within(where, granted.filter(Boolean))) return { allow: true };
  }
  // A file for a page in Kural's browser leaves this computer: from the project (or one you attached) it may; anywhere else
  // (the temp folder, Kural's own chats, Claude Code's transcripts: places the AI may read but that aren't yours to send),
  // yes or no each time.
  if (tool === "BrowserUpload" && input.file_path && (within(input.file_path, writeRoots) || within(input.file_path, granted.filter(Boolean)))) return { allow: true };
  if (SUBAGENT_TOOLS.has(tool)) return { allow: true };
  // A linked device's tools: Kural asks before each command itself (approveDevice), so the program's own ask is a yes.
  if (device && DEVICE_TOOL_RE.test(tool)) return { allow: true };
  // Reading Jira (the linked ticket, a search) changes nothing. Writing to Jira still asks below.
  if (isAtlassianRead(tool)) return { allow: true };
  if (tool === "AskUserQuestion") return { question: true };
  // Ask and Plan change nothing, also through a connector (creating a pull request, a Notion page, a Jira issue): only a
  // connector tool whose name says it looks something up may run there, and it asks first (or "Allow all" for that one).
  if ((mode === "ask" || mode === "plan") && connectorTool(tool) && !isLookup(tool))
    return { deny: true, message: `${mode === "ask" ? "Ask" : "Plan"} mode doesn't use connector tools that may change things (${tool}). Switch to Agent mode to use it.` };
  const kinds = allowedKinds(allowAll);
  // "Allow all" is kept apart for a device: allowing every `npm test` here must not allow everything on the robot.
  const onDevice = tool === "DeviceCommand" || tool === "DeviceWrite";
  // A command that's hard to undo (sudo, rm -rf outside the project, curl | sh, a forced push to main…) asks in Agent
  // and after "Allow all" (not in Auto: it returned above) (lib/ai/danger.js; best effort, not a sandbox). On a device "outside" can't be known,
  // so only the other rules count there.
  let risky = tool === "Bash" || tool === "DeviceCommand" ? dangerous(input.command, onDevice ? "/" : cwd) : null;
  // A command started in another folder (Gemini's run_command has its own Cwd): outside the project it always asks.
  if (!risky && tool === "Bash" && input.cwd && !within(require("path").resolve(cwd, String(input.cwd)), writeRoots))
    risky = { why: `It runs in ${input.cwd}, outside the project.` };
  if (plain && tool === "Bash") { const y = over(), why = [risky?.why, risky ? "" : y.outside, y.secret].filter(Boolean); if (y.secret || y.outside) return { ask: true, ...(y.secret ? { secret: true } : {}), risky: { why: why.join(" ") } }; }
  if (risky) return { ask: true, risky };
  // "Allow all" covers only the kind of card it was given on (commands, web, one connector): never a file outside the
  // project or a file that runs code later (those are yes or no each time), never a device (its own "Allow all").
  const kind = allowKind(tool), reads = plain && tool === "Bash" ? lookOutside(input.command, input.cwd || cwd, [...readRoots, ...granted].filter(Boolean)) : null;
  // (A link of the project that leads outside looks like one of its files: "Always" was no yes to that.)
  if (reads?.link && kinds.includes(kind)) return { ask: true, risky: { why: reads.t } };
  if (mode === "auto" || (onDevice ? !!device && allowAllDevice === device : !!kind && kinds.includes(kind))) return { allow: true };
  return { ask: true, ...(reads ? { reads: reads.t } : {}) };   // Agent mode: running commands asks you first.
}

/** Plan (2.0): what is seen to change the project's code is refused (./plan.js), and what a command changes there all the same is put back after it (../../changes/undo.js,
 *  putBack). Everything else goes by the rules of Agent, only a plain command needs no card. What "Always" never covers asks here, too: machines, main, passwords,
 *  what can't be undone, files outside. A file in the folder for temporary files is nobody's work: it is written without a question. */
function inPlan(o) {
  const { tool, input = {}, cwd = "/", writeRoots = [], readRoots = [], granted = [], strange = [], repos = [], allowAll = false } = o, agent = { ...o, mode: "agent" }, dirs = [...new Set([...writeRoots, ...repos.map((r) => r.dir)])], free = (f) => temp(f, dirs) || (!!o.made && within(f, [o.made]));
  const no = changesCode(tool, input.cwd ? { ...input, cwd: expand(input.cwd) } : input, { cwd, roots: dirs, strange, targets }); if (no) return { deny: true, planned: true, message: no };
  const c = connectorTool(tool); if (c && mainThere(tool, input, repos, true) === true) return { deny: true, planned: true, message: `Plan changes no code, on the server neither (${tool}). Write it as a step of your plan.` };
  const v = decide(agent); if (!v.ask) return v; const file = input.file_path || input.notebook_path;
  if (EDIT_TOOLS.has(tool) && file && !v.private) { const f = path.resolve(cwd, expand(file)); if (free(f) && !runsLater(f) && !isRule(f) && !o.guard?.(f)) return { allow: true }; }
  if (tool !== "Bash" || (!allowedKinds(allowAll).includes("command") && (v.reads || sends(String(input.command || ""), input.cwd || cwd) || goesOut(String(input.command || ""), input.cwd || cwd, [...dirs, ...readRoots, ...granted.filter(Boolean)], (f) => free(f) || temp(path.join(f, "x"), dirs))))) return v;      // (something outside the project, or it sends something: as in Agent)
  return decide({ ...agent, allowAll: [...new Set([...allowedKinds(allowAll), "command"])] });
}

// Programs that start no other one with words of their own (Windows, Auto). git's hooks run in Git Bash, where the guard is.
const SIMPLE = /^(git|gh|glab|cd|pushd|popd|pwd|echo|printf|true|false|test|\[|export|set|unset|sleep|date|which|type|where|ls|dir|cat|head|tail|less|more|wc|sort|uniq|cut|tr|tee|grep|egrep|fgrep|rg|sed|diff|cmp|stat|file|du|df|tree|basename|dirname|realpath|readlink|touch|mkdir|rmdir|rm|mv|cp|ln|chmod|tar|zip|unzip|gzip|gunzip|sha256sum|md5sum|jq|whoami|hostname|uname)$/;
const simple = (cmd, cwd) => { for (const y of starts(String(cmd || ""), cwd)) if (y.code !== undefined || y.opaque || y.bad || (y.w.length && (y.w[0].raw || !SIMPLE.test(base(y.w[0].t))))) return false; return true; };

/** A page of another computer in his network: opening it can start something there. */
const near = (u) => { try { return where(new URL(/^[a-z]+:\/\//i.test(u) ? u : `http://${u}`).hostname) === "near"; } catch { return true; } };

// The locked repositories a call would change: { access: "context" | "ask", repos: [ids] }, or null.
function lockedBy(tool, input, cwd, repos) {
  const shut = repos.filter((r) => r.access !== "edit"); if (!shut.length) return null;
  const P = require("path"); let hit = [];
  if (EDIT_TOOLS.has(tool)) {
    const file = input.file_path || input.notebook_path; if (!file) return null;
    // (A repository inside another one: the inner one counts.)
    const abs = P.resolve(cwd, expand(file)), own = repos.filter((r) => within(abs, [r.dir])).sort((a, b) => b.dir.length - a.dir.length)[0];
    hit = own && own.access !== "edit" ? [own] : [];
  } else if (tool === "Bash") hit = shut.filter((r) => touches(input.command, { cwd: input.cwd || cwd, dir: r.dir }));
  if (!hit.length) return null;
  const no = hit.filter((r) => r.access === "closed"); if (no.length) return { access: "closed", repos: no.map((r) => r.id) };
  return { access: hit.some((r) => r.access === "context") ? "context" : "ask", repos: hit.map((r) => r.id) };
}

/** Glob's pattern can carry the folder itself ("~/Downloads/*.pdf", "../../*"): the folder it looks in then, or "". */
function globs(tool, input, cwd) {
  const t = String(input.pattern || ""); if (tool !== "Glob" || !/^([~/\\]|[a-z]:)|(^|[\\/])\.\.([\\/]|$)/i.test(t)) return "";
  return follow(path.resolve(cwd, expand(input.path || ".")), expand(t.split(/[*?[{]/)[0].replace(/[^\\/]*$/, "") || "."));
}

// Why this call would look in your private folders (a card's "Asks first: …"), or null. ok: what you attached and the
// project folders (a project in ~/Documents is already allowed there: you opened it).
// (work: the repositories. One in ~/Documents/work/api: then "../web" is his work too, as beside any other project. ~/Documents itself never is, nor the top of iCloud Drive.)
function privateWhy(tool, input, cwd, ok, mac, work = []) {
  const P = require("path");
  const attached = (p) => within(p, ok.filter(Boolean));
  const at = (p) => P.resolve(cwd, expand(String(p)));
  let found = null;
  if (tool === "Bash") {
    const runIn = input.cwd ? at(input.cwd) : cwd;
    const up = work.filter((d) => d && privateFolder(d)).map((d) => P.dirname(real(d))).filter((d) => privateFolder(P.dirname(/^Library/.test(privateFolder(d) || "") ? P.dirname(d) : d))), more = privateNames(input.command, runIn).filter((f) => !(f.path && up.length && within(f.path, up))); found = privateUse(input.command, runIn) || (more.length ? more : null);
    if (found && found.every((f) => f.path && attached(f.path))) found = null;
    // (A command started inside one of them reads it, whatever it says: Gemini's run_command has its own folder.)
    const inside = privateFolder(runIn);
    if (inside && !attached(runIn)) found = [...(found || []), { folder: inside }];
  } else if (READ_TOOLS.includes(tool) || EDIT_TOOLS.has(tool) || tool === "BrowserUpload") {
    const where = input.file_path || input.notebook_path || globs(tool, input, cwd) || input.path;
    const walks = tool === "Grep" || tool === "Glob";
    const abs = where ? at(where) : cwd;
    const folder = where ? privateFolder(abs) : null;
    if (folder && !attached(abs)) found = [{ folder }];
    else if (walks && !folder && isHomeOrAbove(abs) && !attached(abs)) found = [{ folder: "home" }];
  }
  return found && `It looks in ${privateWords(found)}.${mac ? " On a Mac that makes macOS ask you about Kural too." : ""}`;
}

// The mode a call through Gemini's gate is decided in. startedFor: the mode that agy was started for. The same as the
// chat's: that mode. A stricter one (parallel agents' lead plans in Plan while the chat is in Agent, or
// the chat was switched to a looser mode mid-answer): the stricter one, which can only refuse more. A looser one (the chat
// was switched to a stricter mode mid-answer): null, refuse (nothing more runs in that answer).
const STRICTNESS = { ask: 0, plan: 1, agent: 2, auto: 3 };
function gatedMode(chatMode, startedFor) {
  if (!startedFor || startedFor === chatMode) return chatMode;
  return STRICTNESS[startedFor] < STRICTNESS[chatMode] ? startedFor : null;
}

// "Allow all" counts for the mode, model and conversation it was given in: changing any of them (a mode or model switch,
// the router picking another model, a handoff to another AI, a new session) asks again.
const grantKey = (tab) => [tab.mode, tab.model, tab.sessionId].join("|");
const allowAllNow = (tab) => tab.allowAllFor === grantKey(tab) ? allowedKinds(tab.allowAll) : [];

// What Auto means, said before the first switch to it with this AI (engine: claude / codex / agy / ollama). Each AI's
// commands reach Kural's checks a different way, so the sentence about dangerous commands differs.
function autoWarning(engine, fullSetup = false) {
  const base = "Auto mode is unrestricted: it runs commands and edits files without asking, also dangerous ones (sudo, deleting outside the project, a forced push to main…). The chat tells you what it did";
  if (engine === "agy") return `${base}. Only a change to Gemini's own approval gate (its hook settings) and Gemini's own browser still ask.`;
  return `${base}. It still never publishes, posts or sends anything in the browser.`;
}

// The words beside "Allow all" on a card of this kind (allowKind). null: no "Allow all" on it.
function allowLabel(tool) {
  const kind = allowKind(tool);
  if (!kind) return null;
  if (kind === "command") return "Allow all commands in this chat";
  if (kind === "web") return "Allow all web searches and pages in this chat";
  if (kind === "browser") return "Allow all browser actions in this chat";
  const server = kind.slice("connector:".length).replace(/^claude_ai_/, "").replace(/[_-]+/g, " ");
  return `Allow everything from ${server} in this chat`;
}

module.exports = { decide: (o) => once(() => decide(o)), gatedMode, grantKey, allowAllNow, allowKind, allowLabel, allowedKinds, isLookup, autoWarning, READ_TOOLS, EDIT_TOOLS, SUBAGENT_TOOLS, DEVICE_TOOLS, DEVICE_TOOL_RE };
