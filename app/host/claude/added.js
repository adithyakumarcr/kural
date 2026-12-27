// What he added that can't go along as words: a pasted file (no path on the disk) and a very long paste become files of the
// chat, and the message carries the path. A file that lies in a repository is called as he calls it.
const fs = require("fs"), path = require("path");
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
module.exports = { added, carried, folder, LONG };
