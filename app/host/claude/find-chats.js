// Looks for words in the titles and in the texts of all chats, while he types. It reads the files itself, one after another, and
// keeps only the text: opening every chat would hold all of them in memory.
const fs = require("fs"), path = require("path");
module.exports = (ctx) => {
  const known = new Map();                                     // id -> {key: size and time of the file, lines: [text]}. Nobody searched for ten minutes: all of it goes
  let rest = null; const later = () => { clearTimeout(rest); rest = setTimeout(() => known.clear(), ctx.options?.forget || 6e5); rest.unref(); };
  async function text(id) {
    const f = path.join(ctx.data, "chats", id, "events.jsonl"); let st; try { st = await fs.promises.stat(f); } catch { return null; } const key = `${st.size} ${st.mtimeMs}`, old = known.get(id); if (old?.key === key) return old;
    const { newChat, apply } = require("../../protocol/chat.mjs"); let c = newChat({ id }); for (const l of (await fs.promises.readFile(f, "utf8")).split("\n")) { if (!l) continue; try { const e = JSON.parse(l); if (e.k === "all") c = newChat(e.chat); else if (e.k !== "out") apply(c, e); } catch { /* a line that was cut off */ } }
    const lines = c.items.flatMap((i) => (i.k === "me" || i.k === "ans" ? [i.t] : i.k === "plan" ? [i.text] : i.k === "term" ? [i.cmd] : i.k === "group" ? i.list.map((m) => m.t) : [])).filter(Boolean).flatMap((t) => t.split("\n")).map((l) => l.trim()).filter(Boolean), x = { key, lines }; known.set(id, x); return x;
  }
  const part = (l, at, n) => { const from = Math.max(0, at - 40), t = l.slice(from, from + 120).trim(); return `${from ? "…" : ""}${t}${from + 120 < l.length ? "…" : ""}`; };
  let run = 0;
  return async ({ q, project }) => {
    const mine = ++run, words = q.toLowerCase().split(/\s+/).filter(Boolean), whole = words.join(" "); if (!words.length) return { list: [] }; later(); const l = ctx.chats.all().filter((c) => !c.parent).sort((a, b) => b.at - a.at), title = [], inside = []; for (const id of known.keys()) if (!ctx.S.chats[id]) known.delete(id);
    for (const c of l) {
      if (mine !== run) return { list: [] };                    // he typed on: this answer is not needed any more
      const t = c.title.toLowerCase(), hit = words.every((w) => t.includes(w)), x = await text(c.id); let i = -1; if (x) for (let n = 0; n < x.lines.length; n++) { const s = x.lines[n].toLowerCase(); if (s.includes(whole)) { i = n; break; } if (i < 0 && words.every((w) => s.includes(w))) i = n; }      // the words side by side first, else all of them in one line
      if (hit || i >= 0) (hit ? title : inside).push({ id: c.id, project: c.project, title: c.title, line: i >= 0 ? part(x.lines[i], Math.max(0, x.lines[i].toLowerCase().indexOf(words[0]))) : "" });
    }
    const near = (a) => (project && a.project !== project ? 1 : 0); return { list: [...title, ...inside].sort((a, b) => near(a) - near(b)).slice(0, 60) };
  };
};
