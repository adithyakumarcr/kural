// What he added that can't go along as words: a pasted file (no path on the disk) and a very long paste become files of the
// chat, and the message carries the path. A file that lies in a repository is called as he calls it.
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const LONG = 200000, DATA = /^data:[^;,]*;base64,/;

/** chips -> chips. dir: the chat's own folder for them. rel(abs): "repo/path" or "". */
function added(chips, { dir, rel = () => "" }) {
  return chips.map((c) => {
    const d = typeof c.data === "string" ? c.data : null, pasted = !!d && (c.keep || (d.length > LONG && !d.startsWith("data:image/")));
    if (pasted) {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
      // (its own folder: two pasted files of one name stay apart, and keep it)
      const own = fs.mkdtempSync(path.join(dir, "f-")), name = String(c.t || "").replace(/[\\/\0-\x1f]+/g, " ").replace(/^\.+$/, "").trim().slice(-120), file = path.join(own, c.k === "paste" || !name ? "pasted.txt" : name);
      fs.writeFileSync(file, c.keep && DATA.test(d) ? Buffer.from(d.replace(DATA, ""), "base64") : d, { mode: 0o600 });
      const { data, keep, ...rest } = c; return { ...rest, path: file, disk: true };
    }
    if (!c.disk || typeof c.path !== "string") return c;
    const near = rel(c.path); if (!near) return c; const { disk, ...rest } = c; return { ...rest, path: near };
  });
}
/** A chat made from another one has its own copies: the other may be deleted. */
const folder = (data, id) => path.join(data, "chats", id, "added");
function carried(data, from, chat, set) {
  const a = folder(data, from) + path.sep, b = folder(data, chat.id) + path.sep, theirs = (c) => typeof c.path === "string" && c.path.startsWith(a), mine = (l) => l.map((c) => (theirs(c) ? { ...c, path: b + c.path.slice(a.length) } : c)), has = (l) => !!l?.some(theirs);
  if (![...chat.items, chat.draft || {}].some((x) => has(x.chips))) return;
  try { fs.cpSync(a, b, { recursive: true }); } catch (e) { if (e.code === "ENOENT") return; throw e; }
  for (const i of chat.items.filter((x) => has(x.chips))) set({ k: "set", id: i.id, set: { chips: mine(i.chips) } });
  if (has(chat.draft?.chips)) set({ k: "chat", set: { draft: { ...chat.draft, chips: mine(chat.draft.chips) } } });
}
/** What the AI made to show, by its chat. "" when a link stands in its place: what lies behind it is not free. */
const at = (data, id) => path.join(data, "chats", id, "made");
function madeIn(data, id) {
  const d = at(data, id); try { if (fs.realpathSync(d) !== path.join(fs.realpathSync(path.dirname(d)), "made")) return ""; } catch (e) { if (e.code !== "ENOENT" || linked(d)) return ""; } return d;
}
const linked = (d) => { try { return fs.lstatSync(d).isSymbolicLink(); } catch { return false; } };
/** The folder is there. A link in its place goes, not what it leads to. */
function ready(data, id) { const d = at(data, id); if (linked(d)) fs.unlinkSync(d); fs.mkdirSync(d, { recursive: true, mode: 0o700 }); }
const copy = (a, b) => { try { fs.cpSync(a, b, { recursive: true }); return true; } catch (e) { if (e.code !== "ENOENT") throw e; return false; } };
/** A copy of the chat has its own, also of the pictures that ChatGPT and Gemini made: the first chat may be deleted. */
function madeToo(data, from, chat, set) {
  if (madeIn(data, from)) copy(at(data, from), at(data, chat.id)); const a = path.join(data, "ai", from) + path.sep, b = path.join(data, "ai", chat.id) + path.sep, l = chat.items.filter((i) => i.k === "ai" && i.pics?.some((p) => p.startsWith(a)));
  if (l.length && copy(a, b)) for (const i of l) set({ k: "set", id: i.id, set: { pics: i.pics.map((p) => (p.startsWith(a) ? b + p.slice(a.length) : p)) } });
}
/** Where the copy of a picture from a temporary folder lies: one for each place, so that another one of the same name stays apart. */
const keptAt = (made, f) => path.join(made, ".shown", `${crypto.createHash("sha256").update(f).digest("hex").slice(0, 12)}-${path.basename(f)}`);
module.exports = { added, carried, folder, madeIn, madeToo, ready, keptAt, LONG };
