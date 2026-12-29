// "Shortcuts for messages": kept in <data>/shortcuts.json, the same for every AI. What a "/name" in a message means for the AI: ../claude/prompt.js.
// Only what he wrote himself is in here: no project can add or change one.
// Those of Kural 1.x come over in one way (fromOld), whoever calls it: the import he starts, or, for people who brought their things over before
// Kural 2 had shortcuts, by themselves at the first start (start()).
const path = require("path"), files = require("../core/files"), core = require("./core"), old = require("../import/old"), { many, named } = require("../import/write");
/** What came from 1.x by itself, in one line above the chat box: his shortcuts, and his preferences, which are roles here. */
function lineOf(c) {
  if (!c) return ""; const s = c.texts && many(c.texts, "1 shortcut for messages", "# shortcuts for messages"), r = c.roles && many(c.roles, "1 preference", "# preferences"), are = c.roles === 1 ? "is a role now." : "are roles now.";
  return [s && r ? `${s} came over from Kural 1.3, and your ${r.replace(/^1 /, "")} ${are}` : s ? `${s} came over from Kural 1.3. Type / in a message.` : r ? `${r} of Kural 1.3 ${are}` : "", named(c.renamed), ...c.left].filter(Boolean).join(" ");
}

module.exports = (ctx) => {
  const file = path.join(ctx.data, "shortcuts.json"), read = files.readJson(file) || {}, opt = ctx.options.import || {};
  /** old: 1.x was looked at. was: what came from there (name -> text). came: {texts, roles, renamed, left} of what came by itself, until he has closed the line about it. */
  let kept = { list: [], old: 0, was: {}, came: null, ...read }; if (!Array.isArray(kept.list)) kept.list = [];
  const put = (n) => { const next = { ...kept, ...n }; files.writeJson(file, next); kept = next; ctx.set("shortcuts", shown()); };
  const shown = () => ({ list: kept.list, say: lineOf(kept.came), at: kept.came && !kept.came.texts && kept.came.roles ? "Roles" : "Shortcuts" }); ctx.S.shortcuts = shown();

  /** theirs: 1.x's own list. -> {n, renamed: [[was, is]], left: [sentences]} */
  function fromOld(theirs) { const r = core.bring(theirs, kept.list, kept.was); put({ list: r.list, was: r.was, old: Date.now() }); return { n: r.n, renamed: r.renamed, left: r.left }; }
  /** Something came by itself (his roles: ../import). It joins the line that is there: one, never two over each other. */
  function came({ texts = 0, roles = 0, renamed = [], left = [] }) { if (!texts && !roles && !left.length) return; const c = kept.came || { texts: 0, roles: 0, renamed: [], left: [] }; put({ came: { texts: c.texts + texts, roles: c.roles + roles, renamed: [...c.renamed, ...renamed], left: [...c.left, ...left] } }); }
  /** Its settings.json, also a damaged one. null: there is no such list. */
  function theirs() {
    const o = old.where(opt.env || process.env, opt.platform, opt.home), s = old.settings(o); if (s) return Array.isArray(s["kural.chat.shortcuts"]) ? s["kural.chat.shortcuts"] : null;
    return core.salvage(old.text(old.user(o, "settings.json")), old.jsonc);
  }
  return {
    fromOld, theirs, came,
    handlers: {
      "shortcut.save": ({ name, text, fill, was = "" }) => {
        const n = core.nameOf(name), t = text.trim(), no = core.problem(n, t, kept.list.map((x) => x.name).filter((x) => x !== was)); if (no) throw ctx.no("name", no);
        const it = { name: n, text: t, ...(fill ? { fill: true } : {}) }, at = kept.list.findIndex((x) => x.name === was); put({ list: at < 0 ? [...kept.list, it] : kept.list.map((x, i) => (i === at ? it : x)) }); return { name: n };
      },
      "shortcut.remove": ({ name }) => { put({ list: kept.list.filter((x) => x.name !== name) }); return {}; },
      "shortcut.seen": () => { put({ came: null }); return {}; },
    },
    start() {
      if (kept.old) return; const m = files.readJson(path.join(ctx.data, "import.json"), true); if (!m?.at || (Array.isArray(m.no) && m.no.includes("settings"))) return;      // nothing is brought over yet (the import does it then), or he said that his settings stay
      try {
        const l = theirs(); if (!l) return old.shut(old.where(opt.env || process.env, opt.platform, opt.home)) ? undefined : put({ old: Date.now() });      // he may not open the file now: another time
        const r = fromOld(l); came({ texts: r.n, renamed: r.renamed, left: r.left }); ctx.log(`shortcuts: ${r.n} from 1.x`);
      } catch (e) { ctx.log(`shortcuts: ${e.message}`); }      // the next start tries again
    },
  };
};
