// The apps of a project that can run beside the chat, and what the preview shows. Owner: preview
//   apps(pid)        [{id, repo, name, cmd, port, state: off|start|run|crash, out: last lines, note: one quiet line, errors: lines of its console}]
//   appOf(c)         the app that belongs to a chat, or null when the chat has no page. pageOf(c) = {app, path, width}, setPage(c, app, path)
//   startApp, stopApp, reloadPage, fixApp (Kural repairs what the preview shows), pageBroken(pid) (null when the code of the pages is sound), editElements(chips, text) for sentences about a chosen element
//   An app runs when S.running[repo] is set, so the terminal and the preview always say the same.
import { watch, markRaw } from "vue"; import { S, front, files, chat, project, base, repoOf } from "./store.js"; import * as A from "./actions.js";
import { PAGES, VUE, EN, DE, LIMITS, txt } from "../views/chat/apps/model.js"; import { check, json, script } from "../views/chat/apps/check.js"; import { LOGIN, LOGIN_BEFORE } from "../views/chat/apps/login.js";
import { WELD_CELL, STORY, LINE_SCANNER, WELD_TIMER } from "../data/files.js"; import { mend, count, merge } from "./diff.js";
export { editElements } from "../views/chat/apps/edit.js"; export { PAGES };

const DEF = {
  "weld-cell": [{ id: "cell-panel", name: "Operator panel", cmd: "npm run dev", want: 5173, pages: ["/settings", "/login"], on: true }, { id: "cell-api", name: "API", cmd: "npm start", want: 8080, pages: ["/docs"] }],
  "line-scanner": [{ id: "scanner-view", name: "Height profile", cmd: "npx vite", want: 5173, pages: ["/"] }],
  "weld-timer": [{ id: "weld-timer", name: "Arc-on time", file: "index.html", pages: ["/"], on: true }],   // one page, it needs no server
};
const make = () => Object.fromEntries(Object.entries(DEF).map(([pid, l]) => [pid, l.map((d) => ({ id: d.id, pid, repo: d.id, name: d.name, cmd: d.cmd || "", file: d.file || "", want: d.want || 0, port: d.want || 0, pages: d.pages, state: d.on ? "run" : "off", out: [], note: "", n: 0, mend: false, get errors() { return this.state === "run" ? errorsOf(this) : []; } }))]));
export const apps = (pid = S.projectId) => S.pv.apps?.[pid] || [];
const all = () => Object.values(S.pv.apps || {}).flat(), errorsOf = (a) => a.pages.flatMap((p) => (PAGES[a.id + p] && !brokenIn(a, p) ? PAGES[a.id + p].errors(S.files[a.pid] || {}) : []));
export const brokenIn = (a, path) => { const F = S.files[a?.pid] || {}; for (const f of a?.id === "cell-api" ? Object.keys(F).filter((p) => /^cell-api\/src\/.*\.js$/.test(p)) : PAGES[a?.id + path]?.files || []) { if (f === LOGIN && !F[f]) continue; const x = check(F, f); if (x) return x; } return null; };
/** Is the code of the pages sound? null, or the first thing that stops a page: {file, line, t: words, code}. The tests of the repo ask the same (testsOf in checks.js), so the preview and "npm test" never disagree */
export function pageBroken(pid = S.projectId) { for (const a of apps(pid)) for (const p of a.pages) { const x = brokenIn(a, p); if (x) return x; } return null; }
watch(() => S.epoch, () => { S.pv.apps = make(); for (const a of all()) if (a.state === "run" && a.cmd) S.running[a.repo] = a.cmd; }, { immediate: true, flush: "sync" });
// started or stopped in a terminal: the preview knows it too
watch(() => Object.keys(S.running).join(), () => { for (const a of all()) { if (!a.cmd) continue; const on = !!S.running[a.repo]; if (on && (a.state === "off" || a.state === "crash")) { a.n++; port(a); a.state = "run"; } else if (!on && a.state === "run") { a.state = "off"; a.note = ""; } } }, { flush: "sync" });

// ---------- starting. What happens is read from the files: a wrong start command really stops it
const wantOf = (a) => (a.id === "cell-api" ? +(txt(S.files[a.pid], "cell-api/src/server.js").match(/listen\((\d+)/)?.[1] || a.want) : +(pkgOf(a)?.scripts?.dev?.match(/--port[ =](\d+)/)?.[1] || a.want)), pkgOf = (a) => { try { return JSON.parse(txt(S.files[a.pid], a.repo + "/package.json")); } catch { return null; } };
function port(a) { const w = wantOf(a), used = (p) => p === S.pv.hog || all().some((x) => x !== a && x.port === p && x.state === "run" && x.cmd); let p = w; while (used(p)) p++; a.port = p; a.note = p === w ? "" : `${w} is taken. Running on ${p}.`; }
const FLAGS = "host port open cors strictPort force base logLevel clearScreen debug filter mode config experimentalBundle".split(" ");
function boot(a) {   // -> { lines, bad }
  const t = txt(S.files[a.pid], a.repo + "/package.json"), p = pkgOf(a); if (a.id === "scanner-view") return { lines: ["VITE v8.0.3  ready in 388 ms"] };
  if (!p) return { bad: true, lines: ["npm error code EJSONPARSE", `npm error path ~/${a.repo}/package.json`, `npm error JSON.parse Invalid package.json, line ${lineOf(t, json(t)?.at)}`] };
  const n = a.cmd === "npm start" ? "start" : "dev", s = p.scripts?.[n], head = [`> ${p.name}@${p.version} ${n}`, `> ${s}`]; if (!s) return { bad: true, lines: [`npm error Missing script: "${n}"`, "npm error", "npm error To see a list of scripts, run: npm run"] };
  if (n === "dev") { const f = [...s.matchAll(/\s--([\w-]+)/g)].map((m) => m[1]).find((x) => !FLAGS.includes(x)); if (f) return { bad: true, lines: [...head, `CACError: Unknown option \`--${f}\``, `npm error Lifecycle script \`${n}\` failed with error:`, "npm error code 1"] }; if (!/^vite\b/.test(s)) return { bad: true, lines: [...head, `sh: 1: ${s.split(" ")[0]}: not found`, "npm error code 127"] }; return { lines: [...head, "VITE v8.0.3  ready in 412 ms"] }; }
  for (const [f, x] of Object.entries(S.files[a.pid])) if (/^cell-api\/src\/.*\.js$/.test(f)) { const b = script(x.text); if (b) return { bad: true, lines: [...head, `~/${f}:${lineOf(x.text, b.at)}`, "SyntaxError: " + b.t, "npm error code 1"] }; for (const m of x.text.matchAll(/from "(\.[^"]+)"/g)) { const q = m[1].split("/").reduce((o, y) => (y === ".." ? o.slice(0, -1) : y === "." ? o : [...o, y]), f.split("/").slice(0, -1)).join("/"); if (!S.files[a.pid][q]) return { bad: true, lines: [...head, `Error [ERR_MODULE_NOT_FOUND]: Cannot find module '~/${q}'`, `    imported from ~/${f}`, "npm error code 1"] }; } }
  return { lines: [...head, `cell-api on ${wantOf(a)}`] };
}
const lineOf = (t, i = 0) => t.slice(0, i).split("\n").length;
export async function startApp(a) {
  if (!a || a.state === "start" || a.state === "run") return a?.state === "run"; const n = ++a.n, on = () => a.n === n && a.state === "start"; a.state = "start"; a.note = ""; a.out = [`$ ${a.cmd}`]; const b = boot(a);
  for (const l of b.lines) { await A.sleep(Math.max(320, 2000 / b.lines.length)); if (!on()) return false; a.out.push(l); } await A.sleep(200); if (!on()) return false;
  if (b.bad) { a.state = "crash"; return false; } port(a); a.state = "run"; S.running[a.repo] = a.cmd; return true;
}
export function stopApp(a) { if (!a?.cmd) return; a.n++; a.state = "off"; a.note = ""; a.out = []; if (S.running[a.repo]) delete S.running[a.repo]; for (const c of S.chats) for (const i of c.items) if (i.k === "term" && i.repo === a.repo && i.state === "run" && i.cmd === a.cmd) { i.state = "ok"; i.out.push("stopped"); } }

// ---------- which page belongs to a chat. c.page = "cell-panel/login" | "none" says it outright; else its files and his own words tell
const lookFor = (c) => {
  const pid = c.project, l = apps(pid); if (!l.length) return null; if (c.page) return c.page === "none" ? null : c.page; if (l.length === 1 && l[0].file) return l[0].id + "/";
  const f = [...(c.did || []), ...(c.items || []).flatMap((i) => (i.k === "files" ? i.f.map((x) => x[0]) : []))], mine = [c.title, ...(c.items || []).filter((i) => i.k === "me").map((i) => i.t)].join(" ").toLowerCase();
  if (pid === "weld-cell") return /\b(log ?in|sign ?in)\b/.test(mine) || f.includes(LOGIN) ? "cell-panel/login" : f.some((p) => /^cell-panel\/src/.test(p)) || (/\b(sliders?|handles?|buttons?|operator|pages?|screen|preview|gloves)\b|(?<![-\w])panel(?![-\w])/.test(mine) && !/\b(pipeline|docker|image|compose|ssh|pull request)\b/.test(mine)) ? "cell-panel/settings" : /\b(routes?|endpoints?)\b/.test(mine) || (f.length && f.every((p) => /^cell-api\//.test(p))) ? "cell-api/docs" : null;
  if (pid === "line-scanner") return f.some((p) => /^scanner-view/.test(p)) || /\b(chart|page|view|curve|canvas)\b/.test(mine) ? "scanner-view/" : null; return null;
};
const split = (s) => { const i = s.indexOf("/"); return [s.slice(0, i), s.slice(i)]; };
export function pageOf(c = chat.value) {   // -> { app, path, width: full | tablet | phone } or null
  if (!c) return null; const at = S.pv.at[c.id], top = c.parent && S.chats.find((x) => x.id === c.parent), s = at?.page || lookFor(c) || (top ? S.pv.at[top.id]?.page || lookFor(top) : null) || (front.value === "code" ? (apps(c.project)[0] ? apps(c.project)[0].id + apps(c.project)[0].pages[0] : null) : null); if (!s) return null;
  const [id, path] = split(s), app = apps(c.project).find((a) => a.id === id); return app ? { app, path, width: at?.width || (path === "/login" ? "tablet" : "full") } : null;
}
export const appOf = (c = chat.value) => { if (!c) return null; const s = S.pv.at[c.id]?.page || lookFor(c); return s ? apps(c.project).find((a) => a.id === split(s)[0]) || null : null; };
export function setPage(c, app, path = app.pages[0]) { S.pv.at[c.id] = { width: S.pv.at[c.id]?.width && path !== "/login" ? S.pv.at[c.id].width : undefined, page: app.id + path }; S.pv.pick = false; }
export function setWidth(c, w) { const v = pageOf(c); if (v) S.pv.at[c.id] = { page: v.app.id + v.path, width: w }; }
export const address = (v) => (v.app.file ? `${v.app.repo}/${v.app.file}` : `localhost:${v.app.state === "run" ? v.app.port : wantOf(v.app)}${v.path === "/" ? "" : v.path}`);
export function reloadPage() { S.pv.vals = {}; S.pv.lang = "en"; S.pv.turn = (S.pv.turn || 0) + 1; }
// A chat with a page opens with its preview, when the app runs. Not when he closed it there, and not in a small window
const opens = () => { const c = chat.value; if (c && S.page === "chat" && S.stage === "app" && !S.narrow && !S.right && !c.shut && c.side === undefined && c.items.length && appOf(c)?.state === "run") S.right = "preview"; };
watch(() => [S.epoch, S.chatId, front.value, S.stage].join(), opens, { flush: "post" }); if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => setTimeout(opens, 60));   // at the start the window has to know its width first
// A small window shows one thing at a time. Came he from the preview, then he goes back to it when Kural has changed the page
let shrunk = 0; watch(() => S.narrow, () => (shrunk = Date.now()), { flush: "sync" });   // closed because the window became small: that is not his own step
watch(() => [S.right, S.chatId], ([r, id], [was, old]) => { if (id !== old || r) S.pv.from = ""; else if (S.narrow && was === "preview" && Date.now() - shrunk > 150) S.pv.from = id; }, { flush: "sync" });
watch(() => [chat.value?.id, chat.value?.status], ([id, n], [old, was]) => { if (id === old && was === "run" && n !== "run" && n !== "ask") A.sleep(500).then(back); });
function back() {
  const c = chat.value, v = pageOf(c); if (!v || !S.narrow || S.right || S.page !== "chat" || S.dialog || S.pv.from !== c.id || c.status === "run" || c.draft.text.trim()) return; const k = v.app.id + v.path, now = PAGES[k] && !brokenIn(v.app, v.path) && PAGES[k].make(S.files[c.project]).els;
  if (now && JSON.stringify(now) !== JSON.stringify(S.pv.seen[k])) { c.shut = false; S.right = "preview"; }
}

// ---------- Kural repairs what the preview shows
export const GOOD = markRaw({});                       // the last text of a page file that worked
const know = (l) => ({ ...JSON.parse(WELD_CELL[l]), ...JSON.parse(STORY[l]), ...(l === DE ? { "settings.save": "Speichern" } : {}) }), known = { ...LINE_SCANNER, ...WELD_TIMER, ...WELD_CELL, [LOGIN]: LOGIN_BEFORE };
const near = (x) => FLAGS.map((f) => [f, [...x].filter((c) => !f.includes(c)).length + Math.abs(f.length - x.length) + (f[0] === x[0] ? 0 : 2)]).sort((a, b) => a[1] - b[1])[0][0];
function repair(a, path) {   // -> { files, step, say, words } or null
  const F = S.files[a.pid], pk = a.repo + "/package.json";
  if (a.state === "crash") { const b = boot(a), t = txt(F, pk), last = b.lines.join("\n"), flag = last.match(/option `--([\w-]+)`/)?.[1], words = `${a.repo} does not start. Fix it.`; if (!b.bad) return { files: {}, words, say: `${a.repo} runs again.` };
    if (flag) return { words, step: "Read the output of cell-panel", files: { [pk]: t.replace(`--${flag}`, `--${near(flag)}`) }, say: `The start command had a typo: \`--${flag}\` instead of \`--${near(flag)}\`. ${a.repo} runs again.` };
    const f = last.match(/~\/([\w./-]+\.js)/)?.[1], g = f && (GOOD[f] || F[f]?.base || known[f]); if (f && g) return { words, step: `Read the output of ${a.repo}`, files: { [f]: F[f] ? heal(f, g) : g }, say: `\`${base(f)}\` was ${F[f] ? "broken" : "missing"}. ${a.repo} runs again.` };
    return { words, step: `Read the output of ${a.repo}`, files: { [pk]: F[pk]?.base || known[pk] }, say: `The start command in \`package.json\` was broken. ${a.repo} runs again.` }; }
  const x = brokenIn(a, path); if (x) { const g = GOOD[x.file] || F[x.file]?.base || known[x.file]; return { words: `The page is broken: ${base(x.file)}, line ${x.line}. Fix it.`, step: `Read \`${base(x.file)}\``, files: { [x.file]: heal(x.file, g) }, say: `Line ${x.line} of \`${base(x.file)}\` was not complete. The page works again.` }; }
  const e = a.errors; if (e.length) {
    const out = {}, say = [], many = e.length > 1, texts = e.filter((i) => i.lang), lim = [...new Set(e.filter((i) => !i.lang).map((i) => i.key))], name = (l) => [...new Set(l.map((i) => "`" + base(i.file) + "`"))].join(" and ");
    if (texts.length) { for (const f of [EN, DE]) { const l = texts.filter((i) => i.file === f); if (!l.length) continue; const o = JSON.parse(txt(F, f)), other = JSON.parse(txt(F, f === EN ? DE : EN)), have = know(f), n = {}; for (const k of new Set([...Object.keys(JSON.parse(STORY[f])), ...Object.keys(o), ...l.map((i) => i.key)])) if (k in o || l.some((i) => i.key === k)) n[k] = o[k] ?? have[k] ?? other[k] ?? k; out[f] = JSON.stringify(n, null, 2) + "\n"; } say.push(texts.length > 1 ? `The texts were missing in ${name(texts)}. They are back.` : `One text was missing in ${name(texts)}. It is back.`); }
    if (lim.length) { const v = txt(F, VUE); let t = txt(F, LIMITS); for (const k of lim) { const tag = v.match(new RegExp(`<SettingSlider\\b[^>]*label="settings\\.${k}"[^>]*/>`))?.[0] || "", at = (n, d) => +(tag.match(new RegExp(`:${n}="([^"]+)"`))?.[1] ?? d), q = k === "gasPreflow" ? 1000 : 1; t = t.replace(/\n\};/, `\n  ${k}: { min: ${at("min", 0) * q}, max: ${at("max", q === 1000 ? 5 : 100) * q}${q === 1000 ? ", step: 100" : ""} },\n};`); } out[LIMITS] = t; say.push(`cell-api had no limits for this value in \`limits.js\`, but its route asks for them. They are back, the same as on the panel.`); }
    return { words: `The page shows ${e.length} ${many ? "errors" : "error"}. Fix ${many ? "them" : "it"}.`, step: `Read ${name(e)}`, files: out, say: say.join("\n\n") };
  }
  return null;
}
export function repairOf(id, path) { const a = all().find((x) => x.id === id), r = a && repair(a, path); return r && { files: r.files, say: r.say }; }
// Kural repaired it while he could not watch: it starts by itself
watch(() => all().filter((a) => a.mend && a.state === "crash" && !boot(a).bad), (l) => { for (const a of l) { a.mend = false; startApp(a); } });
function heal(f, good) { const t = files.value[f]?.text || "", m = mend(good, t); return check({ [f]: { text: m } }, f) ? good : m; }   // his own lines stay when the page works with them
export async function fixApp(a, path = pageOf()?.path, own) {
  const c = chat.value, r = repair(a, path); if (!r || !c) return; if (own) r.words = own; if (A.blocked(c) || c.status === "run") { a.mend = a.state === "crash"; return A.send(c, r.words, [{ k: "element", t: a.repo, data: { app: a.id + path, id: "app", fix: a.id, path, file: Object.keys(r.files)[0] } }]); } const crash = a.state === "crash", list = Object.keys(r.files), title = r.words.split(/[:.]/)[0];
  const st = { id: "fix", title, read: [r.step || "Looked at the app", (r.step || "Looking at the app").replace(/^Read/, "Reading"), list.filter((p) => S.files[a.pid][p])], page: true, make: () => r.files, say: () => r.say, done: () => r.say };
  if (list.some((p) => A.accessIn(c, p) !== "edit")) return A.begin(c, st, r.words);   // a locked repo: the usual question
  A.name(c, title); A.mine(c, r.words); return A.work(c, [A.look(...st.read, 1100), A.edit(() => r.files), [async (j) => { if (crash && !(await startApp(a))) j.bad = true; }, 200], A.say((j) => (j.bad ? `${a.repo} still does not start. Look at its output.` : r.say))], { t: "", st });
}
// a waiting message or a typed sentence that means the same as "Fix it" in the preview. For jobs.js and intents.js: true = done here
export function previewWords(text) {
  const v = pageOf(), t = text.trim().replace(/[.!]+$/, ""), seen = S.page === "code" ? S.code[S.projectId]?.active === "@preview" : S.right === "preview";
  if (!v || !(/^(please )?(fix|repair) (the )?(page|preview|errors?|\d errors?|app|panel)\b|^cell-\w+ does not start|^the page (is broken|shows)/i.test(t) || (seen && /^(please )?(fix|repair) (it|this|that|them|these)$/i.test(t)))) return false; if (!repair(v.app, v.path)) return false; fixApp(v.app, v.path, text.trim()); return true;
}

// ---------- what can go wrong, for "Things to try"
const panelApp = () => apps("weld-cell")[0], note = (p) => { GOOD[p] = files.value[p].text; };
export const breakApp = () => { note(VUE); A.setText(VUE, files.value[VUE].text.replace(/(<SettingSlider label="settings\.wireSpeed"[^>]*?) \/>/, "$1")); };
export const errorApp = () => { note(DE); try { const o = JSON.parse(files.value[DE].text); delete o["settings.current"]; delete o["settings.wireSpeed"]; A.setText(DE, JSON.stringify(o, null, 2) + "\n"); S.pv.lang = "de"; } catch {} };
export async function crashApp() { const a = panelApp(), p = "cell-panel/package.json"; A.setText(p, files.value[p].text.replace(/"dev": "[^"]*"/, '"dev": "vite --host --prot 5173"')); stopApp(a); return startApp(a); }
export async function takePort() { const a = panelApp(); stopApp(a); S.pv.hog = 5173; await startApp(a); S.pv.hog = 0; }
export function mendApp() { for (const p of [VUE, DE, EN, "cell-panel/package.json"]) { const f = S.files["weld-cell"][p]; if (f && (check(S.files["weld-cell"], p) || /--prot/.test(f.text))) f.text = GOOD[p] || f.base; } }
