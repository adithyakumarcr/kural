// Finding things by a few letters: for the Ctrl P box (QuickBox.vue) and for @ in the chat box (Composer.vue). Best match first. Owner: composer
import { computed, reactive } from "vue";
import { S, files, project, code, chat, base, repoOf } from "./store.js";
import * as A from "./actions.js";
import { symbols } from "../views/code/outline.js";

const plain = (t) => t.toLowerCase().replace(/[\s_\-.]+/g, ""), esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// how well do the letters q fit the name t? 0 = not at all, 100 = the same
export function fit(q, t, loose = true) {
  const a = q.trim().toLowerCase(), b = t.toLowerCase(), pa = plain(a), pb = plain(b); if (!a || !pa) return 0; const stem = b.replace(/\.\w+$/, ""), short = Math.min(4, b.length / 12);
  if (a === b) return 100; if (a === stem || pa === plain(stem)) return 98; if (b.startsWith(a)) return 92 - short;
  if (new RegExp("(^|[^a-z0-9])" + esc(a)).test(b) || new RegExp("[a-z0-9]" + esc(a[0].toUpperCase() + a.slice(1))).test(t)) return 82 - short;
  if (b.includes(a) || (pa.length > 2 && pb.includes(pa))) return 70 - short;
  const w = a.split(/\s+/); if (w.length > 1 && w.every((x) => b.includes(x))) return 64 - short;
  if (loose && pa.length > 2) { const caps = plain((t[0] || "").toUpperCase() + t.slice(1).replace(/[^A-Za-z0-9]+(.)/g, (_, c) => c.toUpperCase()).replace(/[a-z0-9]/g, "")); if (caps.startsWith(pa)) return 60; let i = 0, gaps = 0, last = -1; for (const ch of pa) { const n = pb.indexOf(ch, i); if (n < 0) return 0; if (last >= 0 && n > last + 1) gaps++; last = n; i = n + 1; } return gaps <= 2 ? 44 - gaps * 4 : 0; }
  return 0;
}

const good = (l) => l.filter((x) => x.s > l[0].s - 48);   // with a clear winner the far-fetched ones go

// ---------- files. The last ones he had open come first
const seen = reactive({}); export const saw = (path) => { const l = (seen[S.projectId] ||= []); if (path[0] === "@" || !files.value[path] || l[0] === path) return; seen[S.projectId] = [path, ...l.filter((p) => p !== path)].slice(0, 30); };
export function recent(n = 5) {
  const here = S.page === "code" ? code.value.active : "", all = [...(seen[S.projectId] || []), ...code.value.open, ...S.chats.filter((c) => c.project === S.projectId).flatMap((c) => c.did || []), ...Object.keys(files.value).filter((p) => /\/(src|weld|app|lib)\//.test(p)), ...Object.keys(files.value)];
  return [...new Set(all)].filter((p) => p !== here && files.value[p] && !/__init__\.py$/.test(p)).slice(0, n);
}
const dir = (p) => p.split("/").slice(0, -1).join("/");
export function filesFor(q, max = 8) {
  const l = recent(6), out = []; for (const p of Object.keys(files.value)) { const n = fit(q, base(p)), s = n || (q.length > 1 ? fit(q, p, false) * 0.6 : 0); if (s) out.push({ p, s: s + (l.includes(p) ? 5 - l.indexOf(p) * 0.6 : 0) + (p === code.value.active ? 3 : 0) }); }
  return good(out.sort((a, b) => b.s - a.s || a.p.length - b.p.length)).slice(0, max);
}
export const words = (q) => { try { return new RegExp(q.trim().split(/\s+/).map(esc).join("[\\s_\\-.]*"), "i"); } catch { return null; } };
// a piece of a line with the match in it: [before, match, after]
export function piece(line, re, len = 78) { const t = line.trim().replace(/\s+/g, " "), m = re && t.match(re); if (!m) return [t.slice(0, len), "", ""]; const from = Math.max(0, m.index - 24), a = (from ? "…" : "") + t.slice(from, m.index); return [a, m[0], t.slice(m.index + m[0].length, Math.max(m.index + m[0].length, from + len))]; }
export function textIn(q, max = 4) {
  const re = words(q), out = []; if (!re || q.trim().length < 2) return out; const act = code.value.active, near = (p) => (p === act ? 2 : repoOf(p) === repoOf(act || "") ? 1 : 0);
  for (const [p, f] of Object.entries(files.value).sort(([a], [b]) => near(b) - near(a))) { let own = 0; const L = f.text.split("\n"); for (let i = 0; i < L.length && own < 2; i++) if (L[i].length < 400 && re.test(L[i])) { own++; out.push({ p, line: i + 1, m: piece(L[i], re, 64) }); if (out.length >= max) return out; } }
  return out;
}

const clean = (t) => t.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[`*#|]/g, "");
// ---------- chats: the title or the words inside. line = the piece of text it stands in
const said = (i) => [i.t, i.s, i.cmd, ...(Array.isArray(i.out) ? i.out : []), ...(Array.isArray(i.steps) ? i.steps.map((x) => (typeof x === "string" ? x : x?.t)) : [])].filter((x) => typeof x === "string").flatMap((x) => x.split("\n"));
export function chatsFor(q, pid, max = 4) {
  const re = words(q), out = []; if (!re) return out;
  for (const c of S.chats) { if ((pid === "*" ? c.project === S.projectId : c.project !== pid) || c.parent || !c.items.length) continue; const s = fit(q, c.title, false); let line = null; if (q.trim().length > 1) for (const i of c.items) { const l = said(i).filter((x) => re.test(clean(x))), t = l.find((x) => x.trim()[0] !== "|") || l[0]; if (t) { line = piece(clean(t), re); break; } } if (s || line) out.push({ c, s: s || 40, m: line }); }
  return out.sort((a, b) => b.s - a.s).slice(0, max);
}
export const lastChats = (n = 3, but = "") => S.chats.filter((c) => c.project === S.projectId && c.items.length && !c.parent && c.id !== but).slice(0, n);
/** Opens a chat where these words stand. */
export function openChatAt(c, words_) {
  A.openChat(c.id, S.page === "code" ? "code" : "chat"); if (!words_) return; const want = words_.replace(/^…/, "").trim().slice(0, 40).toLowerCase();
  setTimeout(() => { const l = [...document.querySelectorAll(".items *, .cb *")].filter((e) => e.textContent.replace(/\s+/g, " ").toLowerCase().includes(want)); l.at(-1)?.scrollIntoView({ block: "center" }); }, 60);
}

// ---------- settings: every row can be found by the words people use for it
const SET = [
  ["Colour", "Look", "colour color accent peacock blue green copper theme colour theme"], ["Theme, light or dark", "Look", "theme dark mode light mode dark light night system look appearance"], ["App font", "Look", "app font typeface letters"], ["Code font", "Look", "code font typeface monospace editor font"], ["Text size", "Look", "text size font size bigger smaller zoom"],
  ["Claude account", "AI", "claude account login sign in plan limit usage"], ["API key", "AI", "api key token"], ["ChatGPT", "AI", "chatgpt codex openai account"], ["Always allowed", "AI", "permissions ask before commands new commands always allowed"], ["Your own rules", "AI", "personal rules own rules every project"],
  ["Connectors", "Connections", "connections connectors services azure devops github jira pull requests"], ["Plugins", "Connections", "plugins skills team skills marketplace"], ["Devices", "Connections", "devices robot ssh cell-robot panel-pi raspberry"],
  ["Voice", "Voice", "voice talk microphone speak speech"], ["Notifications", "General", "notifications sound tell me"], ["Keyboard shortcuts", "General", "keyboard shortcuts keys hotkeys keybindings"], ["Version and updates", "General", "version update updates about release"], ["Go back to 1.3", "General", "go back downgrade old version 1.3"], ["Storage", "General", "storage disk free up clean"], ["What leaves this computer", "General", "privacy data telemetry"],
];
export function settingsFor(q, max = 3) {
  const a = q.trim().toLowerCase(), out = []; if (a.length < 2) return out;
  for (const [t, page, k] of SET) { const s = t.toLowerCase() === a ? 100 : a.length > 2 && new RegExp("(^| )" + esc(a) + "( |$)").test(k) ? 99 : a.length > 2 && new RegExp("(^| )" + esc(a)).test(k) ? 84 : fit(q, t, false) * 0.9; if (s > 50) out.push({ t, page, s }); }
  for (const [t, k] of [["Repos", "repos repositories folders access context only"], ["Rules", "rules claude.md agents.md guidelines"], ["Memory", "memory remember"]]) if (!project.value.none && a.length > 2 && new RegExp("(^| )" + esc(a)).test(k)) out.push({ t: `${t} of ${project.value.name}`, page: "", s: 96 });
  return out.sort((x, y) => y.s - x.s).slice(0, max);
}

// ---------- names in the open file
export function namesFor(q, path = code.value.active) { const f = files.value[path], l = f ? symbols(f.text, path) : []; if (!q.trim()) return l; return l.map((o) => ({ o, s: fit(q, o.n) })).filter((x) => x.s).sort((a, b) => b.s - a.s || a.o.line - b.o.line).map((x) => x.o); }

// names in all files of the project: classes, functions and constants of the code
const allNames = computed(() => Object.entries(files.value).filter(([p]) => /\.(py|[mc]?[jt]sx?|vue)$/.test(p)).flatMap(([p, f]) => symbols(f.text, p).filter((o) => /symClass|symMethod/.test(o.k) || (/symConstant|symVariable/.test(o.k) && !o.d)).map((o) => ({ p, n: o.n.replace(/ callback$/, ""), line: o.line }))));
export function namesEverywhere(q, max = 40) { const act = code.value.active, near = (p) => (p === act ? 4 : repoOf(p) === repoOf(act || "") ? 2 : 0) - (/(^|\/)tests?\//.test(p) ? 3 : 0); if (!q.trim()) return allNames.value.slice(0, max); return allNames.value.map((o) => ({ o, s: fit(q, o.n) })).filter((x) => x.s).sort((a, b) => b.s + near(b.o.p) - a.s - near(a.o.p)).slice(0, max).map((x) => x.o); }

// ---------- @ in the chat box: files, folders, chats, other projects, devices in one list
export function atList(q, max = 8) {
  const out = [], put = (s, t, end, chip) => s && out.push({ s, t, end, chip }), me = chat.value, dirs = [...new Set(Object.keys(files.value).flatMap((p) => { const a = p.split("/").slice(0, -1); return a.map((_, i) => a.slice(0, i + 1).join("/")); }))], file = (p, s) => put(s, base(p), dir(p), { k: "file", t: base(p), path: p }), folder = (d, s) => put(s, base(d), "folder", { k: "folder", t: base(d), path: d });
  const chats = S.chats.filter((c) => c.project === S.projectId && c !== me && c.items.length && !c.parent), others = S.projects.filter((p) => p.id !== S.projectId && !p.none), dev = S.devices || [], T = { chat: (c, s) => put(s, c.title, "chat", { k: "chat", t: c.title, id: c.id }), proj: (p, s) => put(s, p.name, "project", { k: "project", t: p.name, id: p.id }), dev: (d, s) => put(s, d.id, "device", { k: "device", t: d.id, id: d.id }) };
  if (!q.trim()) { [...new Set([files.value[code.value.active] ? code.value.active : "", ...recent(4)])].filter(Boolean).slice(0, 4).forEach((p) => file(p, 9)); chats.slice(0, 2).forEach((c) => T.chat(c, 8)); others.slice(0, 2).forEach((p) => T.proj(p, 7)); dev.slice(0, 2).forEach((d) => T.dev(d, 6)); return out; }
  const long = /\s/.test(q); if (!long) { for (const { p, s } of filesFor(q, max)) file(p, s); for (const d of dirs) folder(d, fit(q, base(d)) - 2); for (const d of dev) T.dev(d, fit(q, d.id)); }
  const title = (t) => (long ? (t.toLowerCase().startsWith(q.toLowerCase()) ? 90 : 0) : fit(q, t, false) * 0.97); for (const c of chats) T.chat(c, title(c.title)); for (const p of others) T.proj(p, title(p.name));
  return good(out.filter((x) => x.s > 0).sort((a, b) => b.s - a.s)).slice(0, max);
}
// ---------- / in the chat box
export const SKILLS = [
  ["Team skills", "prd", "Write down what to build"], ["Team skills", "review", "A second look at the changes"], ["Team skills", "code-debug", "Find the cause of a bug"], ["Team skills", "create-pr", "Open a pull request"],
  ["Yours", "pr-summary", "Sum up a pull request"], ["Kural", "plan", "Think first, change nothing"], ["Kural", "improve", "Make my words clearer"], ["Kural", "split", "Several agents at once"],
];
export function slashList(q, { words: w = "", agent = false } = {}) {
  const team = S.connectors?.find((c) => c.id === "skills")?.on !== false; let l = SKILLS.filter(([g, n]) => (team || g !== "Team skills") && !(agent && /^(plan|split)$/.test(n)) && !(n === "improve" && !w.trim()));
  if (q) l = l.map((x) => ({ x, s: fit(q, x[1]) || fit(q, x[2]) * 0.4 })).filter((x) => x.s > 25).sort((a, b) => b.s - a.s).map((x) => x.x);
  let g = ""; return l.map(([group, n, s]) => { const o = { t: "/" + n, n, end: s, cap: !q && group !== g ? group : "" }; g = group; return o; });
}
