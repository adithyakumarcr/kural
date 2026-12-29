// Projects and their repositories: adding, changing, taking out, and the .code-workspace file each one has for its Code.
// Nothing here ever changes anything inside the user's folders.
const fs = require("fs"), path = require("path"), os = require("os");
const { real, inside, samePlace } = require("./paths"), { kindOf } = require("./kind"), files = require("../core/files");

const ACCESS = ["edit", "context", "ask"];

// The project's colour on the activity bar of its Code. It is written here, for both of Kural's themes at once, and by nobody else: when the
// workbench wrote it as well, the two could meet, and the file came up as an unsaved tab.
const PAINT = "workbench.colorCustomizations", bar = (c) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), on = 0.2126 * r + 0.7152 * g + 0.0722 * b > 140 ? "#14181a" : "#ffffff"; return { "activityBar.background": c, "activityBar.foreground": on, "activityBar.inactiveForeground": `${on}a6`, "activityBar.activeBorder": on }; };
/** What Kural wrote goes (known by its colours), what he wrote himself stays. */
function paint(settings, tint, tints) {
  const ours = new Set([...tints.dark, ...tints.light].map((c) => c.toLowerCase())), clean = (o) => { const x = { ...o }; if (ours.has(String(x["activityBar.background"]).toLowerCase())) for (const k of Object.keys(bar("#000000"))) delete x[k]; return x; };
  const all = clean(settings[PAINT]); for (const [name, mode] of [["[Kural Dark]", "dark"], ["[Kural Light]", "light"]]) { const x = { ...clean(all[name]), ...(tint ? bar(tints[mode][tint - 1]) : {}) }; if (Object.keys(x).length) all[name] = x; else delete all[name]; }
  if (Object.keys(all).length) settings[PAINT] = all; else delete settings[PAINT];
}

module.exports = (ctx, trust, tints = { dark: [], light: [] }) => {
  const wsDir = path.join(ctx.data, "workspaces");
  const get = (id) => ctx.S.projects.find((p) => p.id === (id?.id ?? id));
  const need = (id) => get(id) || (() => { throw ctx.no("gone", "This project is not there any more."); })();
  // <data>/workspaces/<id>/<name>.code-workspace: VS Code shows the file's name as the project's, the folder says which it is.
  // VS Code keeps what was open, terminals, extensions' state and unsaved text (hot exit) under the FILE'S PATH. So once
  // its Code has been opened, the file is never renamed: a renamed project keeps the old name there, and loses nothing.
  const safeName = (n) => { const s = String(n).replace(/[\x00-\x1f<>:"/\\|?*]/g, "-").replace(/^[. -]+|[. ]+$/g, "").slice(0, 60) || "Project"; return /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(s) ? `${s}_` : s; };
  const workspaceOf = (p) => (p.opened && p.workspace && path.dirname(p.workspace) === path.join(wsDir, p.id) ? p.workspace : path.join(wsDir, p.id, `${safeName(p.name)}.code-workspace`));
  /** Gives the project's file its path (in place), taking the old one's contents along. */
  function place(p) {
    const file = workspaceOf(p), was = p.workspace;
    p.workspace = file;
    if (was && was !== file && path.resolve(was).startsWith(wsDir + path.sep)) try { fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 }); fs.renameSync(was, file); } catch { /* it was not there */ }
    writeWorkspace(p);
  }

  // VS Code trusts a window, not a folder: a folder nobody was asked about would put all of a trusted project into Restricted
  // Mode. It joins Code once he has answered (a "no" joins too: it is in the project, and the banner says what it costs)
  const shown = (list) => (list.some((r) => r.trust === "yes") && !list.some((r) => r.trust === "no" && !r.missing) ? list.filter((r) => r.trust || r.missing) : list);
  const lessOf = (p) => { const l = p.repos.filter((r) => r.access !== "edit"); return l.length ? Object.fromEntries(l.map((r) => [r.id, r.access])) : null; };
  /** The same for a closed project of an earlier version, whose file is not written until he opens it. Its folders are not touched: a drive may be gone. */
  function lessKept(p) { const less = lessOf(p); if (less && p.workspace) try { const w = JSON.parse(fs.readFileSync(p.workspace, "utf8")); if (!w.settings?.["kural.access"]) files.write(p.workspace, JSON.stringify({ ...w, settings: { ...w.settings, "kural.access": less } }, null, 2) + "\n"); } catch { /* it is written when he opens it */ } }
  /** The workspace file says which folders Code shows. Other keys in it (the user's workspace settings) stay. */
  function writeWorkspace(p) {
    const file = p.workspace; let was = null, old = {};
    try { was = files.again(() => fs.readFileSync(file, "utf8")); old = JSON.parse(was); } catch (e) { /* new, or comments in it */ if (was === null && e.code !== "ENOENT") return ctx.log(`workspace: ${file} can’t be opened (${e.code})`); /* his own settings stand in it: written another time */ if (was !== null) try { fs.copyFileSync(file, file + ".old"); } catch { /* lost then */ } }
    const settings = { ...old.settings };
    // several repositories: Source Control shows all of them. Up to alpha 3 Kural wrote "single" here; that goes once, one he sets himself later stays
    if (settings["kural.scm"] !== "all") { if (settings["scm.repositories.selectionMode"] === "single") delete settings["scm.repositories.selectionMode"]; settings["kural.scm"] = "all"; }
    // the project's name where the file's isn't it (it was renamed after its Code was opened): VS Code shows this one
    delete settings["kural.name"]; if (p.name !== path.basename(file, ".code-workspace")) settings["kural.name"] = p.name;
    // a remote's default branch that is called otherwise than main or master is asked about too (bridge/package.json)
    const main = [...new Set(p.repos.filter((r) => !r.missing).map((r) => { try { return fs.readFileSync(path.join(r.dir, ".git", "refs", "remotes", "origin", "HEAD"), "utf8").match(/refs\/remotes\/origin\/(\S+)/)?.[1]; } catch { return undefined; } }).filter((b) => b && b !== "main" && b !== "master"))];
    if (main.length) settings["git.branchProtection"] = ["main", "master", ...main];
    // the shown name; where it is not the id (a renamed folder), the bridge is told which id it stands for
    const renamed = p.repos.filter((r) => r.name && r.name !== r.id); delete settings["kural.repos"];
    // the folder the project was made from, for the files beside its repositories (bridge/beside.js)
    delete settings["kural.folder"]; delete settings["kural.out"]; if (p.folder || p.top) settings["kural.folder"] = p.folder || p.top;
    if (p.out?.length) settings["kural.out"] = p.out;
    // what Kural may do there, where it is less than everything: for the day the list of projects is damaged (again)
    delete settings["kural.access"]; { const less = lessOf(p); if (less) settings["kural.access"] = less; }
    if (tints.dark.length) paint(settings, p.tint || 0, tints);
    if (renamed.length) settings["kural.repos"] = Object.fromEntries(renamed.map((r) => [r.name, r.id]));
    const text = JSON.stringify({ ...old, folders: shown(p.repos).map((r) => ({ name: r.name || r.id, path: r.dir })), settings }, null, 2) + "\n";
    if (text !== was) files.write(file, text);     // written only when it changes: VS Code reloads its folders for it
  }

  /** The folder dialog offers .git too: he means the repository it belongs to. */
  const own = (f) => (typeof f === "string" && path.basename(f) === ".git" ? path.dirname(f) : f);
  /** The folder, checked. Throws a sentence. */
  function folder(f) {
    if (typeof f !== "string" || !path.isAbsolute(f)) throw ctx.no("path", "Choose a folder on this computer.");
    let st; try { st = fs.statSync(f); } catch { throw ctx.no("missing", `${f} isn't there.`); }
    if (!st.isDirectory()) throw ctx.no("path", `${path.basename(f)} is a file, not a folder.`);
    const r = real(f);
    if (inside(r, real(os.homedir())) !== null) throw ctx.no("home", "That is your home folder or above it. Choose the folder of one project.");
    if (/^[a-z]:\\$/i.test(r) && !fs.existsSync(path.join(r, ".git"))) throw ctx.no("home", "That is a whole drive. Choose the folder of one project.");      // (Windows: his home is on another one)
    try { fs.opendirSync(r).closeSync(); } catch { throw ctx.no("denied", `Kural may not read ${path.basename(r)}. Look at the rights of the folder.`); }
    return written(f, r);
  }
  /** A path by one spelling: Windows takes c:\WORK for C:\Work, and what stands in the lists is compared letter by letter. A link or a mapped drive stays as he named it. */
  function written(f, r = real(f)) { return samePlace(r, f) ? r : path.resolve(f); }
  /** A folder that is no repository but holds several is several repositories. One alone counts when nothing else is there: beside
      files of his own it may be a library he copied in. */
  function split(dir) {
    if (fs.existsSync(path.join(dir, ".git"))) return [dir];
    let kids = [], files = false; try { const all = fs.readdirSync(dir, { withFileTypes: true }); files = all.some((e) => !e.isDirectory() && !e.name.startsWith(".")); kids = all.filter((e) => e.isDirectory() && !e.name.startsWith(".") && fs.existsSync(path.join(dir, e.name, ".git"))).map((e) => path.join(dir, e.name)); } catch { /* no right to look */ }
    return kids.length > 1 || (kids.length && !files) ? kids.sort() : [dir];
  }
  /** The name every page shows: the folder's, also after it was moved. The id never changes, the records of the chats hang on it. */
  function named(list) {
    const out = []; for (const r of list) {
      const base = path.basename(r.dir).replace(/[\\/]/g, "") || r.id, own = r.id === base || (r.id.startsWith(`${base}-`) && /^\d+$/.test(r.id.slice(base.length + 1))); let name = own ? r.id : base;
      const taken = (n) => out.some((x) => x.name.toLowerCase() === n.toLowerCase()) || list.some((x) => x.id !== r.id && x.id.toLowerCase() === n.toLowerCase()); for (let n = 2; taken(name); n++) name = `${base}-${n}`; out.push(r.name === name ? r : { ...r, name });
    } return out;
  }
  function repos(folders, have = []) {
    const out = [...have], seen = new Set(out.map((r) => (r.missing ? r.dir : real(r.dir))));     // a missing one may hang
    for (const dir of folders.map(folder).flatMap(split)) {
      if (seen.has(real(dir))) continue; seen.add(real(dir));
      const base = path.basename(dir).replace(/[\\/]/g, "") || "folder"; let id = base;
      for (let n = 2; out.some((r) => r.id.toLowerCase() === id.toLowerCase()); n++) id = `${base}-${n}`;
      out.push({ id, dir, kind: kindOf(dir), access: trust.of(dir) === "no" ? "context" : "edit", git: fs.existsSync(path.join(dir, ".git")), branch: "", ahead: 0, behind: 0, remote: "", changed: 0, missing: false, trust: trust.of(dir), ...(trust.of(dir) === "no" ? { was: "edit" } : {}) });
    }
    return named(out);
  }
  const save = (list) => ctx.set("projects", list);
  const taken = new Map();      // the folders he took out since Kural started, for Undo
  const change = (id, f) => { need(id); save(ctx.S.projects.map((p) => (p.id === id ? { ...p, ...f(p) } : p))); return need(id); };
  const color = () => { const n = (c) => ctx.S.projects.filter((p) => p.color === c).length; return [1, 2, 3, 4, 5, 6, 7, 8].reduce((a, b) => (n(b) < n(a) ? b : a)); };

  /** Every repository shows the answer kept for its folder. One he doesn't trust is context only;
   *  was: what it had before, and gets again when he trusts it. What he chose himself stays. */
  const answer = ({ was, ...r }, t) => (t === "no" ? { ...r, trust: t, access: "context", was: was || r.access } : { ...r, trust: t, ...(was ? (t === "yes" ? { access: was } : { was }) : {}) });
  function trusted() {
    const next = ctx.S.projects.map((p) => ({ ...p, repos: p.repos.map((r) => (r.missing || ((r.trust || "") === trust.of(r.dir) && (r.trust !== "no" || r.access === "context")) ? r : answer(r, trust.of(r.dir)))) }));
    const answered = next.filter((p, i) => p.repos.some((r, j) => r !== ctx.S.projects[i].repos[j]));
    if (!answered.length) return;
    save(next);
    for (const p of answered) if (p.workspace) writeWorkspace(p);
  }

  /** The list of projects is gone, their workspace files and the chats are not: made again under the same ids, or the chats would belong to nobody. The one he
   *  was in last is open, the others stand among the closed ones. A folder that isn't there now is only missing. */
  async function again(there) {
    let ids = []; try { ids = fs.readdirSync(wsDir).filter((n) => /^p-[a-z0-9]+$/.test(n) && !get(n)); } catch { /* the first start */ } const out = [], chats = ctx.chats.all().filter((c) => !c.parent), last = (id) => chats.filter((c) => c.project === id).sort((a, b) => b.at - a.at)[0];
    for (const id of ids) try {
      const dir = path.join(wsDir, id), name = fs.readdirSync(dir).find((n) => n.endsWith(".code-workspace")); if (!name) continue; const workspace = path.join(dir, name); let w = null; for (const f of [workspace, workspace + ".old"]) if (!w?.folders) try { w = JSON.parse(fs.readFileSync(f, "utf8")); } catch { /* the older one */ }
      const s = w?.settings || {}, real = new Map(Object.entries(s["kural.repos"] || {})), repos = []; for (const f of w?.folders || []) if (typeof f?.path === "string") { const at = path.resolve(dir, f.path) /* (VS Code writes them as seen from the file) */, id = real.get(f.name) || f.name || path.basename(at), ok = !!(await there(at))?.isDirectory(), of = ok ? trust.of(at) : ""; repos.push({ id, dir: at, kind: ok ? kindOf(at) : "Folder", access: of === "no" ? "context" : ACCESS.includes(s["kural.access"]?.[id]) ? s["kural.access"][id] : "edit", git: ok && fs.existsSync(path.join(at, ".git")), branch: "", ahead: 0, behind: 0, remote: "", changed: 0, missing: !ok, trust: of }); }
      if (!repos.length) { ctx.log(`project ${id}: its folders are not known any more`); continue; }
      const top = s["kural.folder"], left = Array.isArray(s["kural.out"]) ? s["kural.out"] : [], bar = String(s[PAINT]?.["[Kural Dark]"]?.["activityBar.background"]).toLowerCase(), folders = [...new Set(chats.filter((c) => c.project === id).map((c) => c.folder).filter(Boolean))];
      out.push({ id, name: s["kural.name"] || path.basename(name, ".code-workspace"), color: (out.length % 8) + 1, tint: tints.dark.findIndex((c) => c.toLowerCase() === bar) + 1, closed: true, opened: true, about: "", workspace, folders, lastChat: last(id)?.id || "", lastPage: "chat", repos: named(repos), ...(top ? (left.length ? { top, out: left } : { folder: top }) : {}) });
    } catch (e) { ctx.log(`project ${id}: ${e.message}`); }
    { const n = chats.filter((c) => c.project && !get(c.project) && !out.some((p) => p.id === c.project)).length; if (n) ctx.log(`${n} chats belong to a project whose workspace file can't be read. They are still in ${path.join(ctx.data, "chats")}`); }
    if (!out.length) return; const at = (p) => last(p.id)?.at || 0, p = out.reduce((a, b) => (at(b) > at(a) ? b : a)); p.closed = false; ctx.log(`${out.length} projects made again from their workspace files`); save([...ctx.S.projects, ...out]); ctx.S.place = { ...ctx.S.place, projectId: p.id, chatId: p.lastChat }; ctx.save();
  }

  return {
    again, lessKept,
    /** Projects saved before repos had a name. */
    names() { if (ctx.S.projects.some((p) => p.repos.some((r) => !r.name))) save(ctx.S.projects.map((p) => ({ ...p, repos: named(p.repos) }))); },
    get, need, change, place, writeWorkspace, trusted,
    /** His answer for one folder; without `repo` for the folders that have none yet; when all have one, for all of them again. The state is set once: an open workbench follows it. */
    trust(id, yes, repo) {
      const p = need(id), one = repo === undefined ? null : p.repos.filter((r) => r.id === repo), open = p.repos.filter((r) => !r.trust); if (one && !one.length) throw ctx.no("gone", "This folder is not in the project any more.");
      trust.set((one || (open.length ? open : p.repos)).map((r) => r.dir), yes); trusted();
    },
    /** Its Code has connected: from now on the workspace file keeps its name. */
    opened(id) { if (get(id) && !get(id).opened) change(id, () => ({ opened: true })); },
    /** closed: brought over from 1.x. It never shows as open in between, or the page would go there. */
    add({ folders, name, closed = false }) {
      if (!folders.length) throw ctx.no("path", "Choose a folder."); folders = folders.map(own);
      // the folder of a project that is there opens that one, no copy
      const at = (d) => real(d), want = folders.length === 1 && at(folders[0]);
      const same = want && ctx.S.projects.find((x) => (x.folder && at(x.folder) === want) || (x.repos.length === 1 && at(x.repos[0].dir) === want));
      if (same) return same;
      // several folders: the project of them, if there is one; else named after the folder they share, or after the first
      const all = folders.length > 1 && ctx.S.projects.find((x) => folders.every((f) => x.repos.some((r) => at(r.dir) === at(f))));
      if (all) return all;
      const list = repos(folders), id = ctx.chats.uid("p");
      folders = folders.map((f) => written(f)); const up = path.dirname(folders[0]), shared = folders.length > 1 && folders.every((f) => path.dirname(f) === up) && inside(real(up), real(os.homedir())) === null;
      const p = { id, name: String(name || "").trim().slice(0, 80) || path.basename(shared ? up : folders[0]) || "Project", color: color(), tint: 0, closed, about: "", workspace: "", folders: [], lastChat: "", lastPage: "chat", repos: list };
      // the folder he opened, when the repositories are inside it: the chats may read and search all of it
      const top = folders.length === 1 ? folders[0] : "";
      if (top && list.every((r) => r.dir !== top)) p.folder = top;
      place(p); save([...ctx.S.projects, p]); return p;
    },
    set(id, set) {
      const p = need(id), next = {};
      if (typeof set.name === "string" && set.name.trim()) next.name = set.name.trim().slice(0, 80);
      if (Number.isInteger(set.color) && set.color >= 1 && set.color <= 8) next.color = set.color;
      if (Number.isInteger(set.tint) && set.tint >= 0 && set.tint <= 8) next.tint = set.tint;
      if (typeof set.closed === "boolean") next.closed = set.closed;
      if (typeof set.off === "boolean") next.off = set.off;
      if (typeof set.about === "string") next.about = set.about.slice(0, 20000);
      if (typeof set.lastPage === "string") next.lastPage = set.lastPage;
      if (Array.isArray(set.repos)) next.repos = p.repos.map((r) => { const x = set.repos.find((y) => y?.id === r.id); return x && ACCESS.includes(x.access) ? { ...r, access: x.access, was: undefined } : r; });
      if (next.name && !p.opened) { const q = { ...p, ...next }; place(q); next.workspace = q.workspace; }
      const q = change(id, () => next); if (q.workspace && ((next.tint !== undefined && next.tint !== p.tint) || (next.name && next.name !== p.name) || next.repos?.some((r, i) => r.access !== p.repos[i].access))) writeWorkspace(q); return q;
    },
    addRepo(id, f) { f = own(f);
      // one he had taken out is back: with none left out, the folder around them is the project's again
      const p = change(id, (p) => { const list = repos([f], p.repos), out = (p.out || []).filter((d) => !list.some((r) => samePlace(r.dir, d))); return { repos: list, out, ...(p.top && !out.length ? { folder: p.top, top: undefined } : {}) }; });
      writeWorkspace(p); return p;
    },
    folder,
    /** Repositories whose folders were moved: [{id, dir}]. Everything else of them stays: what Kural may do there, chats, changes. top: the folder around them, or undefined. */
    moved(id, list, top) {
      const p = change(id, (p) => ({ repos: named(p.repos.map((r) => { const m = list.find((x) => x.id === r.id); return m ? { ...r, dir: m.dir, kind: kindOf(m.dir), git: fs.existsSync(path.join(m.dir, ".git")), missing: false, trust: trust.of(m.dir) } : r; })), folder: top,
        moved: [...(p.moved || []), ...list.map((m) => ({ from: p.repos.find((r) => r.id === m.id)?.dir, to: m.dir }))].slice(-20) }));      // for the tabs that are open in Code (follows)
      if (p.workspace) writeWorkspace(p); return p;
    },
    /** The open files of Code are in the new place, too. */
    followed(id, list) { const l = get(id)?.moved; if (l) change(id, () => ({ moved: l.slice(list.length).length ? l.slice(list.length) : undefined })); },
    /** Undo of removeRepo: the folder stands where it stood, with the same name and access. His trust is kept by folder, so nothing is asked again. */
    putBack(id, repo) {
      const t = taken.get(`${id} ${repo}`), p = need(id);
      if (!t) throw ctx.no("gone", "That can't be undone any more. Add the folder again.");
      if (p.repos.some((r) => r.id === repo || r.dir === t.r.dir)) return p;
      const list = [...p.repos]; list.splice(t.at, 0, { ...t.r, trust: t.r.missing ? t.r.trust : trust.of(t.r.dir) });
      const out = (p.out || []).filter((d) => d !== t.r.dir);
      const q = change(id, () => ({ repos: named(list), out, ...(p.top && !out.length ? { folder: p.top, top: undefined } : {}) }));
      taken.delete(`${id} ${repo}`); trusted(); writeWorkspace(need(id)); return q;
    },
    removeRepo(id, repo) {
      const p = need(id);
      if (!p.repos.some((r) => r.id === repo)) throw ctx.no("gone", "This folder is not part of the project.");
      if (p.repos.length === 1) throw ctx.no("last", "A project needs one folder.");
      // what he takes out is not to be read either, so chats lose the folder around the repositories (`folder`). Code keeps it
      // (`top`): the files beside the repositories are still found there, without what he took out (`out`)
      const at = p.repos.findIndex((r) => r.id === repo), gone = p.repos[at].dir; taken.set(`${id} ${repo}`, { r: p.repos[at], at });
      const q = change(id, () => ({ repos: p.repos.filter((r) => r.id !== repo), folder: undefined, top: p.folder || p.top, out: [...(p.out || []).filter((d) => d !== gone), gone] })); writeWorkspace(q); return q;
    },
    /** Every open project has a tab, in his order: a new one at the end, a closed one has none. */
    tabs(ids = ctx.S.tabs) {
      const open = ctx.S.projects.filter((p) => !p.closed).map((p) => p.id), next = [...new Set([...ids.filter((i) => open.includes(i)), ...open])];
      if (next.join() !== ctx.S.tabs.join()) ctx.set("tabs", next);
    },
    folders(id, list) { change(id, () => ({ folders: [...new Set(list.filter((f) => typeof f === "string").map((f) => f.trim()).filter(Boolean))] })); },
  };
};
