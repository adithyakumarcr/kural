// A project appears: from a folder, from a server, or from the first sentence he types. Owner: around
import { S, fresh, project, chat } from "../../core/store.js";
import * as A from "../../core/actions.js";
import { SKIP, BIN, MAX } from "./folder.js";
export const slug = (t) => t.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const nice = (t) => { const w = t.replace(/[-_]+/g, " ").trim(); return w ? w[0].toUpperCase() + w.slice(1) : ""; };   // the name of a project comes from its folder
export const ownerOf = (repo) => S.projects.find((p) => !p.none && p.repos.some((r) => r.id === repo));      // the project that has this repo already
const set = (o) => Object.fromEntries(Object.entries(o).map(([p, t]) => [p, { text: t, base: t }]));
const kind = (f, r) => { const l = Object.keys(f).filter((p) => p.startsWith(r + "/")), n = (re) => l.filter((p) => re.test(p)).length; return n(/\.vue$/) ? "Vue" : n(/\.py$/) ? "Python" : n(/\.[jt]sx?$/) ? "JavaScript" : n(/\.md$/) === l.length ? "Documents" : ""; };
// the page he is on stays: Chat gets an empty chat of the new project, Code shows its files. What he typed already comes along
function move(id) {
  const was = project.value, typed = was?.none ? chat.value?.draft : null, page = S.page === "code" ? "code" : "chat"; if (was?.none) { S.chats = S.chats.filter((c) => c.project !== "none"); S.projects = S.projects.filter((p) => !p.none); delete S.files.none; } S.first = false; S.right = null; S.wide = false;
  A.openProject(id, page); const c = S.chats.find((x) => x.project === id && x.isNew && !x.items.length) || A.newChat(); S.chatId = c.id; if (typed && (typed.text || typed.chips.length)) c.draft = typed; S.line.focus = Math.random();
}
// repos: [names]. files: {"repo/path": text}. look: he does not trust it, so Kural only reads
export function addProject({ name, repos, files, look = false, own = false }) {
  const ready = fresh().projects.find((p) => p.repos.length === repos.length && p.repos.every((r) => repos.includes(r.id)));   // one of the examples: with its stories
  if (ready && !S.projects.some((p) => p.id === ready.id)) { S.projects.push({ ...ready, name: A.freeName(name || ready.name), lastChat: "" }); S.code[ready.id] ||= fresh().code[ready.id] || { open: [], active: "", closed: [], side: "files" }; move(ready.id); return ready.id; }
  let id = slug(name) || "project"; while (S.projects.some((p) => p.id === id) || S.files[id]) id += "-2"; const f = set(files), first = Object.keys(f).find((p) => /readme/i.test(p)) || Object.keys(f)[0] || "";
  S.files[id] = f; S.chatFolders[id] = []; S.code[id] = { open: first ? [first] : [], active: first, closed: repos.length > 4 ? repos.slice(1) : [], side: "files" };
  S.projects.push({ id, name: A.freeName(name), color: (S.projects.length % 4) + 1, about: "", shared: [], own, lastChat: "", lastPage: "chat", repos: repos.map((r) => ({ id: r, kind: kind(files, r), access: look ? "context" : "edit" })) }); move(id); A.tick("own"); return id;
}
// the example with its chats. Nothing works in it yet
export function openExample() { if (S.note?.now) S.note = null; const all = fresh(), p = all.projects.find((x) => x.id === "weld-cell"); if (!S.projects.some((x) => x.id === p.id)) { S.chats.push(...all.chats.filter((c) => c.project === p.id && c.status !== "run")); addProject({ repos: p.repos.map((r) => r.id), files: {} }); } if (!chat.value?.draft.text) A.openChat(p.lastChat); A.tick("example"); S.line.focus = Math.random(); }
export function addRepos({ repos, files, look = false }) {   // into the project that is open
  const p = project.value, l = repos.filter((r) => !p.repos.some((x) => x.id === r)); for (const [path, t] of Object.entries(files)) if (l.includes(path.split("/")[0])) S.files[p.id][path] = { text: t, base: t }; for (const r of l) p.repos.push({ id: r, kind: kind(files, r), access: look ? "context" : "edit" }); S.dialog = null; return l.length;
}
// ---------- a folder of this computer. list: File[] with webkitRelativePath. gits: folders with a .git inside, if the browser showed them
const MADE = /^(package\.json|pyproject\.toml|setup\.py|Cargo\.toml|go\.mod|CMakeLists\.txt|composer\.json|pom\.xml|build\.gradle|docker-compose\.ya?ml)$/;
export async function readFolder(list, gits = [], seen = () => {}, stopped = () => false) {
  const path = (f) => f.webkitRelativePath || f.name, root = path(list[0]).split("/")[0], git = new Set(gits), made = new Set(); for (const f of list) { const p = path(f), g = p.match(/^(.*?)\/\.git\//); if (g) git.add(g[1]); if (!SKIP.test(p)) { const a = p.split("/"); if (a.length === 3 && MADE.test(a[2])) made.add(a[0] + "/" + a[1]); if (a.length === 2 && MADE.test(a[1])) made.add(root); } }
  const all = list.filter((f) => !SKIP.test(path(f))), pick = all.filter((f) => !BIN.test(f.name) && f.size < 400000).slice(0, MAX), out = {}; let n = 0;
  for (const f of pick) { if (stopped()) return null; let t = null; try { t = await f.text(); } catch {} seen(++n, pick.length); if (t !== null && !t.includes("\u0000")) out[path(f)] = t; }
  if (!Object.keys(out).length) return { name: root, none: true }; const under = git.size ? git : made, many = under.has(root) ? [] : [...under].filter((r) => r.startsWith(root + "/") && Object.keys(out).some((p) => p.startsWith(r + "/"))).sort();
  if (many.length < 2) return { name: root, repos: [root], files: out, left: all.length - Object.keys(out).length };
  const id = (r) => r.split("/").pop(), files = {}; for (const [p, t] of Object.entries(out)) { const r = many.find((m) => p.startsWith(m + "/")); if (r) files[id(r) + p.slice(r.length)] = t; } return { name: root, repos: many.map(id), files, left: all.length - Object.keys(files).length };
}
// ---------- he types without a folder: the first file makes the folder. The page is the example Weld timer, it is in the files and in the preview
// a sentence about code that is not here: nothing is made up. His words stay in the box, and come along into the folder he opens
const CODE = /\b(gas|pre-?flow|post-?flow|panel|sliders?|robot|controller|log ?in|tablet|cell|weld[- ]module|api|repos?|branch|commit|pull request|tests?|bugs?|fix|refactor|rename|this (file|code|project|page))\b/i, NEW = /\b(timer|arc-?on|per shift|(a|an|one|new|small|little|simple) ([\w-]+ ){0,2}(page|app|tool|website|site|script|game|list|calculator))\b/i;
export const needsCode = (text) => CODE.test(text) && !NEW.test(text);
export async function firstJob(c, text, chips = []) {
  if (needsCode(text)) { c.draft.text = text; c.draft.chips = [...chips]; const go = (f) => () => { S.note = null; f(); }; const ex = { text: "Open the example", run: go(openExample) }; S.note = { chat: c.id, now: true, text: "This needs your code.", get button() { return S.page === "chat" ? "" : "Open a folder"; }, run: go(() => (S.dialog = { name: "project", step: "folder" })), get also() { return S.page === "chat" ? null : ex; } };   // in Chat the same buttons stand under the box already
    S.line.focus = Math.random(); return; }
  if (A.blocked(c) || c.status === "run") { c.queue.push({ text, chips }); return; }
  const all = fresh(), p = all.projects.find((x) => x.id === "weld-timer"), id = p.id, F = Object.fromEntries(Object.entries(all.files[id]).map(([path, f]) => [path, f.text])), like = /timer|arc|shift|weld|time/i.test(text);
  Object.assign(c, { title: p.name, isNew: false }); A.mine(c, text, chips);
  const folder = () => {
    S.files[id] = {}; S.chatFolders[id] ||= []; S.terms[id] ||= []; S.commits[id] ||= []; S.cwd[id] = id; S.code[id] = { open: [], active: "", closed: [], side: "files" };
    S.projects = [...S.projects.filter((x) => !x.none && x.id !== id), { ...p, lastChat: c.id }]; c.project = id; if (S.chatId === c.id) { S.projectId = id; S.first = false; } delete S.files.none;
  };
  return A.work(c, [A.look("Planned one page", "Planning one page", null, 1200), [folder, 0], A.edit(() => F), [() => { S.code[id].open = [Object.keys(F)[0]]; S.code[id].active = Object.keys(F)[0]; }, 0],
    A.say("The first version is there: one page that shows the arc-on time of the early and the late shift, day by day. The numbers are examples, they stand at the top of `timer.js`."),
    [() => { c.items.push({ k: "line", t: `Saved in ${S.os === "win" ? "C:\\Users\\you\\Kural\\weld-timer" : "~/Kural/weld-timer"}.` }); if (!like) c.items.push({ k: "line", t: "This demo has no AI behind it, so you see its example page." }); A.tick("first"); }, 0]]);
}
