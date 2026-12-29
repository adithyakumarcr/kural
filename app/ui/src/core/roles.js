// Roles on the page: their signs and colours, who answers in a chat, and the one he is writing in Settings > Roles. What they are: app/host/roles.
import { computed, reactive, watch } from "vue"; import { S, project } from "./store.js"; import * as A from "./actions.js"; import { CI } from "../parts/icons.js"; import { roleLines } from "./rolecolors.js";
Object.assign(CI, { telescope: 0xeb68, law: 0xeb12, mortar: 0xeb21, pencil: 0xea73, bulb: 0xea61, tools: 0xeb6d, circuit: 0xeabe, database: 0xeace, paint: 0xeb2a, megaphone: 0xeb1e, people: 0xea7e, checklist: 0xeab3, compass: 0xebd5, target: 0xebf8, package: 0xeb29, heart: 0xeb05, smiley: 0xeb54 });
/** The signs to choose from, in the order they are shown. The names are the host's (roles/neat.js). */
export const SIGNS = ["person", "telescope", "search", "eye", "law", "mortar", "shield", "beaker", "pencil", "book", "bulb", "bug", "tools", "gear", "robot", "circuit", "database", "graph", "terminal", "globe", "paint", "megaphone", "comment", "people", "checklist", "compass", "target", "calendar", "package", "bolt", "heart", "smiley"];
const lines = computed(() => (S.look.mode, roleLines(A.theme()))); export const colorOf = (n) => lines.value[(n || 1) - 1] || lines.value[0];

export const roleOf = (id) => S.roles.find((r) => r.id === id);
/** The role of a chat that stands in no list any more. The chat keeps its text. */
export const away = (id) => S.ready && !!id && !roleOf(id);
/** What became of it: his own he deleted; one of the project is a file, which may be gone or in a folder that is not there now. */
export const lostHow = (id, short) => (id.startsWith("p:") ? (short ? "not in the project" : "is not in the project any more") : short ? "deleted" : "was deleted");
/** Those he can choose in this project: the ready made ones, his own, the project's. */
export const usable = (pid = S.projectId) => S.roles.filter((r) => !r.hidden && (r.from !== "project" || r.project === pid));
const face = (r) => ({ id: r.id, name: r.name, sign: r.sign, color: r.color, ...(r.mode ? { mode: r.mode } : {}) });
const STRICT = ["auto", "agent", "plan"], at = (m) => STRICT.indexOf(m);
/** The mode that counts in a chat: a role makes it stricter, never freer (the host decides by the same rule). */
export const modeOf = (c) => (c?.role?.mode && at(c.role.mode) > at(c.mode) ? c.role.mode : c?.mode);
/** Why a mode can't be chosen here, or "". */
export const shut = (c, mode) => (c?.role?.mode && at(c.role.mode) > at(mode) ? (c.role.mode === "plan" ? `${c.role.name} changes nothing` : `${c.role.name} always asks before commands`) : "");
/** A chat without a name of its own is called after its role. */
export const called = (c) => (c?.title === "New chat" && c.role ? c.role.name : c?.title || "");
/** What a role does, for the big question of an empty chat. */
export const doesOf = (c) => (c?.role && roleOf(c.role.id)?.does) || "";

/** Gives a chat a role ("": none). One out of the project's files is shown to him first, once. then: what goes on after his yes. */
export function choose(c, id, then) {
  const r = id && roleOf(id); if (id && !r) return; if (r?.ask) return void (S.dialog = { name: "role", id, then: () => choose(c, id, then) });
  if (c.id) A.setChat(c.id, { role: id }); else { const was = c.role && c.before !== undefined && c.model === roleOf(c.role.id)?.model ? c.before : c.model; Object.assign(c, { role: r ? face(r) : null, before: r?.model ? was : undefined, model: r?.model || was }); } then?.();
}
/** "New chat as ..." */
export function chatAs(id) { const r = roleOf(id); if (!r) return; const go = async () => { if (S.page !== "code") A.go("chat"); await A.newChat({ role: id }); S.focusBox++; }; if (r.ask) S.dialog = { name: "role", id, then: go }; else go(); }
// a menu of roles opens (the chat box, the list, a pane's plus): those of the project are files, and may have changed
watch(() => S.menu, (m) => { if (/^(?:as |new-as$|role-)/.test(m || "")) A.call("role.look"); });
/** The rows of a menu of roles. */
export function rows(pid, pick, on) {
  const row = (r) => ({ t: r.name, s: r.does, i: r.sign, c: colorOf(r.color), on: r.id === on, run: () => pick(r.id) }), l = usable(pid), mine = l.filter((r) => r.from === "mine"), here = l.filter((r) => r.from === "project");
  return [...l.filter((r) => r.from === "kural").map(row), ...(mine.length ? [{ cap: "Yours" }, ...mine.map(row)] : []), ...(here.length ? [{ cap: `From ${S.projects.find((p) => p.id === pid)?.name || "the project"}` }, ...here.map(row)] : [])];
}
export const make = () => { begin(); A.settingsPage("Roles"); };

// ---------- the one he writes. It stays here when he closes the settings: nothing he wrote is lost
export const form = reactive({ on: false, id: "", words: "", busy: false, note: "", err: "", was: "", role: null });
const EMPTY = { name: "", sign: "person", color: 1, does: "", instructions: "", model: "", effort: "", mode: "" };
const another = (name) => { const has = new Set((S.roles || []).filter((x) => x.from !== "project").map((x) => x.name.toLowerCase())); let n = name; for (let i = 2; has.has(n.toLowerCase()); i++) n = `${name.slice(0, 27)} ${i}`; return n; };      // (a copy can be saved as it stands)
export const dirty = () => form.on && !!form.role && JSON.stringify(form.role) !== form.was;
/** r: change this one; with copy a new one that begins like it. Nothing: "What should it do?" */
export function begin(r, copy) {
  if (!r && form.on && !form.id) return; Object.assign(form, { on: true, id: r && !copy ? r.id : "", words: "", busy: false, note: "", err: "", role: r ? { ...EMPTY, ...Object.fromEntries(Object.keys(EMPTY).filter((k) => r[k]).map((k) => [k, r[k]])) } : null }); if (r && copy) form.role.name = another(r.name); form.was = r && !copy ? JSON.stringify(form.role) : "";
}
watch(() => JSON.stringify(form.role), () => { form.err = ""; });      // he goes on writing: what was missing is old
export const end = () => Object.assign(form, { on: false, id: "", words: "", role: null, note: "", err: "", busy: false });
export const byHand = () => { form.role = { ...EMPTY, instructions: form.words.trim() }; form.note = ""; };
/** He doesn't want to wait for it: his words stay. */
export const halt = () => { form.busy = false; };
export async function write() {
  const words = form.words.trim(); if (!words || form.busy) return; form.busy = true; form.err = ""; const r = await A.call("role.write", { words }); if (!form.busy) return; form.busy = false; if (!form.on || form.words.trim() !== words) return;
  if (!r.ok || !r.role) return void (form.err = r.t || "That didn’t work."); form.role = { ...EMPTY, ...r.role }; form.note = r.t || "";
}
/** -> its id, or "" when something is missing (form.err says what). */
let saving = null; export const save = () => (saving ||= store().finally(() => { saving = null; }));      // (a double click makes one role, not two)
async function store() {
  form.err = ""; const role = Object.fromEntries(Object.entries(JSON.parse(JSON.stringify(form.role))).filter(([, v]) => v !== "")), r = await A.call("role.save", { ...(form.id ? { id: form.id } : {}), role });
  if (!r.ok) { form.err = r.t || "That didn’t work."; if (r.why === "gone" && form.id) { form.id = ""; form.was = ""; form.err = "This role was deleted meanwhile. Save makes a new one of it."; } return ""; } end(); return r.id;
}
export async function remove(r) { if ((await A.act("role.delete", { id: r.id })).ok) A.toast(`${r.name} is deleted`, () => A.act("role.putBack", { id: r.id })); }
/** The repositories of the project he is in that a role can be put into. */
export const homes = computed(() => (project.value.none ? [] : project.value.repos.filter((r) => r.trust === "yes" && !r.missing && r.access === "edit")));
