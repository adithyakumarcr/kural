// What stands in a chat box and is not sent yet: text and chips. It belongs to the chat. Owner: composer
// chip: { k: "file"|"folder"|"lines"|"text"|"image"|"element"|"term"|"device"|"project"|"chat"|"skill", t: "label", path?, from?, to?, data?, id?, auto? }
// auto: true = the open file or the selected lines in Code, Kural takes them along by itself. Core/Chip.vue draws a chip, in the box and in a sent message.
import { S, chat, files, base } from "./store.js";
import * as A from "./actions.js";
export * from "./voice.js";

const same = (a, b) => a.k === b.k && (a.path ? a.path === b.path && a.from === b.from && a.to === b.to : a.t === b.t) && a.data === b.data;
export function addChip(chip, c = chat.value) { if (!c.draft.chips.some((x) => same(x, chip))) c.draft.chips.push(chip); S.line.focus = Math.random(); }
export function dropChip(i, c = chat.value) { c.draft.chips.splice(i, 1); }
export const hasDraft = (c) => !!(c?.draft?.text.trim() || c?.draft?.chips.length);
export const linesLabel = (path, from, to) => `${base(path)} ${from}${to > from ? ` to ${to}` : ""}`;
/** The marked lines go into the chat box ("Add to chat", Ctrl L). */
export function addLines(path = S.caret.path, from = S.caret.from, to = S.caret.to, c = chat.value) { const n = files.value[path]?.text.split("\n").length || to; from = Math.min(from, n); to = Math.min(Math.max(from, to), n); addChip({ k: "lines", t: linesLabel(path, from, to), path, from, to }, c); }
/** A file or a folder of the project goes into the chat box ("Add to Chat" in the Explorer, or @). */
export function addPath(path, c = chat.value) { const f = files.value[path], chip = { k: f ? "file" : "folder", t: base(path), path }; secret(path) ? ask([base(path)], () => addChip(chip, c), c) : addChip(chip, c); }

// ---------- files that may hold a password: Kural asks first
export const secret = (name) => { const n = base(name).toLowerCase(); return /^\.env(\.|$)/.test(n) ? !/example|sample|template/.test(n) : /^id_(rsa|ed25519|ecdsa|dsa)$|\.(pem|key|pfx|p12|kdbx|ppk)$|^(credentials|secrets?)(\.|$)|^\.(npmrc|pypirc|netrc|git-credentials)$/.test(n); };
function ask(names, add, c) { S.note = { now: true, chat: c.id, text: `${names.length > 2 ? `${names.slice(0, 2).join(", ")} and ${names.length - 2} more` : names.join(" and ")} may hold a password.`, button: "Add anyway", run: () => { S.note = null; add(); }, also: { text: "Skip", run: () => { S.note = null; S.line.focus = Math.random(); } } }; }

// ---------- files from the computer. They stay in this page: nothing is saved, nothing is sent
const PIC = /^image\/(png|jpe?g|gif|webp|bmp|svg\+xml|avif)$/, read = (f, how) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => ok(null); r[how](f); });
async function toChip(f) {
  if (PIC.test(f.type)) return { k: "image", t: f.name || "Picture", data: await read(f, "readAsDataURL") };
  const t = f.size < 3e6 ? await read(f, "readAsText") : ""; return { k: "file", t: f.name, size: f.size, data: t && !t.includes("\u0000") ? t : undefined };
}
export async function addFiles(list, c = chat.value) {
  const all = [...list], big = all.filter((f) => f.size > 2e7), ok = all.filter((f) => f.size <= 2e7), key = ok.filter((f) => secret(f.name)); if (!c) return;
  for (const f of ok.filter((x) => !secret(x.name))) addChip(await toChip(f), c);
  if (key.length) ask(key.map((f) => f.name), async () => { for (const f of key) addChip(await toChip(f), c); }, c);
  else if (big.length) A.lineNote(big.length > 1 ? "These files are too big. 20 MB is the most." : `${big[0].name} is too big. 20 MB is the most.`);
}
// a long paste becomes a chip, so the box stays small
export const isLong = (t) => t.split("\n").length > 20 || t.length > 2400;
export const lineCount = (t) => t.replace(/\n$/, "").split("\n").length;
export const addPasted = (t, c = chat.value) => addChip({ k: "text", t: `Pasted text, ${lineCount(t) > 1 ? lineCount(t).toLocaleString("en-GB") + " lines" : t.length.toLocaleString("en-GB") + " letters"}`, data: t }, c);

// ---------- one short line above the box that goes away by itself (S.note). What stood there before comes back
export function lineNote(text, o = {}) { const before = S.note?.ms ? S.note.before : S.note, n = Math.random(); S.note = { text, ...o, n, ms: o.ms || 6000, before }; setTimeout(() => { if (S.note?.n === n) S.note = before || null; }, (o.ms || 6000) * A.FAST.v); }

// ---------- a click on a chip shows what is in it. Used in the box and in sent messages
export function openChip(x) {
  if (x.k === "chat" && S.chats.some((c) => c.id === x.id)) return A.openChat(x.id);
  if (x.path && files.value[x.path]) return A.openFile(x.path, x.from, x.to); if (x.k === "element") return A.show("preview");
  S.dialog = { name: "view", chip: x };
}
