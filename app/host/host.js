// The Kural host: one process for the app. It holds the projects, the chats and everything that runs, and outlives every page.
// It has no `vscode` and no `electron` import: main.js starts it inside Electron, a test or dev.js starts it in plain Node.
//
// Every area is a folder with an index.js that exports (ctx) => ({ handlers, start?, stop?, ... }). Handlers are the messages of
// app/protocol. ctx is all an area may use of the others:
//   ctx.data                        Kural's own folder. Nobody writes anywhere else except into the user's repositories
//   ctx.S                           the app state (STATE in protocol/messages.mjs)
//   ctx.set(key, value)             replaces one value of it: saved, and sent to every page
//   ctx.chats                       core/chats.js: get(id), create(o), ev(chat or id, event), add(chat, item) -> id, remove(id), all()
//   ctx.emit(name, args)            an event to every page (EVENTS)
//   ctx.areas.<name>                what another area returned: ctx.areas.changes.before(...)
//   ctx.on(name, fn), ctx.fire(name, ...args)     inside the host: "bridge:saved", "chat:idle", "chat:event" (id, event), "repo:changed", "state" (key) ...
//   ctx.no(why, sentence, more)     throw this to answer {ok: false, why, t, ...more}
//   ctx.log(text)
//   ctx.disk.failed(error)         core/disk.js: the plain words when the disk refused, else "". ctx.disk.full: it does now. "disk:free" is fired afterwards
const path = require("path"), fs = require("fs");
const { ACTIONS, EVENTS, STATE } = require("../protocol/messages.mjs"), { serve, no } = require("../protocol/link.mjs");
const files = require("./core/files"), chats = require("./core/chats"), disk = require("./core/disk"), { killTree } = require("./claude/killtree"), kids = require("./claude/kids");

const AREAS = ["projects", "devices", "roles", "rules", "claude", "skills", "changes", "quick", "voice", "import", "enhance", "ai", "update", "shortcuts", "plugins", "browser"];              // folders beside this file
const KEEP = ["projects", "tabs", "look", "prefs", "place", "notices"];   // the parts of S that are saved. The rest is found again at the start

/** Files of Kural's own that could not be read at this start: written down, and he hears of those that held something of his. */
const HIS = { "state.json": "the list of your projects, with your settings", "trust.json": "the folders you trust", "devices.json": "your remote PCs", "apps.json": "the commands of your apps", "voice.json": "the settings of the voice", "skills.json": "which skills and connectors are switched off", "shortcuts.json": "your shortcuts for messages", "roles.json": "your roles", "rules.json": "your own rules" };
function damaged(ctx) {
  const l = files.readJson.damaged.filter((x) => x.file.startsWith(ctx.data + path.sep)); files.readJson.damaged = files.readJson.damaged.filter((x) => !l.includes(x)); for (const x of l) ctx.log(`damaged: ${x.file}, kept beside it. ${x.lost ? "The older copy could not be read either" : "The older copy is used"}`);
  const gone = l.filter((x) => x.lost).map((x) => path.basename(x.file)), his = gone.map((n) => HIS[n]).filter(Boolean), chats = ctx.chats.broken.splice(0); if (!his.length && !chats.length) return;
  if (chats.length) his.push(chats.length > 1 ? `${chats.length} chats${chats.some(Boolean) ? ` (${chats.filter(Boolean).slice(0, 5).map((t) => `“${t}”`).join(", ")})` : ""}` : chats[0] ? `the chat “${chats[0]}”` : "a chat");
  const back = ctx.S.projects.length && gone.includes("state.json"), rest = ctx.S.faults.filter((f) => f.id !== "damaged"), was = ctx.S.faults.find((f) => f.id === "damaged");
  ctx.set("faults", [...rest, { id: "damaged", tone: "wait", t: `${was ? `${was.t} ` : ""}Damaged on the disk: ${his.join(", ")}. ${back ? "Kural found your projects and chats again. Please look at your settings. " : his.length > (chats.length ? 1 : 0) ? "Please set this again. " : ""}The damaged file${chats.length > 1 ? "s are" : " is"} kept.`, button: "OK" }]);
}

async function createHost({ data, areas = AREAS, log = () => {}, options = {} }) {
  fs.mkdirSync(data, { recursive: true, mode: 0o700 }); const lock = files.lock(path.join(data, "host.lock")); kids.open(data);
  const S = STATE(), file = path.join(data, "state.json"), read = files.readJson(file), old = read || {}; for (const k of KEEP) if (old[k] !== undefined) S[k] = Array.isArray(S[k]) ? old[k] : { ...S[k], ...old[k] };
  if (!old.tabs && Array.isArray(old.pins)) S.tabs = old.pins;      // saved while tabs were only the pinned projects
  const pages = new Set(), ears = {}, handlers = {}, ctx = { data, S, log, no, options, areas: {}, lost: !read };      // lost: the list of projects is not there. The first start, or it was damaged: projects/ makes it again
  const save = files.later(() => files.writeJson(file, Object.fromEntries(KEEP.map((k) => [k, S[k]]))), 200);
  ctx.emit = (name, args) => { for (const p of pages) try { p.emit(name, args); } catch (e) { log(`page: ${e.message}`); } };
  ctx.hasPage = () => pages.size > 0;
  ctx.set = (key, value) => { S[key] = value; if (KEEP.includes(key)) save(); ctx.emit("state", { set: { [key]: value } }); ctx.fire("state", key); };
  ctx.save = save;
  ctx.on = (name, fn) => { (ears[name] ||= []).push(fn); }; ctx.fire = (name, ...a) => { for (const f of ears[name] || []) try { f(...a); } catch (e) { log(`${name}: ${e.stack}`); } };
  ctx.disk = disk(ctx, options.disk); ctx.chats = chats(ctx);
  Object.assign(handlers, {
    "app.hello": () => { ctx.fire("page:hello"); return { state: S }; },
    "look.set": ({ set }) => ctx.set("look", { ...S.look, ...set }), "prefs.set": ({ set }) => ctx.set("prefs", { ...S.prefs, ...set }), "notice.close": ({ id }) => ctx.set("notices", S.notices.filter((n) => n.id !== id)),
    "place.set": ({ set }) => {                                              // for the next start, and for what a project shows when he comes back
      Object.assign(S.place, set); save(); const p = S.projects.find((x) => x.id === S.place.projectId), c = S.chats[S.place.chatId], page = S.place.page; if (!p) return;
      const now = { ...(c && c.project === p.id ? { lastChat: S.chats[c.parent] ? c.parent : c.id } : {}), ...(["chat", "code"].includes(page) ? { lastPage: page } : {}) }; if (Object.keys(now).some((k) => p[k] !== now[k])) ctx.set("projects", S.projects.map((x) => (x === p ? { ...p, ...now } : x)));
    },
    ...ctx.chats.handlers,
  });
  for (const a of areas) { const x = (ctx.areas[a] = await require(`./${a}`)(ctx)); for (const [k, f] of Object.entries(x.handlers || {})) { if (handlers[k]) throw new Error(`${k} is answered twice`); handlers[k] = f; } }
  for (const a of areas) await ctx.areas[a].start?.();
  const act = handlers["fault.act"]; handlers["fault.act"] = (a) => (a.id === "damaged" ? (ctx.set("faults", S.faults.filter((f) => f.id !== "damaged")), {}) : act?.(a) || {});
  damaged(ctx); ctx.on("chat:broken", () => damaged(ctx));      // (a chat can also be read for the first time long after the start)
  // what he asked for could not be written: he hears that, and not "That didn’t work."
  const said = Object.fromEntries(Object.entries(handlers).map(([k, f]) => [k, async (a) => { try { return await f(a); } catch (e) { const t = !e.why && ctx.disk.failed(e); if (t) throw no("disk", t); throw e; } }]));
  return {
    ctx, handlers,
    /** A page connects. wire: see protocol/link.mjs. Returns a function that lets it go. */
    connect(wire) { const p = serve(wire, { actions: ACTIONS, events: EVENTS, handlers: said, log }); pages.add(p); return () => pages.delete(p); },
    async close() { kids.shut(); for (const a of [...areas].reverse()) try { await ctx.areas[a].stop?.(); } catch (e) { log(`${a}: ${e.stack}`); } await kids.close(); await killTree.over(); ctx.chats.flush(); try { save.now(); } catch (e) { log(`state: ${e.message}`); } ctx.disk.stop(); lock(); pages.clear(); },
  };
}
module.exports = { createHost };
