// The terminals of the Code form: local shells, programs that keep running (npm run dev) and devices over SSH. One list per project, S.code[pid].terms. Owner: code-side
//   terminals(pid)          all of them. shell(pid) = the local one that A.run() uses. nameOf(t) = [folder, program]
//   openDevice(id, cmd)     a terminal on a device. cmd stands in the prompt and is NOT started: only he starts it. On a machine he holds Enter for 1.5 seconds (D8), see holds(t)
//   askFix(t, line)         a failed command goes into the chat box as a chip, with "Fix this." Nothing is sent
// A terminal: {id, g: stands beside others with the same g, dir, lines, draft: half typed, run: {cmd} runs until Ctrl C, busy, app: id of core/apps.js, by: "kural", dev: id of a device, state: ""|"connecting"|"on"|"away"|"lost", prep, paste}
import { watch, reactive } from "vue"; import { S, files, project, chat, code, repoOf } from "./store.js"; import * as A from "./actions.js";
import { runCommand } from "./shell.js"; import { runDevice, greeting, needsHold } from "./device.js"; import * as AI from "./session.js";
const L = (c, s) => ({ c, s }), codeOf = (pid) => (S.code[pid] ||= { open: [], active: "", closed: [], side: "files" }), device = (id) => S.devices.find((d) => d.id === id), UP = /^(reachable|on|ok|connected)$/i;
const make = (o) => ({ id: 0, g: 0, dir: "", lines: [], draft: "", run: null, busy: "", app: "", by: "", dev: "", state: "", prep: "", paste: "", hist: [], seen: 0, up: false, tok: 0, ...o });
function put(pid, o, after) { const c = codeOf(pid), id = Math.max(0, ...c.terms.map((t) => t.id)) + 1, t = make({ g: id, ...o, id }), i = after ? c.terms.findLastIndex((x) => x.g === after.g) + 1 : c.terms.length; c.terms.splice(i, 0, t); return c.terms[i]; }

export function terminals(pid = S.projectId) {
  const c = codeOf(pid); if (!c.terms || (!c.terms.length && !c.noTerm)) { const p = S.projects.find((x) => x.id === pid), at = repoOf(c.active?.[0] === "@" ? "" : c.active); c.terms = []; const t = put(pid, { dir: S.cwd[pid] || at || p?.repos[0]?.id || "" }); c.term = c.sh = t.id; bind(pid, t); } servers(pid); return c.terms;
}
export const terminal = (pid = S.projectId) => { const c = codeOf(pid), l = terminals(pid); return l.find((t) => t.id === c.term) || l[0]; };
export const shell = (pid = S.projectId) => { const c = codeOf(pid); return terminals(pid).find((t) => t.id === c.sh && !t.dev); };
// S.terms[pid] and S.cwd[pid] always mean the local shell he used last
function bind(pid, t) { const c = codeOf(pid); c.sh = t.id; S.terms[pid] = t.lines; S.cwd[pid] = t.dir; }
export function nameOf(t, pid = S.projectId) { const run = t.ai ? "claude" : t.run?.cmd || t.busy; if (t.name) return [t.name, run || ""]; if (t.dev) return [t.dev, run || ""]; const d = t.dir, p = S.projects.find((x) => x.id === pid); return [d.split("/")[0] || p?.name || "~", run || ""]; }

export function useTerm(id, pid = S.projectId) { const c = codeOf(pid), t = terminals(pid).find((x) => x.id === id); if (!t) return; c.term = id; if (!t.dev) bind(pid, t); return t; }
/** A new local terminal. dir: where it starts, else the repo of the open file. beside: it stands beside this terminal */
export function openShell(dir, beside, pid = S.projectId) { const c = codeOf(pid), a = c.active?.[0] === "@" ? "" : c.active; terminals(pid); const t = put(pid, { dir: dir ?? (beside && !beside.dev ? beside.dir : files.value[a] ? repoOf(a) : S.cwd[pid] || project.value?.repos[0]?.id || ""), ...(beside ? { g: beside.g } : {}) }, beside); c.noTerm = false; return useTerm(t.id, pid); }
/** Closes a terminal and stops what runs in it. Gives the one that comes next, or nothing when it was the last */
export function killTerm(id, pid = S.projectId) {
  const c = codeOf(pid), i = c.terms.findIndex((t) => t.id === id); if (i < 0) return; const t = c.terms[i]; t.tok++; if (t.app) (c.shutApps ||= {})[t.app + t.n] = true; const app = t.app && t.run && A.apps(pid).find((a) => a.id === t.app); t.run = null; t.gone = true; if (app) A.stopApp(app);
  c.terms.splice(i, 1); const next = c.terms[Math.min(i, c.terms.length - 1)]; if (c.sh === id) { const sh = c.terms.find((x) => !x.dev && !x.run && !x.ai) || c.terms.find((x) => !x.dev); if (sh) { c.sh = 0; bind(pid, sh); } else { c.sh = 0; S.terms[pid] = []; } } if (!next) { c.terms = null; c.term = 0; return null; } if (c.term === id) useTerm(next.id, pid); return next;
}

export const wanted = reactive({ n: 0, seen: 0 }), focusTerm = () => { S.termOpen = true; codeOf(S.projectId).tab = "term"; wanted.n++; };   // the cursor goes into the terminal in front

// ---------- running a command. lines: {c: "cmd", s, cwd, code} and what it says
export async function runIn(t, cmd, pid = S.projectId) {
  if (t.ai) return AI.talk(t, cmd);
  const me = ++t.tok, on = () => t.tok === me, d = t.dev && device(t.dev), dir = t.dir; if (t.lines.length > 2400) t.lines.splice(0, 800);
  t.lines.push({ c: "cmd", s: cmd, cwd: dir, dev: t.dev, code: null }); const line = t.lines[t.lines.length - 1]; if (!cmd.trim()) { line.code = 0; return { ok: true, code: 0 }; }
  t.busy = cmd.trim().slice(0, 40); t.prep = ""; const sink = (l) => on() && t.lines.push(typeof l === "string" ? L("out", l) : l), term = { lines: t.lines, app: t.app, cd: (v) => { if (!t.dev && codeOf(pid).sh === t.id) S.cwd[pid] = v; t.dir = v; }, own: (a) => Object.assign(t, { app: a.id, by: "", run: { cmd: cmd.trim() }, seen: a.out.length, up: true, n: a.n }) }, o = { dir, sink, pid, term, alive: on };
  // the app of this repo: the same start as in the preview, so a wrong start command fails here, too
  const app = !d && A.apps(pid).find((a) => a.cmd && a.repo === dir.split("/")[0] && a.cmd === cmd.trim()); if (app && !/^(start|run)$/.test(app.state)) { t.busy = ""; for (const x of codeOf(pid).terms) if (x.app === app.id) x.app = ""; Object.assign(t, { app: app.id, by: "", run: { cmd: app.cmd }, seen: 0, up: false, own: true }); const ok = await A.startApp(app); servers(pid); if (!ok && line.code === null) line.code = 1; return { ok, code: ok ? 0 : 1, running: ok }; }
  let r; try { r = await (d ? runDevice(d, cmd, o) : runCommand(cmd, o)); } catch (e) { console.error(e); r = { ok: false, code: 1 }; } if (!on()) return { ok: false, code: 130 };
  t.busy = ""; line.code = r.code; if (r.cleared) line.code = 0; if (r.claude) AI.open(t); if (r.running) t.run = { cmd: cmd.trim().slice(0, 40) };
  if (r.ssh) { t.away = { dir, lines: null }; await connect(t, r.ssh, pid); if (!t.dev) return { ok: false, code: 255 }; if (r.then && t.state === "on") { if (holds(t, r.then)) t.draft = r.then; else { t.busy = r.then.slice(0, 40); const q = await runIn(t, r.then, pid); if (t.dev && !t.run) home(t); return q; } } }
  else if (r.lost) { t.state = "lost"; const w = device(t.dev); sink(L("dim", `Connection to ${w.id} closed by remote host.`)); }
  else if (r.exit) { if (t.back !== undefined) home(t, `Connection to ${t.dev} closed.`); else killTerm(t.id, pid) === null && (S.termOpen = false); }
  return r;
}
/** A command from a button or a sentence: it runs in the local shell he used last, or in a new one when that is busy */
export function runTerm(cmd, pid = S.projectId) { let t = shell(pid); const want = S.cwd[pid]; if (!t || t.busy || t.run || t.ai) { const c = codeOf(pid); t = c.terms.find((x) => !x.dev && !x.busy && !x.run && !x.ai && x.dir.split("/")[0] === (want || "").split("/")[0]) || put(pid, { dir: want }); } useTerm(t.id, pid); if (want !== undefined) { t.dir = want; S.cwd[pid] = want; } codeOf(pid).tab = "term"; if (S.page === "code" && pid === S.projectId) S.termOpen = true; return runIn(t, cmd, pid); }   // the panel opens when something runs in it
/** Ctrl C: stops what runs, or drops what he typed */
export function interrupt(t, pid = S.projectId) {
  if (t.ai) return AI.breakOff(t); const last = t.lines.findLast((l) => l.c === "cmd"); if (t.run || t.busy) { t.tok++; const app = t.app && t.run && A.apps(pid).find((a) => a.id === t.app); t.busy = ""; t.run = null; t.up = false; t.lines.push(L("out", "^C")); if (last && last.code === null) last.code = 130; else if (last) last.code = 130; if (app) { t.by = ""; A.stopApp(app); } return; }
  t.lines.push({ c: "cmd", s: t.draft + "^C", cwd: t.dir, dev: t.dev, code: 130 }); t.draft = ""; t.prep = "";
}

// ---------- programs that keep running: started by Kural, by the preview or by him. Each has a terminal, S.pv.apps is the truth
export function servers(pid = S.projectId) {
  const c = codeOf(pid); if (!c.terms) return;
  for (const a of A.apps(pid) || []) {
    if (!a.cmd) continue; const live = a.state === "start" || a.state === "run"; let t = c.terms.find((x) => x.app === a.id); if (!t && (live || a.state === "crash") && !c.shutApps?.[a.id + a.n]) { t = put(pid, { dir: a.repo, app: a.id, by: "kural" }); t.fresh = true; } if (!t) continue;
    if (live && (!t.run || t.n !== a.n)) { if (!t.own) t.lines.push({ c: "cmd", s: a.cmd, cwd: a.repo, code: null, by: t.by }); t.own = false; t.n = a.n; t.run = { cmd: a.cmd }; t.seen = 0; t.up = false; t.dir = a.repo; if (a.state === "run" && !a.out.length) t.lines.push(L("dim", `> ${a.repo}@${ver(pid, a.repo)} ${a.cmd.replace(/^npm (run )?/, "")}`)); }
    const out = a.out.filter((s) => s[0] !== "$"); if (t.seen > out.length) t.seen = 0; for (; t.seen < out.length; t.seen++) t.lines.push(L(a.state === "crash" && /error|unknown|not found|cannot/i.test(out[t.seen]) ? "err" : /ready in/.test(out[t.seen]) ? "ok" : /^>/.test(out[t.seen]) ? "dim" : "out", (/ready in/.test(out[t.seen]) ? "  " : "") + out[t.seen]));
    if (a.state === "run" && !t.up) { t.up = true; if (a.note && a.port !== a.want) t.lines.push(L("out", `Port ${a.want} is in use, trying another one...`)); if (a.cmd !== "npm start") t.lines.push(L("out", `  ➜  Local:   http://localhost:${a.port}/`), L("out", `  ➜  Network: http://192.168.0.24:${a.port}/`)); else if (!out.length) t.lines.push(L("out", `cell-api on ${a.port}`)); }
    if (!live && t.run) { t.run = null; t.up = false; const l = t.lines.findLast((x) => x.c === "cmd"); if (l && l.code !== 130) l.code = a.state === "crash" ? 1 : 0; }
  }
}
const ver = (pid, r) => { try { return JSON.parse(S.files[pid][r + "/package.json"].text).version; } catch { return "0.0.0"; } };
watch(() => (S.code[S.projectId]?.terms ? (A.apps() || []).map((a) => a.id + a.state + a.n + a.out.length).join() : ""), () => servers());
// a dev server says when a file changed
const text = new Map(); let later, hits = new Set();
watch(() => (S.code[S.projectId]?.terms || []).filter((t) => t.app && t.up && t.run?.cmd !== "npm start").flatMap((t) => Object.keys(files.value).filter((p) => p.startsWith(t.dir + "/src/")).map((p) => [p, files.value[p].text])), (l) => {
  for (const [p, v] of l) { if (text.has(p) && text.get(p) !== v) hits.add(p); text.set(p, v); } if (!hits.size) return; clearTimeout(later); const pid = S.projectId;
  later = setTimeout(() => { for (const t of S.code[pid]?.terms || []) if (t.app && t.up) for (const p of hits) if (p.startsWith(t.dir + "/")) t.lines.push(L("dim", `${String(new Date()).slice(16, 24)} [vite] hmr update /${p.split("/").slice(1).join("/")}`)); hits = new Set(); }, 700 * A.FAST.v + 60);
});

// ---------- devices
async function connect(t, id, pid) {
  const d = device(id), me = ++t.tok; if (!t.dev && codeOf(pid).terms.includes(t) && t.lines.length) { t.back = t.dir; if (codeOf(pid).sh === t.id) { const o = codeOf(pid).terms.find((x) => x !== t && !x.dev); if (o) bind(pid, o); else S.terms[pid] = []; } } Object.assign(t, { dev: id, state: "connecting", busy: "", run: null }); t.dir = "";
  await A.sleep(1100); if (t.tok !== me) return; if (!d || !UP.test(d.state)) { t.state = "away"; if (t.back !== undefined) { t.lines.push(L("err", `ssh: connect to host ${id} port 22: No route to host`)); const l = t.lines.findLast((x) => x.c === "cmd"); if (l) l.code = 255; const keep = t.back; home(t); t.dir = keep; } return; }
  t.state = "on"; for (const s of greeting(d)) t.lines.push(L("dim", s));
}
function home(t, say) { if (say) t.lines.push(L("dim", say)); t.dir = t.back ?? ""; t.dev = ""; t.state = ""; delete t.back; t.prep = ""; t.draft = ""; }
// the device goes away while a terminal is open on it
watch(() => S.devices.map((d) => d.id + d.state).join(), () => { for (const c of Object.values(S.code)) for (const t of c.terms || []) if (t.dev && t.state === "on" && !UP.test(device(t.dev)?.state || "")) { t.tok++; t.busy = ""; t.run = null; t.state = "lost"; } });
export const againDevice = (t, pid = S.projectId) => { t.lines.length = 0; return connect(t, t.dev, pid); };
export async function openDevice(id, cmd = "", pid = S.projectId) {
  const d = device(id); if (!d) return null; if (S.page !== "code") A.go("code"); const c = codeOf(pid); terminals(pid); S.dialog = null; S.termOpen = true; c.tab = "term"; let t = c.terms.find((x) => x.dev === id && !x.busy && !x.run && (!x.draft || !cmd || x.prep === x.draft)); const fresh = !t || /away|lost/.test(t.state);
  if (!t) t = put(pid, { dev: id }); useTerm(t.id, pid); if (cmd) { t.draft = cmd; t.prep = cmd; } if (fresh) { t.state = "connecting"; await connect(t, id, pid); } return t;   // the terminal does not take the keyboard by itself
}
/** Does this line need a held Enter? On something that moves: each line that Kural wrote, and each one that starts, stops or deletes something */
export const holds = (t, cmd = t.draft) => { const d = t.dev && device(t.dev); return !!d?.machine && !!cmd.trim() && ((!!t.prep && t.prep === cmd) || needsHold(cmd.split("\n")[0])); };   // one Enter is one line
/** The devices he can open here. Something that moves only in its own project */
export const devicesHere = (pid = S.projectId) => S.devices.filter((d) => !d.machine || d.project === pid || (d.projects || []).includes(pid) || d.projects === "all");

// ---------- a failed command goes to the chat
export const outOf = (t, line) => { const i = t.lines.indexOf(line), out = []; for (let j = i + 1; i >= 0 && j < t.lines.length && t.lines[j].c !== "cmd"; j++) out.push(t.lines[j].s ?? ""); return out; };
// Ctrl C and a search without a hit are no errors
export const failed = (l) => l.c === "cmd" && l.code > 0 && l.code !== 130 && !(l.code === 1 && /(^|\|\s*)(grep|diff|test|which|false)\b[^|]*$/.test(l.s)) && !/^git (diff|grep)/.test(l.s);
export function askFix(t, line) { const cmd = line.s.trim(), c = A.homeOf(chat.value, [line.cwd]) /* a chat about something else is left alone */, out = outOf(t, line); A.addChip({ k: "term", t: `${cmd.length > 28 ? cmd.slice(0, 27) + "…" : cmd}, failed`, data: `$ ${cmd}\n${out.slice(-200).join("\n")}\n\nExit code ${line.code}, in ${line.dev ? line.dev : "~/" + line.cwd}`, cmd, repo: repoOf(line.cwd), code: line.code, device: line.dev || undefined }, c); if (!c.draft.text.trim()) c.draft.text = "Fix this."; A.tick("fails"); S.line.focus = Math.random(); }

// ---------- the keys of a shell stay with the shell: Ctrl A C D E K L R U W never reach Kural while the cursor is in a terminal
export const keyboard = { fn: null };                    // set by the terminal that has the cursor (views/code/Shell.vue)
addEventListener("keydown", (e) => { if (e.target?.dataset?.shell && !e.isComposing && keyboard.fn?.(e)) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
