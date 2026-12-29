// Projects, their repositories and files, the app for the preview, and the link to each project's Code (the bridge).
// What others use (ctx.areas.projects):
//   get(id), abs(project, "repo/path"), rel(absolute, project?), repo(project, id), secret(project, "repo/path")
//   refresh(project, repo?)          read Git again, now
//   bridge.connected(project), bridge.send(project, name, args), bridge.ask(project, name, args) (messages with r),
//   bridge.save(project, absolutePaths) -> true when nothing is left unsaved, bridge.dirty(project) -> Set of "repo/path",
//   bridge.editor(project) -> {path, line, from, to, text} | null, marked(project, path, from, to) -> the lines or ""
// Inside the host it fires "bridge:saved" {project, path}, "bridge:dirty" {project, paths}, "bridge:connected" {project},
// It hears "repo:changed" {project?, repo?}.
const fs = require("fs"), path = require("path"), nodePath = path;
const git = require("./git"), makeModel = require("./model"), makeFiles = require("./files"), makeApps = require("./apps"), makeBridge = require("./bridge");
const makeTrust = require("./trust"), makeThere = require("./there"), makeClone = require("./clone");
const { real, inside, posix, samePlace } = require("./paths"), { remote } = require("../claude/policy/far");

module.exports = async (ctx) => {
  const { lookMessage } = await import("./look.mjs"), { projectTints } = await import("./colors.mjs");
  const trust = makeTrust(ctx), there = makeThere(ctx.options?.stat), model = makeModel(ctx, trust, { dark: projectTints("dark"), light: projectTints("light") }), files = makeFiles(ctx, model), apps = makeApps(ctx, model), cloner = makeClone(ctx);
  const marks = new Map(), later = new Map(), runs = new Map() /* project -> {run, at}: a command that waits for its Code */, watched = new Map();     // project -> the files of the last "marks", project -> {open, at}, "project repo" -> unwatch
  let sendTimer = null, slow = null, closed = false;

  // A closed project is left alone: nothing below reads its folders until he opens it (a Mac asks him for each of Desktop, Documents and Downloads)
  const opened = () => ctx.S.projects.filter((p) => !p.closed);

  // ---------- Git state
  const states = git.queue(async ({ project, repo }) => {
    const r = model.get(project)?.repos.find((x) => x.id === repo); if (!r) return;
    const now = await git.status(r.dir, { there, trusted: !r.missing && trust.of(r.dir) === "yes" }), p = model.get(project), x = p?.repos.find((y) => y.id === repo);
    if (!closed && x && now.head) tidy(p.id, x, now.head); if (closed || !x || Object.keys(now).every((k) => x[k] === now[k])) return;
    Object.assign(x, now); publish();
  }, 4);
  /** Once for each repository he trusts and each commit he goes to, a little later, while no chat works in the project (git.js). */
  const tidied = new Map(), tidy = (project, r, head) => {
    if (tidied.get(r.dir)?.head === head || trust.of(r.dir) !== "yes") return; clearTimeout(tidied.get(r.dir)?.t); const go = () => { if (closed || model.get(project)?.closed) return; if (ctx.chats.all().some((c) => c.project === project && c.status !== "idle")) { x.t = setTimeout(go, ctx.options?.tidy ?? 5000); x.t.unref(); return; } git.tidy(r.dir).catch((e) => ctx.log(`tidy ${r.id}: ${e.message}`)); }, x = { head, t: setTimeout(go, ctx.options?.tidy ?? 5000) }; x.t.unref(); tidied.set(r.dir, x);
  };
  const publish = () => { if (!sendTimer) sendTimer = setTimeout(() => { sendTimer = null; ctx.set("projects", ctx.S.projects.slice()); apps.publish(); }, 100); };
  function refresh(project, repo) {
    const p = model.get(project); if (!p || closed) return Promise.resolve();
    return Promise.all(p.repos.filter((r) => !repo || r.id === repo).map((r) => states.add(`${p.id} ${r.id}`, { project: p.id, repo: r.id })));
  }
  const changed = (project, repo) => { files.stale(project); refresh(project, repo); if (bridge.connected(project)) bridge.send(project, "git", {}); };
  /** Watch the repositories the projects have now. A folder that is away is let go: what comes back is another folder to the
      system, and the old watcher would see nothing of it. One without Git is tried again each round. */
  function sync(late) {
    const want = new Map(); for (const p of opened()) for (const r of p.repos) if (!r.missing) want.set(`${p.id} ${r.id} ${r.dir}`, { p: p.id, r });
    for (const [k, w] of watched) if (!want.has(k)) { w.stop(); watched.delete(k); }
    for (const [k, { p, r }] of want) {
      if (watched.has(k)) continue;
      const stop = git.watch(r.dir, () => { files.stale(p); refresh(p, r.id); apps.publish(); /* a new package.json: its command stands in Manage project at once */ }); if (!stop) continue;
      const w = { stop, id: "" }; watched.set(k, w);
      there(path.join(r.dir, ".git")).then((st) => { w.id = identity(st); });
      if (late) { files.stale(p); refresh(p, r.id); }
    }
  }
  const identity = (st) => (st ? `${st.dev} ${st.ino} ${st.birthtimeMs}` : "");
  /** Which folders are there, and which were made anew since they were watched. */
  async function look() {
    await Promise.all(opened().flatMap((p) => p.repos.map(async (r) => {
      const ok = !!(await there(r.dir))?.isDirectory(), x = model.get(p.id)?.repos.find((y) => y.id === r.id); if (!x || closed) return;
      if (!x.missing !== ok) { x.missing = !ok; publish(); files.stale(p.id); refresh(p.id, x.id); } else if (ok && x.git && !x.branch) refresh(p.id, x.id);      // Git couldn't say: it, or a filter of his, wasn't found
      const k = `${p.id} ${x.id} ${x.dir}`, w = watched.get(k);
      if (ok && w?.id && identity(await there(path.join(x.dir, ".git"))) !== w.id && watched.get(k) === w) { w.stop(); watched.delete(k); }
    })));
    await Promise.all(opened().map(beside));
    if (!closed) sync(true);
  }
  /** A folder he opened with several repos in it: Code shows the repos, so Manage project says what lies beside them, and offers a new repo. */
  async function beside(p) {
    const top = p.folder || p.top, taken = [], other = [], repos = [];
    for (const d of p.out || []) if ((await there(d))?.isDirectory()) taken.push(d);
    for (const e of top && (await there(top))?.isDirectory() /* asked with a time limit: a drive that is gone would keep a file thread each round */ ? await fs.promises.readdir(top, { withFileTypes: true }).catch(() => []) : []) {
      const at = path.join(top, e.name);
      if (e.name.startsWith(".") || p.repos.some((r) => inside(at, r.dir) !== null) || taken.some((d) => samePlace(d, at))) continue;
      if (e.isDirectory() && (await there(path.join(at, ".git")))) repos.push(at); else other.push(e.isDirectory() ? `${e.name}/` : e.name);      // docs/: a folder
    }
    const x = model.get(p.id), now = other.length || repos.length || taken.length ? { files: other.sort(), repos: repos.sort(), ...(taken.length ? { out: taken } : {}) } : undefined;
    if (x && !closed && JSON.stringify(x.beside) !== JSON.stringify(now)) { x.beside = now; publish(); }
  }
  const after = (p) => { if (p.closed) return p; beside(p); sync(); refresh(p.id); apps.publish(); return p; };

  /** The folder of a repository is another one now, moved or a second clone: he shows it. It must be the same repository, or the chats would go on in another one. Others of the
      project that moved with it (the folder around them was renamed) come along. */
  async function find(id, repo, dir, force) {
    const p = model.need(id), r = p.repos.find((x) => x.id === repo); if (!r) throw ctx.no("gone", "This folder is not in the project any more.");
    const to = model.folder(dir); if ((await there(r.dir))?.isDirectory() && real(r.dir) === real(to)) { await look(); throw ctx.no("there", `${path.basename(r.dir)} is where it was.`); }
    const base = path.basename(to), taken = (d) => p.repos.some((x) => !x.missing && x.id !== repo && real(x.dir) === real(d)); if (taken(to)) throw ctx.no("in", `${base} is in this project already.`);
    const blind = (x) => !x.trust && !x.branch && ctx.chats.all().some((c) => c.project === id && c.from === "1.x");      // it came over from 1.x when it was gone already: Kural never saw it, so he is believed
    const same = async (x, d) => { const known = { commits: [x.head, ...(ctx.areas.changes?.commitsOf?.(id, x.id) || [])].filter(Boolean), home: x.home }, has = !!(await there(path.join(d, ".git"))); return known.commits.length || known.home ? has && await git.sameAs(d, known) : !has || blind(x); };      // one that never was in Git has nothing to compare
    if (!(await same(r, to))) throw ctx.no("other", `${base} is not the same repository as ${path.basename(r.dir)}.`);
    const lacks = force ? "" : await ctx.areas.changes?.lacks?.(id, repo, to); if (lacks) throw ctx.no("ask", `${lacks} in this folder. Use it anyway?`);      // an older copy: what the chats committed would be nowhere (tester 3D8)
    const list = [{ id: repo, dir: to }], go = (d) => path.resolve(to, path.relative(r.dir, d)); for (const x of p.repos) { const d = go(x.dir); if (x.id === repo || d === x.dir || !x.missing || (await there(x.dir))?.isDirectory() || !(await there(d))?.isDirectory() || taken(d)) continue; if (await same(x, d)) list.push({ id: x.id, dir: d }); }
    const now = p.repos.map((x) => list.find((y) => y.id === x.id)?.dir || x.dir), top = p.folder && [p.folder, go(p.folder)].find((t) => now.every((d) => !path.relative(t, d).startsWith("..") && !path.isAbsolute(path.relative(t, d))));
    model.moved(id, list, top || undefined); follows(id); files.forget(id); files.stale(id); after(model.need(id)); for (const x of list) ctx.fire("repo:changed", { project: id, repo: x.id });
  }

  // ---------- the chat that "Add to chat" goes to: the project's last one
  function lastChat(project) {
    const mine = ctx.chats.all().filter((c) => c.project === project && !c.parent), p = model.get(project);
    return mine.find((c) => c.id === ctx.S.place.chatId) || mine.find((c) => c.id === p?.lastChat) || mine.sort((a, b) => b.at - a.at)[0] || ctx.chats.create({ project });
  }

  // ---------- the thin grey chip at the box: the file he has open in Code, and the lines he marked
  const said = new Map();
  function openFile(project, again) {
    const e = bridge.editor(project), v = { project };
    if (e) Object.assign(v, { path: e.path }, files.secret(project, e.path) ? { off: true } : e.from ? { from: e.from, to: e.to } : {});
    const s = JSON.stringify(v); if (!again && (said.get(project) || JSON.stringify({ project })) === s) return;
    said.set(project, s); ctx.emit("editor", v);
  }
  // a page that was loaded again hears it anew (after the answer to app.hello)
  ctx.on("page:hello", () => setImmediate(() => { for (const p of ctx.S.projects) if (bridge.editor(p.id)) openFile(p.id, true); }));

  // ---------- going to Code after a chat changed something: that file is open, at its first changed line
  const changedBy = new Map();      // project -> {id, files}: the chat that changed something since he was last in Code, and what its last such answer changed
  const openedFor = new Map();      // chat -> the change that was opened for him: an answer that changed nothing doesn't jump again
  ctx.on("chat:idle", (id, how, files) => { const p = ctx.S.chats[id]?.project; if (p && files?.length) changedBy.set(p, { id, files: new Set(files.map((f) => f[0])) }); });      // an answer that changed nothing leaves in front what he works on
  const moves = new Map(), LATE_MS = 500, moved = (project, what = "his") => moves.set(project, { what });      // project -> what he did last: a file opened, a line, a key, gone from Code
  async function showChange(project) {
    const at = Date.now(), move = moves.get(project);
    const by = changedBy.get(project), id = by?.id, changes = ctx.areas.changes?.handlers; changedBy.delete(project); if (!id || !changes) return;
    const file = (await changes["changes.of"]({ id })).files.find((f) => by.files.has(f.path) && !f.gone && !f.undone && !f.binary && !f.big); if (!file) return;
    const d = await changes["changes.diff"]({ id, path: file.path }), was = d.before.split("\n"), now = d.after.split("\n");
    const what = JSON.stringify([file.path, d.after]); if (openedFor.get(id) === what) return;
    // never over the file he has chosen or typed in since, and not when he has long begun to read
    const last = moves.get(project); if (last !== move) { if (last.what === "left" && !changedBy.has(project)) changedBy.set(project, by); return; }
    if (bridge.connected(project) && Date.now() - at > LATE_MS) return; openedFor.set(id, what);
    let line = 0; while (line < now.length - 1 && was[line] === now[line]) line++;
    const open = { path: file.path, line: line + 1 };
    if (!bridge.send(project, "open", { ...open, self: true })) later.set(project, { open, at: Date.now() });
  }

  ctx.on("state", (key) => { if (key === "projects") model.tabs(); });

  // ---------- the look of every Code follows the app's
  const sendLook = (project) => bridge.send(project, "look", lookMessage(ctx.S.look));
  // ---------- the sign at each folder in the Explorer, and the choice he made there with the right button
  const signed = new Map();      // project -> what its Code was told last
  const access = (project) => ({ folders: (model.get(project)?.repos || []).filter((r) => !r.missing).map((r) => ({ dir: r.dir, access: r.access, trusted: r.trust === "yes" })) });
  const sendAccess = (project, again) => { const a = access(project), s = JSON.stringify(a); if (!again && signed.get(project) === s) return; signed.set(project, s); bridge.send(project, "access", a); };
  ctx.on("state", (key) => { if (key === "projects") for (const p of ctx.S.projects) if (bridge.connected(p.id)) sendAccess(p.id); });
  const tabMessage = () => ({ on: ctx.S.prefs.tab !== false, term: ctx.S.prefs.tab !== false && ctx.S.prefs.tabTerm !== false, by: ctx.S.prefs.tabBy || "auto", engine: ctx.S.tab?.engine || "claude", local: ctx.S.tab?.local || "" });
  const sendTab = (project) => bridge.send(project, "tab", tabMessage());
  let toldTab = "";
  ctx.on("state", (key) => { if (key !== "prefs" && key !== "tab") return; const s = JSON.stringify(tabMessage()); if (s === toldTab) return; toldTab = s; for (const p of ctx.S.projects) if (bridge.connected(p.id)) sendTab(p.id); });
  ctx.on("state", (key) => { if (key === "look") for (const p of ctx.S.projects) if (bridge.connected(p.id)) sendLook(p.id); });

  // ---------- the bridge
  const follows = (project) => { const list = model.get(project)?.moved; if (list?.length) bridge.send(project, "moved", { list }); };      // until Code says that its tabs did
  const bridge = makeBridge(ctx, {
    moved(project, a) { model.followed(project, a.list); },
    hello(project) {
      model.opened(project);
      sendLook(project);
      sendAccess(project, true);
      const m = marks.get(project); if (m) bridge.send(project, "marks", { files: m });
      ctx.areas.changes?.marks?.(project);      // and as they are now, after a start of Kural too
      sendTab(project); ctx.areas.quick?.tabLook?.(); follows(project);
      const o = later.get(project); later.delete(project); if (o && Date.now() - o.at < 120000) bridge.send(project, "open", o.open); const w = runs.get(project); runs.delete(project); if (w && Date.now() - w.at < 60000) bridge.send(project, "terminal", w.run);
      ctx.fire("bridge:connected", { project });
    },
    editor(project, a, link) {
      // what he selected in a secret file stays here
      const e = { ...a }; if (e.path && files.secret(project, e.path)) delete e.text;
      if (link.editor && (link.editor.path !== e.path || link.editor.line !== e.line)) moved(project);
      link.editor = e.path ? e : null; if (e.path) files.used(project, e.path);
      openFile(project);
    },
    dirty(project, a, link) { moved(project); link.dirty = new Set(a.paths.filter((p) => typeof p === "string")); ctx.fire("bridge:dirty", { project, paths: [...link.dirty] }); },
    saved(project, a) { files.used(project, a.path); if (/(^|\/)(package\.json|index\.html)$/.test(a.path)) apps.publish(); changed(project, a.path.split("/")[0]); ctx.fire("bridge:saved", { project, path: a.path, ...(a.before !== undefined ? { before: a.before, at: a.at || 0 } : {}) }); },
    draft(project, a) {
      const chips = (a.chips || []).filter((c) => c && typeof c.k === "string" && typeof c.t === "string").slice(0, 20).map((c) => {
        const data = { ...c.data }; if (data.path && files.secret(project, data.path)) delete data.text;
        return { k: c.k, t: c.t.slice(0, 200), data };
      });
      const text = String(a.text || "").slice(0, 20000); if (!text && !chips.length) return;
      const c = ctx.chats.get(lastChat(project).id), d = c.draft || { text: "", chips: [] };
      // the same thing twice (Fix with Kural again for one problem) is in the box once; the keyboard still goes there
      const key = (x) => JSON.stringify([x.k, x.t, x.data?.path, x.data?.from, x.data?.to]), had = new Set((d.chips || []).map(key));
      const add = text && !d.text.includes(text) ? text : "";
      // behind what stands in the box, and with a newer number (dn): without it the page takes it for its own echo and drops it (ui/src/core/drafts.js)
      const more = chips.filter((x) => !had.has(key(x)));
      if (add || more.length) ctx.chats.set(c, { draft: { text: d.text && add ? `${d.text}\n${add}` : d.text || add, chips: [...(d.chips || []), ...more] }, dn: (c.dn || 0) + 1 });
      ctx.emit("go", { project, chat: c.id, to: "box" });
    },
    do(project, { name, dir }) {      // chosen in a menu of Code: the page does it
      const r = name === "removeFolder" && model.get(project)?.repos.find((x) => samePlace(x.dir, dir || "")); if (name === "removeFolder" && !r) return;
      ctx.emit("do", { name, project, ...(r ? { repo: r.id } : {}) });
    },
    // a folder that isn't trusted asks for that first, in the page
    access(project, a) {
      const r = model.get(project)?.repos.find((x) => samePlace(x.dir, a.dir)); if (!r) return;
      if (r.trust === "yes") model.set(project, { repos: [{ id: r.id, access: a.access }] });
      else ctx.emit("do", { name: "access", project, repo: r.id, access: a.access });
    },
    focusChat(project) { ctx.emit("go", { project, chat: lastChat(project).id, to: "box" }); },
    // Undo or Keep at a green or red place: the changes area does it, from the same records as the Changes page
    async place(project, a) {
      let r = { ok: true };
      try {
        const { left } = await ctx.areas.changes.place(project, { path: a.path, key: a.key, what: a.what, force: a.force === true });
        if (left?.length) r.t = left[0].t;      // what could not be taken back, in a sentence
      } catch (e) {
        if (!e.why) ctx.log(`place: ${e.stack}`);
        r = { ok: false, t: e.why ? e.t || e.message : "Nothing was changed.", v: { why: e.why } };
      }
      bridge.send(project, "answer", { a: a.a, ...r });
    },
    // Ctrl+K and Tab: app/host/quick answers
    "ai.edit"(project, a) { ctx.areas.quick?.edit(project, a); },
    "ai.tab"(project, a) { ctx.areas.quick?.tab(project, a); },
    "ai.line"(project, a) { ctx.areas.quick?.line(project, a); },
    "ai.stop"(project, a) { ctx.areas.quick?.cancel(project, a.a); },
    "ai.warm"(project, a) { ctx.areas.quick?.warm(project, a); },
    "tab.way"(project, a) { ctx.areas.quick?.tabDo(a.by); },
    "ai.find"(project, a) { ctx.areas.quick?.find(project, a); },
    "ai.commit"(project, a) { ctx.areas.quick?.commit(project, a); },
    // the bridge's menus, questions and messages: the page draws them. What goes on is cut to size
    ui(project, { a, kind, t, items, at, calm }) {
      if (ctx.hasPage?.() === false) return void bridge.send(project, "answer", { a, ok: false });
      const list = (items || []).slice(0, 30).map((x) => (typeof x === "string" ? x.slice(0, 120) : { t: String(x?.t || "").slice(0, 120), ...(x?.on ? { on: true } : {}) }));
      const place = at && ["x", "y", "w", "h"].every((k) => Number.isFinite(at[k])) ? { x: at.x, y: at.y, w: at.w, h: at.h } : null;
      ctx.emit("bridge.ui", { project, a, kind, t: t.slice(0, 1000), items: list, ...(place ? { at: place } : {}), ...(calm ? { calm: true } : {}) });
      if (kind === "say") bridge.send(project, "answer", { a, ok: true });
    },
    "ui.end"(project, { a }) { ctx.emit("bridge.ui.end", { project, a }); },
    gone(project) { ctx.areas.quick?.drop(project); signed.delete(project); openFile(project); },
    review(project, a) { ctx.emit("go", { project, chat: lastChat(project).id, to: "review", ...(a.path ? { path: a.path } : {}) }); },
  });
  const send = bridge.send;
  bridge.send = (project, name, args = {}) => { if (name === "marks") marks.set(project, args.files); return send(project, name, args); };
  bridge.save = async (project, absPaths) => {
    const dirty = bridge.dirty(project); if (!dirty.size) return true;      // else true, or the sentence why it was not saved
    const one = (p) => (process.platform === "win32" ? p.toLowerCase() : p);      // (the editor may have opened A.js as a.js)
    const paths = absPaths.map((f) => files.rel(f, project)).map((r) => r?.project === project && [...dirty].find((d) => one(d) === one(r.path))).filter(Boolean);
    if (!paths.length) return true;
    const a = await bridge.ask(project, "save", { paths }, 10000);
    return a.ok || a.v || "A file has text that is not saved. Save it, then try again.";
  };

  ctx.on("repo:changed", (x, repo) => {
    const project = typeof x === "string" ? x : x?.project, r = typeof x === "string" ? repo : x?.repo;
    for (const p of project ? [project] : opened().map((p) => p.id)) changed(p, r);
  });

  const cmds = new Map();      // the commands of folders taken out, for Undo
  const handlers = {
    "project.clone": (a) => cloner.clone(a), "project.cloneStop": () => { cloner.stop(); return {}; },
    "bridge.answer": async ({ project, a, v }) => { bridge.send(project, "answer", { a, ok: true, v: v ?? null }); return {}; },
    "project.add": async (a) => ({ id: after(model.add(a)).id }),
    "project.set": async ({ id, set }) => {
      const was = model.need(id).closed; model.set(id, set);
      if (was && set.closed === false) { for (const r of model.need(id).repos) r.missing = !(await there(r.dir))?.isDirectory(); try { model.place(model.need(id)); ctx.save(); } catch (e) { ctx.log(`workspace: ${e.message}`); }
        look().then(() => { apps.publish(); ctx.fire("repo:changed", { project: id }); }).catch((e) => ctx.log(`folders: ${e.stack}`));      // what happened there meanwhile
      }
      if (set.lastPage && set.lastPage !== "code") moved(id, "left");
      if (set.lastPage === "code") showChange(id).catch((e) => ctx.log(`open the change: ${e.message}`)); return {};
    },
    "project.addRepo": async ({ id, folder }) => { after(model.addRepo(id, folder)); return {}; },
    "project.removeRepo": async ({ id, repo }) => { const q = model.removeRepo(id, repo); const cmd = await apps.drop(id, repo); if (cmd) cmds.set(`${id} ${repo}`, cmd); files.forget(id); beside(q); sync(); return {}; },
    "project.putBack": async ({ id, repo }) => { const q = model.putBack(id, repo); files.forget(id); apps.keep(id, cmds.get(`${id} ${repo}`)); after(q); return {}; },
    "project.look": async ({ id }) => { await look(); return { there: !!model.get(id)?.repos.some((r) => !r.missing) }; },
    "repo.find": async ({ id, repo, dir, force }) => { await find(id, repo, dir, force); return {}; },
    "project.trust": async ({ id, yes, repo }) => {
      model.trust(id, yes, repo);
      for (const p of opened()) refresh(p.id);       // the folder may be in others too, and Git may now read it in full
      return {};
    },
    "project.close": async ({ id }) => {
      model.set(id, { closed: true });
      sync(); await apps.close(id); return {};
    },
    "project.tabs": async ({ ids }) => { model.tabs(ids); return {}; },
    "chat.folders": async ({ project, folders }) => { model.folders(project, folders); return {}; },
    "files.find": async (a) => ({ list: await files.find(a) }),
    "files.read": (a) => files.read(a),
    "files.open": async ({ project, path, line, to, col, len, words }) => {
      // "kural:log": Settings' Open beside the log. No file of the project: the bridge knows where it is
      const own = ["kural:log", "kural:settings", "kural:commands"].includes(path), file = own ? "" : nodePath.isAbsolute(path) && ((await files.isBeside(project, path)) || ctx.areas.skills?.mine(project, path)) ? path : files.abs(project, path), id = model.need(project).id; if (!own && !fs.existsSync(file)) throw ctx.no("missing", "This file isn't there any more.");
      const open = { path, ...(line ? { line } : {}), ...(line && to ? { to } : {}), ...(line && len ? { col: col || 0, len } : {}), ...(words ? { words: words.slice(0, 200) } : {}) };
      if (!bridge.send(id, "open", open)) later.set(id, { open, at: Date.now() });     // its Code starts now
      changedBy.delete(id); moved(id);      // he chose a file: that one stays in front
      if (!own) files.used(id, path); ctx.emit("code.open", { project: id }); return {};
    },
    "code.run": ({ project, cmd }) => {
      const p = model.need(project), r = p.repos.find((x) => !x.missing), text = String(cmd).replace(/\r\n?/g, "\n").trim(); if (!r) throw ctx.no("missing", "This project has no folder to run it in."); if (!text || text.length > 20000 || /[\x00-\x08\x0b-\x1f\x7f\u2028\u2029]/.test(text)) throw ctx.no("wrong", "Kural can’t run this. Copy it.");
      // (what reaches a machine starts with his own Enter in the terminal: README, rule 1)
      const wait = !!remote(text, r.dir, { watched: true, boxes: false }); if (wait && text.includes("\n")) throw ctx.no("machine", "This reaches another machine. Copy it, and run it line by line.");
      const run = { repo: r.id, cmd: text, run: !wait }; if (!bridge.send(p.id, "terminal", run)) runs.set(p.id, { run, at: Date.now() }); ctx.emit("code.open", { project: p.id }); return wait ? { wait } : {};
    },
    "app.start": (a) => apps.start(a),
    "app.stop": (a) => apps.stop(a),
    "app.set": async (a) => apps.set(a),
  };

  return {
    handlers,
    get: model.get, look, abs: files.abs, rel: files.rel, repo: files.repo, secret: files.secret, find: files.find, index: files.index, recent: files.recent, refresh, bridge, stale: files.stale,
    // for others: may anything of this folder run; and, before Git in one that may not, the arguments (null: run none)
    trust: (dir) => trust.of(dir), quietGit: git.quiet,
    // the words of the chip "open": the lines he has marked, only while they are still the ones the chip names
    marked(project, at, from, to) { const e = bridge.editor(project); return e && e.path === at && e.from === from && e.to === to && !files.secret(project, at) ? e.text || "" : ""; },
    async start() {
      await bridge.start();
      await apps.killLeftovers();
      if (ctx.lost) await model.again(there);
      model.names();
      // first find out what is there: nothing below may touch a folder that hangs, also not the workspace's file, which asks Git's for the main branch
      await look(); for (const p of opened()) try { model.place(p); } catch (e) { ctx.log(`workspace: ${e.message}`); }
      for (const p of ctx.S.projects) if (p.closed) try { if (p.repos.length && !p.workspace) model.place(p); /* it came from 1.x and its folder was gone: without this file a damaged list would lose it */ else model.lessKept(p); } catch (e) { ctx.log(`workspace: ${e.message}`); }
      ctx.save(); model.trusted(); model.tabs(); apps.publish(); for (const p of opened()) refresh(p.id);
      // a folder that went away or came back (a drive, a network share), a repository made later: nothing else would tell
      slow = setInterval(() => look().catch((e) => ctx.log(`folders: ${e.stack}`)), ctx.options?.round || 10000);
      slow.unref?.();
    },
    async stop() {
      closed = true; for (const x of tidied.values()) clearTimeout(x.t); clearInterval(slow); clearTimeout(sendTimer); states.stop(); for (const w of watched.values()) w.stop(); watched.clear();
      cloner.stop(); bridge.stop(); await apps.stopAll();
    },
  };
};
