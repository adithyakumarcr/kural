// Bringing over what Kural 1.x left on this computer: "import.look", "import.run", "import.do" (protocol/messages.mjs) and state.import.
// 1.x is only read (old.js). What came along is kept in <data>/import.json, so a second time brings only new chats and
// chats he went on with in 1.x, and never a double: each chat also carries where it came from (`old`), so a run that was cut off is
// found again. At the first start with something of 1.x it says so by itself (state "new": the page raises the wizard). From then on what HE
// decided counts, not what is left there: once a run went through it is over, at once and for good (`decided`: "later" or "done"). What
// stays behind then (a part he took off, an extension that can't be copied, a chat written in 1.x since) doesn't bring it back; the search box still finds the way.
const fs = require("fs"), path = require("path"), os = require("os");
const old = require("./old"), write = require("./write"), convert = require("./convert"), files = require("../core/files");
const { real, inside, samePlace } = require("../projects/paths"), { STATE } = require("../../protocol/messages.mjs");

const WHAT = ["chats", "settings", "extensions", "devices", "roles"], NONE = () => Object.fromEntries(WHAT.map((w) => [w, 0])), READS = "Kural reads the old talk first, with your next message.";
const NAMES = { codex: "ChatGPT", agy: "Gemini", gemini: "Gemini", ollama: "a model on this computer" }, and = (l) => (l.length > 1 ? `${l.slice(0, -1).join(", ")} and ${l.at(-1)}` : l[0]);
const some = (l) => `${l.slice(0, 5).join("; ")}${l.length > 5 ? "; and more" : ""}`;
const breathe = () => new Promise((done) => setImmediate(done));

// "Untitled (Workspace)" is how VS Code calls several folders nobody gave a name: then the first folder's name says more
const called = (n) => { const s = String(n || "").replace(/ \(Workspace\)$/, "").trim().slice(0, 80); return s === "Untitled" ? "" : s; };

module.exports = (ctx) => {
  const opt = ctx.options.import || {}, env = opt.env || process.env;
  const from = () => old.where(env, opt.platform, opt.home);
  // 2.0's VS Code: its data folder is <user data>/kural (patches/kural/0100), so User is beside it. The extensions folder is
  // the frame's to say (KURAL_EXT); without it, the one of the finished program, and only when this is its data folder.
  const userData = path.dirname(ctx.data), userDir = opt.user || path.join(userData, "User");
  const extDir = opt.extensions || env.KURAL_EXT || (path.basename(userData) === "Kural 2" ? path.join(os.homedir(), ".kural-2", "extensions") : path.join(userData, "extensions"));
  const memo = path.join(ctx.data, "import.json"), tmp = path.join(ctx.data, "tmp");
  /** at: the last run. chats: 1.x's id -> {id, stamp, n, last}. seen: 1.x's id -> its file as it was when it was looked at. bad: the same of one that couldn't be brought over. parts: what came along
   *  completely. exts: id -> version. Written before there were parts: that run was taken as a complete one. decided: "" he hasn't yet, "later", "done". no: the parts he took off.
   *  run: {what, n, done} while one runs, so that a start after a cut goes on with it. unseen: what a run brought, until he has read it. roles: the preferences that became roles. */
  const past = () => { const m = files.readJson(memo) || {}, all = m.at && !m.parts; return { at: 0, chats: {}, seen: {}, bad: {}, exts: {}, no: [], roles: [], decided: m.at ? (all || m.parts.chats ? "done" : "later") : "", ...m, parts: m.parts || (all ? { settings: m.at, devices: m.at } : {}), before: m.before || (all ? m.at : 0) }; };
  const keep = (mem) => { try { files.writeJson(memo, mem); } catch (e) { ctx.log(`import: ${e.message}`); } };
  const known = (mem, c) => (mem.seen[c.id] ? mem.seen[c.id] === old.sign(c.file) : mem.before > 0 && Number(old.sign(c.file).split(" ")[1]) <= mem.before);
  let running = null, ending = false;

  async function look() {
    const o = from(), all = old.chats(o), folders = new Map(), mem = past(), here = new Set(ctx.chats.all().map((m) => m.id)); let i = 0, news = 0, lost = 0;
    for (const c of all) {
      const m = old.json(c.meta) || old.json(c.file); if (!(++i % 20)) await breathe();
      const dir = old.foldersOf(m?.workspace)[0] || "", f = folders.get(dir) || { dir, name: dir ? called(m.workspace.name) || path.basename(dir) : "chats without a folder", chats: 0, fresh: 0 };
      const was = known(mem, c) || (mem.chats[c.id] && !here.has(mem.chats[c.id].id)) /* he deleted it in 2.0: it stays deleted, whatever 1.3 has since */, bad = mem.bad[c.id] && mem.bad[c.id] === old.sign(c.file) && (was || !old.opens(c.file));      // once he may read it, it is offered again
      f.chats++; if (bad) lost++; else if (!was) { news++; f.fresh++; } folders.set(dir, f);
    }
    const db = old.database(o, tmp), mine = db.get("kural.kural") || {}, exts = old.extensions(o).filter((x) => !old.offs(db).has(x.id.toLowerCase()));
    const more = write.missing(exts, extDir).filter((x) => (mem.exts[x.id.toLowerCase()] || (mem.before && x.version)) !== x.version).length;
    const roles = canRoles() ? old.moods(o).filter((m) => !mem.roles.includes(m.name)).map((m) => m.name) : [];
    const s = old.settings(o) || {}, settings = Object.entries(s).filter(([k, v]) => old.takes(k, v)).length, keys = (old.keys(o) || []).length, texts = ctx.areas.shortcuts?.theirs?.()?.length || 0;
    const devices = (mine["kural.devices.v1"] || []).map((d) => String(d?.name || d?.host || "")).filter(Boolean), unread = old.unread(o, db);
    return { have: !!(all.length || settings || keys || texts || exts.length || devices.length || roles.length || Object.values(unread).some(Boolean)), unread, lost, version: String(mine["kural.whatsNew.seen"] || ""), chats: all.length,
      folders: [...folders.values()].sort((a, b) => b.chats - a.chats), settings, keys, texts, extensions: exts.map((x) => x.id), devices, roles, done: mem.at,
      fresh: { roles: roles.length, chats: news, settings: mem.parts.settings ? 0 : settings + keys + texts, extensions: more, devices: mem.parts.devices ? 0 : devices.length } };
  }

  // ---------- his own preferences (moods) of 1.3 are roles in 2.0: the area "roles" makes them, once each
  const canRoles = () => typeof ctx.areas.roles?.fromMoods === "function";
  async function toRoles(mem) {
    const l = old.moods(from()).filter((m) => !mem.roles.includes(m.name)); if (!l.length) return { done: 0, renamed: [], left: [] };
    const r = await ctx.areas.roles.fromMoods(l); mem.roles.push(...l.map((m) => m.name)); const no = [...(r?.left || []), ...old.halfMoods(from())], renamed = (r?.renamed || []).map((p) => p.map((x) => `“${x}”`)); return { done: r?.done ?? l.length, renamed, left: no.length ? [`${write.many(no.length, "1 preference", "# preferences")} of 1.3 couldn't become a role: ${some(no)}.`] : [] };
  }

  // ---------- chats
  /** The 2.0 project for a chat's folders: one that has them, else a new one, closed, so that his tabs don't fill up. */
  async function projectFor(folders, name) {
    const model = ctx.areas.projects, at = (d) => real(path.resolve(d));
    const has = (f) => ctx.S.projects.find((p) => p.repos.some((r) => inside(at(r.dir), at(f)) !== null) || (p.folder && inside(at(p.folder), at(f)) !== null));
    if (folders.length) {
      const found = has(folders[0]); if (found) return found;
      const there = folders.filter((f) => { try { return fs.statSync(f).isDirectory(); } catch { return false; } });
      if (there.length) {
        try { const { id } = await model.handlers["project.add"]({ folders: there, name: called(name), closed: true }); return ctx.S.projects.find((p) => p.id === id); }
        catch (e) { ctx.log(`import: ${folders[0]}: ${e.message}`); return noFolder(); }        // (the home folder is no project)
      }
      return gone(folders, name);
    }
    return noFolder();
  }
  /** The folder isn't there any more: the project is still made, its repository "missing", and the chats can be read. */
  function gone(folders, name) {
    const id = ctx.chats.uid("p"), repos = folders.map((dir, i) => ({ id: `${path.basename(dir) || "folder"}${i ? `-${i + 1}` : ""}`, name: path.basename(dir) || "folder", dir: path.resolve(dir), kind: "", access: "edit", git: false, branch: "", ahead: 0, behind: 0, remote: "", changed: 0, missing: true, trust: "" }));
    const p = { id, name: called(name) || repos[0].name, color: (ctx.S.projects.length % 8) + 1, about: "", workspace: "", folders: [], lastChat: "", lastPage: "chat", closed: true, repos };
    ctx.set("projects", [...ctx.S.projects, p]); return p;
  }
  async function noFolder() {
    const dir = path.join(ctx.data, "old-chats"); fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    return ctx.S.projects.find((p) => p.repos.some((r) => real(r.dir) === real(dir))) || projectFor([dir], "Chats without a folder");
  }

  /** "repo/path" for a file of the project that is still there. */
  const whereIn = (p, base) => (file) => {
    const abs = path.resolve(base || p.repos[0].dir, String(file)); if (!fs.existsSync(abs)) return "";
    for (const r of p.repos) { const rel = inside(path.resolve(r.dir), abs); if (rel) return `${r.name || r.id}/${rel.split(path.sep).join("/")}`; }
    return "";
  };

  /** Chats a run made that was cut off before it could write them down. -> how many */
  function again(mem) {
    let n = 0; const ids = new Set(Object.values(mem.chats).map((x) => x.id));
    for (const m of ctx.chats.all()) if (m.from === "1.x" && !ids.has(m.id)) { let c = null; try { c = ctx.chats.get(m.id); } catch { /* it can't be read: said where he opens it */ } if (c?.old?.of && !mem.chats[c.old.of]) { const { of, ...x } = c.old; mem.chats[of] = { id: c.id, ...x }; n++; } } return n;
  }

  /** profile: (chat's own, folder's) -> the name of the profile it was in, "" for the main one. gpt() -> the models of ChatGPT here, none when it isn't set up.
   *  -> "" nothing new, "both", or {of: its profile, ai: the AI it was on, when it goes on with Claude instead}. */
  async function chat(c, memory, profile = () => "", gpt) {
    const wrong = (s) => Object.assign(new Error(s), { file: true }); let t, text;
    try { text = await fs.promises.readFile(c.file, "utf8"); } catch (e) { throw new Error(/^(EACCES|EPERM)$/.test(e.code) ? "Kural may not read this file" : `it can't be read (${e.code})`); }
    try { t = JSON.parse(text); } catch { throw wrong("it can't be read"); }
    if (!t || !Array.isArray(t.messages)) throw wrong("it is no chat");
    if (!t.messages.length) return "";
    const card = old.json(c.meta) || {}, stamp = `${t.updatedAt || 0} ${t.messages.length}`;
    let now = null, had = memory[c.id]; if (had?.stamp === stamp) return "";
    if (had) {                                   // he went on with it in 1.x
      now = ctx.chats.get(had.id); if (!now) return "";                                        // he deleted it in 2.0: it stays deleted
      if (now.old?.of === c.id) { const { of, ...x } = now.old; had = memory[c.id] = { id: now.id, ...x }; if (had.stamp === stamp) return ""; }      // it knows more: that run was cut off
      if (now.items.length !== had.n || now.items.at(-1)?.id !== had.last) return "both";      // and in 2.0 too: neither is overwritten
    }
    const folders = old.foldersOf(t.workspace || card.workspace), p = await projectFor(folders, (t.workspace || card.workspace)?.name);
    if (!p) throw new Error("no project could be made for its folder");
    const made = t.createdAt || t.updatedAt || Date.now(), items = convert.items(t.messages, { made, where: whereIn(p, folders[0]), id: () => ctx.chats.uid("i") });
    if (!items.length) return "";
    // the folder a chat of 2.0 runs in (claude/chat.js start): Claude keeps a conversation per folder
    const here = [...p.repos].filter((r) => !r.missing).sort((a, b) => (b.trust === "yes") - (a.trust === "yes"))[0]?.dir;
    const resume = t.started && t.sessionId && !c.profile && !t.freshSession && !t.carryOver && (!t.profile || t.profile === "default") && convert.isClaude(t) && !!folders[0] && !!here && samePlace(folders[0], here);
    const mode = convert.MODE[t.mode] || "agent", of = profile(t.profile, c.profile);
    if (!resume) items.push({ id: ctx.chats.uid("i"), at: items.at(-1).at, k: "line", t: of ? `This chat was in the profile ${of} of Kural 1.3. ${READS} It goes to the account you are signed in with now.` : READS });
    const mark = { stamp, n: items.length, last: items.at(-1).id };
    const set = { title: String(t.title || card.title || "Chat").slice(0, 120), named: "his", made, at: t.updatedAt || made, pinned: !!card.pinned, model: convert.model(t.model, convert.aiOf(t) === "codex" ? await gpt() : []), mode,
      ...(resume ? { claude: { id: t.sessionId, ok: true, cwd: here, turn: 0, told: { mode } } } : { claude: { turn: 0 } }), old: { of: c.id, ...mark } };
    let id = had?.id;
    if (now) ctx.chats.set(id, { ...set, project: p.id, items }, true);      // one event: whole or not at all
    else id = ctx.chats.create({ ...set, project: p.id, from: "1.x", seen: true, items }, true).id;
    memory[c.id] = { id, ...mark };
    return { of, ai: set.model || convert.isClaude(t) ? "" : convert.aiOf(t) };
  }

  // ---------- the run
  async function bring(what) {
    const o = from(), mem = past(), was = ctx.S.import?.state === "done" ? ctx.S.import : null;      // was: "Try again" goes on with what stands there
    const done = { ...NONE(), ...was?.done, ...mem.run?.done }, left = [...(was?.left || [])], renamed = [...(was?.renamed || [])], hands = (was?.hands || []).filter((h) => h.k !== "again" || !what.includes(h.what)); let open = false;      // open: it isn't done, there has to be another time
    const all = was ? [...new Set([...was.all, ...what])] : what; if (!was && !mem.run) mem.no = WHAT.filter((w) => !what.includes(w) && (w !== "roles" || canRoles()));
    mem.run = { what, n: (mem.run?.n || 0) + 1, done }; delete mem.unseen;
    const tell = (w, n, of, t) => ctx.set("import", { state: "run", page: true, all: what, what: w, n, of, t: t || "", done: { ...done } });
    const retry = (w, t, s) => hands.push({ k: "again", what: w, t, s });
    // a part that came along completely is written down; one that didn't is offered again
    const note = () => keep(mem);
    const part = async (w, f) => { if (!what.includes(w) || ending) return; tell(w, 0, 0); await breathe(); try { if ((await f()) !== false && !ending) mem.parts[w] = Date.now(); } catch (e) { ctx.log(`import ${w}: ${e.stack}`); retry(w, `The ${w === "devices" ? "computers" : w} didn’t come along`, `${write.why(e)}.`.replace(/^./, (c) => c.toUpperCase())); if (w === "chats") open = true; } note(); };
    note();

    await part("chats", async () => {
      const all = old.chats(o), bad = [], tried = [], both = [], work = new Map(), other = new Map(), dirs = new Map(); let last = 0, full = 0; { const n = again(mem); if (mem.run.n > 1) done.chats += n; }
      let gpts = null; const gpt = () => (gpts ||= (async () => { const s = () => ctx.S.ais?.codex; if (s()?.state === "look") await ctx.areas.ai?.look?.("codex"); return s()?.state === "ok" ? s().models || [] : []; })().catch(() => []));
      const db = old.database(o, tmp), names = new Map((db.get("kural.kural")?.["kural.profiles.v1"]?.list || []).map((p) => [String(p?.id), String(p?.name || p?.id)]));
      const profile = (...ids) => { const id = ids.find((x) => x && x !== "default"); return id ? names.get(String(id)) || String(id) : ""; };
      for (const [i, c] of all.entries()) {
        if (ending) return false; const was = old.sign(c.file), card = old.json(c.meta) || {}; for (const d of old.foldersOf(card.workspace)) dirs.set(d, (old.foldersOf(card.workspace).length === 1 && called(card.workspace.name)) || path.basename(d));
        try {
          const how = await chat(c, mem.chats, profile, gpt), one = (m, k) => k && m.set(k, (m.get(k) || 0) + 1); if (how === "both") both.push(card.title || c.id); else if (how) { done.chats++; one(work, how.of); one(other, how.ai); }
          mem.seen[c.id] = was; delete mem.bad[c.id];
        }
        catch (e) {
          ctx.log(`import chat ${c.id}: ${e.message}`); if (write.why(e) !== e.message) { full = all.slice(i).filter((x) => !known(mem, x)).length; break; }      // the others wouldn't fit either
          (e.file ? bad : tried).push(`${card.title || c.id}: ${e.message}`); mem.bad[c.id] = was; if (e.file) mem.seen[c.id] = was;                                    // the file itself is wrong: trying again changes nothing
        }
        if (Date.now() - last > 100) { last = Date.now(); tell("chats", i + 1, all.length); note(); }
        await breathe();
      }
      ctx.chats.told();
      if (full) { open = true; retry("chats", `The disk is full: ${write.many(full, "1 chat is", "# chats are")} still to come`, "Make room first."); }
      for (const [name, n] of work) left.push(`Kural 2 has one Claude account. ${write.many(n, "1 chat of the profile", "# chats of the profile")} ${name} ${n === 1 ? "goes" : "go"} on with the account you are signed in with.`);
      const gptn = other.get("codex"); other.delete("codex"); if (gptn && !hands.some((h) => h.k === "ai")) hands.push({ k: "ai", id: "codex", t: `${write.many(gptn, "1 chat was", "# chats were")} on ChatGPT`, s: `${gptn === 1 ? "It goes" : "They go"} on with Claude. With ChatGPT added, you can choose it in the chat.` });
      if (other.size) { const n = [...other.values()].reduce((a, b) => a + b, 0); left.push(`${write.many(n, "1 chat was", "# chats were")} on ${and([...new Set([...other.keys()].map((k) => NAMES[k] || k))])} in 1.3 and ${n === 1 ? "goes" : "go"} on with Claude.`); }
      const rules = [...dirs].map(([d, name]) => [name, old.rules(d)]).filter(([, n]) => n);
      if (rules.length) left.push(`The rules in .kural/rules and .cursor/rules count in Kural 2 as well, once you trust the folder. They stand in Manage project, Rules: ${rules.map(([name, n]) => `${name} (${write.many(n, "1 rule", "# rules")})`).join(", ")}.`);
      if (both.length) left.push(`${write.many(both.length, "1 chat was", "# chats were")} continued in 1.3 and in Kural 2: ${some(both)}. The one of Kural 2 stayed as it is.`);
      if (tried.length) retry("chats", `${write.many(tried.length, "1 chat", "# chats")} couldn’t be brought over`, `${some(tried)}.`);
      if (bad.length) left.push(`${write.many(bad.length, "1 chat", "# chats")} couldn't be brought over: ${some(bad)}.`);
    });
    await part("settings", async () => { const r = write.settings(o, userDir, canRoles()); done.settings += r.n; left.push(...r.left);
      { const S = ctx.areas.shortcuts, l = S?.theirs(); if (l) { const x = S.fromOld(l); if (x.n) done.texts = (done.texts || 0) + x.n; renamed.push(...(x.renamed || [])); left.push(...x.left); } }      // his shortcuts for messages
      const { look: first } = STATE(), his = Object.entries(old.lookOf(old.settings(o))).filter(([k, v]) => ctx.S.look[k] === first[k] && v !== first[k]);      // what he has set in 2.0 stays
      if (his.length) { ctx.set("look", { ...ctx.S.look, ...Object.fromEntries(his) }); done.settings += his.length; }
      return !r.bad;
    });
    await part("extensions", async () => {
      const r = await write.extensions(o, extDir, old.offs(old.database(o, tmp)), (n, of, t) => tell("extensions", n, of, t), () => ending, mem.exts); done.extensions += r.n; left.push(...r.left);
      if (r.failed.length) retry("extensions", `${write.many(r.failed.length, "1 extension", "# extensions")} couldn’t be copied`, `${some(r.failed)}.`); if (r.full) open = true;
      const l = old.extensions(o), gone = new Set(write.missing(l, extDir).map((x) => x.id)); if (!r.bad && !ending) for (const x of l) if (!gone.has(x.id)) mem.exts[x.id.toLowerCase()] = x.version;
      return !r.bad;
    });
    await part("devices", async () => {
      const db = old.database(o, tmp); if (db.why) { left.push(`The remote PCs didn't come along. ${db.why}`); return false; }
      const have = new Set((ctx.S.devices || []).map((d) => `${d.user}@${d.host}:${d.port}`));
      const list = (db.get("kural.kural")?.["kural.devices.v1"] || []).filter((d) => d?.host && d?.user && !have.has(`${d.user}@${d.host}:${Number(d.port) || 22}`))
        // every one counts as a machine that can move something until he says otherwise: then each command needs the held key
        .map((d) => ({ id: String(d.id || ctx.chats.uid("d")), name: String(d.name || d.host), host: String(d.host), port: Number(d.port) || 22, user: String(d.user), moves: true, state: "setup", t: "", at: 0 }));
      if (!list.length) return;
      if (!ctx.areas.devices?.bring) { left.push("The remote PCs didn't come along: this Kural 2 can't keep them yet."); return false; }
      const n = await ctx.areas.devices.bring(list), at = (d) => `${d.user}@${d.host}:${d.port}`, come = new Set(list.map(at)), now = (ctx.S.devices || []).filter((d) => d.state === "setup" && come.has(at(d))); done.devices += Number(n ?? list.length);
      for (const d of now) hands.push({ k: "device", id: d.id, t: d.name, s: "Wants its password once more." });      // (the password of 1.3 is not kept anywhere)
      left.push("Each remote PC counts as one that can move something, until you say otherwise under Remote PC.");
    });
    await part("roles", async () => { if (!canRoles()) return false; const r = await toRoles(mem); done.roles += r.done; renamed.push(...r.renamed); left.push(...r.left); });

    if (ending) { mem.run.n = 0; return note(); }      // the next start goes on
    delete mem.run; mem.at = Date.now(); mem.decided = open ? "later" : "done"; const end = { all, done, hands, renamed, named: write.named(renamed), left: [...new Set(left)] }; mem.unseen = end; note();
    ctx.set("import", { state: "done", page: open, ...end });
  }
  const start = (what) => (running = bring(what).catch((e) => { ctx.log(`import: ${e.stack}`); ctx.set("import", { state: "done", page: true, all: what, done: NONE(), hands: what.map((w) => ({ k: "again", what: w, t: `The ${w === "devices" ? "computers" : w} didn’t come along`, s: e.message })), left: [] }); }).finally(() => { running = null; }));

  // ---------- by itself, and what he says to it
  const more = (f) => Object.values(f.fresh).some(Boolean) || Object.values(f.unread).some(Boolean), over = () => ctx.set("import", old.there(from()) ? { state: "over", page: false } : null);
  /** At the start of the program: is there something of 1.x, and what did he say to it? */
  async function first() {
    let mem = past();
    if (mem.run && mem.run.n < 3) return start(mem.run.what);                             // Kural was closed in the middle: he wanted it, so it goes on. (Three times it broke down: not again by itself)
    if (mem.run) { delete mem.run; mem.decided = "later"; keep(mem); }
    // he brought his things over when Kural 2 had no roles yet: they come by themselves, once, as his shortcuts do (shortcuts/index.js), and one line says so
    if (mem.at && canRoles() && !mem.parts.roles && !mem.no.includes("roles") && !old.shut(from())) try { const r = await toRoles(mem); mem.parts.roles = Date.now(); keep(mem); ctx.areas.shortcuts?.came?.({ roles: r.done, renamed: r.renamed, left: r.left }); } catch (e) { ctx.log(`import roles: ${e.stack}`); }
    if (mem.decided === "done") {
      if (mem.unseen?.hands?.some((h) => (h.k === "device" ? (ctx.S.devices || []).find((d) => d.id === h.id)?.state === "setup" : h.k !== "ai"))) return ctx.set("import", { state: "done", page: false, raise: true, ...mem.unseen });
      return over();
    }
    const found = await look(); if (!more(found) || running) return running || over();
    // alpha.5 didn't write down what they decided: with every chat here it was a finished one (somebody without chats in 1.x had none to bring), and the page stays away
    if (mem.at && !found.fresh.chats && !found.unread.chats && !files.readJson(memo)?.decided) { mem.decided = "done"; keep(mem); return first(); }
    ctx.set("import", mem.decided ? { state: "later", page: true, found } : { state: "new", page: true, raise: true, found });
  }
  async function decide(what) {
    const mem = past(), s = ctx.S.import?.state; if (running || !["new", "done"].includes(s)) return {};
    if (s === "new") { mem.decided = what === "later" ? "later" : "done"; keep(mem); what === "later" ? ctx.set("import", { ...ctx.S.import, state: "later", raise: false }) : over(); return {}; }
    delete mem.unseen; keep(mem); if (mem.decided !== "later") over(); else ctx.set("import", { state: "later", page: true, found: await look() });
    return {};
  }

  return {
    handlers: {
      "import.look": look,
      "import.run": ({ what }) => {
        const w = WHAT.filter((x) => what.includes(x));
        if (running) throw ctx.no("busy", "Kural is bringing it over already.");
        if (!w.length) throw ctx.no("wrong", "Choose what to bring over.");
        start(w); return {};
      },
      "import.do": ({ what }) => decide(what),
    },
    idle: () => running || Promise.resolve(),      // for tests, and before the end: nothing is left half written
    first,
    /** self: the program itself. A test or a script that only starts a host must not look into his folders. (After the other areas have started: roles, devices) */
    start() { write.tidy(extDir); if (opt.self) setTimeout(() => !ending && first().catch((e) => ctx.log(`import: ${e.stack}`))); },
    /** Kural is being closed: it stops behind the chat it is at, and goes on where it was when he brings over again. A big extension isn't waited for. */
    async stop() { ending = true; if (running) await Promise.race([running, new Promise((r) => setTimeout(r, 1500))]); },
  };
};
