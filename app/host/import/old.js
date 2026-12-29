// What Kural 1.x left on this computer. EVERY line here only reads: nothing under these folders is written, made, locked or
// opened for writing. Its database is copied into Kural's own folder first, because reading SQLite in place makes files beside it.
const fs = require("fs"), path = require("path"), os = require("os");

/** config: VS Code's folder of 1.x (User is in it). dot: ~/.kural. KURAL_TEST_OLD: a folder with config/ and dotkural/. A test copy without one finds nothing:
 *  it runs in the home folder of whoever tests, and must not come up with his real chats. */
function where(env = process.env, platform = process.platform, home = "") {
  if (env.KURAL_TEST_OLD) return { config: path.join(env.KURAL_TEST_OLD, "config"), dot: path.join(env.KURAL_TEST_OLD, "dotkural") };
  if (!home && env.KURAL_TEST_COPY) { const no = path.join(os.tmpdir(), "kural-no-1.x"); return { config: path.join(no, "config"), dot: path.join(no, "dot") }; } home ||= os.homedir();
  const config = platform === "darwin" ? path.join(home, "Library", "Application Support", "Kural") : platform === "win32" ? path.join(env.APPDATA || path.join(home, "AppData", "Roaming"), "Kural") : path.join(env.XDG_CONFIG_HOME || path.join(home, ".config"), "Kural");
  return { config, dot: path.join(home, ".kural") };
}
/** JSON as VS Code writes and reads it: comments and a comma before a closing bracket are allowed. */
function jsonc(text) {
  const s = String(text).replace(/^\uFEFF/, "").replace(/("(?:\\.|[^"\\\n])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (m, str) => str || " ");
  return JSON.parse(s.replace(/("(?:\\.|[^"\\\n])*")|,(?=\s*[}\]])/g, (m, str) => str || ""));
}
const text = (f) => { try { return fs.readFileSync(f, "utf8"); } catch (e) { return /^(ENOENT|ENOTDIR)$/.test(e.code) ? null : undefined; } };
const json = (f) => { const t = text(f); if (typeof t !== "string") return t; try { return jsonc(t); } catch { return undefined; } };     // null: not there. undefined: can't be read
/** A file of settings: one with nothing in it (or only comments) is as good as none, and VS Code takes it so. */
const own = (f) => { const t = text(f); return typeof t === "string" && !t.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\/|\uFEFF/g, "").trim() ? null : json(f); };
const names = (d) => { try { return fs.readdirSync(d); } catch { return []; } };
const storage = (o) => path.join(o.config, "User", "globalStorage", "kural.kural");

const ID = /^[A-Za-z0-9_-]{1,64}$/;
/** Every saved chat: [{id, file, meta, profile}], those of profiles with their own History too. Deleted ones are not there. */
function chats(o) {
  const out = [], seen = new Set(), profiles = path.join(storage(o), "profiles");
  for (const [dir, profile] of [[path.join(storage(o), "chats"), ""], ...names(profiles).map((p) => [path.join(profiles, p, "chats"), p])]) {
    const all = names(dir), listed = json(path.join(dir, "deleted.json")), gone = new Set(Array.isArray(listed) ? listed : []);
    for (const n of all) if (n.endsWith(".deleted")) gone.add(n.slice(0, -8));
    for (const n of all) {
      if (!n.endsWith(".json") || n.endsWith(".meta.json")) continue;
      const id = n.slice(0, -5); if (id === "deleted" || !ID.test(id) || gone.has(id) || seen.has(id)) continue;
      seen.add(id); out.push({ id, file: path.join(dir, n), meta: path.join(dir, `${id}.meta.json`), profile });
    }
  }
  return out.sort((a, b) => (a.id < b.id ? -1 : 1));
}
/** The folders a chat was in. 1.x names a workspace by its folders, joined with "|" (lib/workspace.js key()). */
const foldersOf = (workspace) => String(workspace?.key || "").split("|").filter((f) => path.isAbsolute(f));

/** Keys of 1.x's database, read from a copy in `tmp`. why: it couldn't be read, in a sentence. */
function database(o, tmp) {
  const file = path.join(o.config, "User", "globalStorage", "state.vscdb"), copy = path.join(tmp, "old-state.vscdb");
  if (!fs.existsSync(file)) return { get: () => null };
  let sqlite; try { sqlite = require("node:sqlite"); } catch { return { get: () => null, why: "This computer's Kural can't read the database of 1.3." }; }
  try {
    fs.mkdirSync(tmp, { recursive: true, mode: 0o700 });
    for (const end of ["", "-wal"]) { fs.rmSync(copy + end, { force: true }); if (fs.existsSync(file + end)) { fs.copyFileSync(file + end, copy + end); fs.chmodSync(copy + end, 0o600); } }
    const db = new sqlite.DatabaseSync(copy);
    try { const rows = new Map(db.prepare("SELECT key, value FROM ItemTable WHERE key IN ('kural.kural', 'extensionsIdentifiers/disabled')").all().map((r) => [r.key, String(r.value)])); return { get: (k) => { try { return JSON.parse(rows.get(k)); } catch { return null; } } }; }
    finally { db.close(); }
  } catch (e) { return { get: () => null, why: `The database of 1.3 couldn't be read: ${e.message}` }; }
  finally { for (const end of ["", "-wal", "-shm"]) fs.rmSync(copy + end, { force: true }); }
}

const listed = (o) => json(path.join(o.dot, "extensions", "extensions.json"));
/** What is there but can't be read, damaged or not his to read. Without this it looked as if there were nothing. db: database(). */
const unread = (o, db) => { const l = listed(o); return { settings: settings(o) === undefined, keys: keys(o) === undefined, extensions: l !== null && !Array.isArray(l), database: !!db.why, chats: !["", ...names(path.join(storage(o), "profiles")).map((p) => path.join("profiles", p))].every((p) => { const d = path.join(storage(o), p, "chats"); return !fs.existsSync(d) || opens(d); }) }; };
/** [{id, version, folder, entry}] of ~/.kural/extensions, without 1.x's own. */
function extensions(o) {
  const dir = path.join(o.dot, "extensions"), l = listed(o);
  return (Array.isArray(l) ? l : []).flatMap((entry) => {
    const id = entry?.identifier?.id, name = path.basename(String(entry?.relativeLocation || entry?.location?.path || ""));
    if (typeof id !== "string" || !name || name.startsWith(".") || id.toLowerCase() === "kural.kural") return [];
    const folder = path.join(dir, name); return fs.existsSync(path.join(folder, "package.json")) ? [{ id, version: String(entry.version || ""), folder, name, entry }] : [];
  });
}

const user = (o, ...f) => path.join(o.config, "User", ...f);
/** What holds Kural 2's window together: every setting patches/kural/0110-defaults.patch gives a value, and what Kural sets itself. With 1.x's values
 *  Code would get a second title bar and menu, a Sign In button and no bar at the foot. test/import.test.js compares this with the patch. */
const WINDOW = new Set(["window.titleBarStyle", "window.customTitleBarVisibility", "window.menuStyle", "window.dialogStyle", "window.menuBarVisibility", "window.commandCenter", "window.restoreWindows", "files.hotExit", "scm.repositories.sortOrder", "workbench.experimental.modernUI",
  "issueReporter.wizard.enabled", "workbench.startupEditor", "workbench.tips.enabled", "workbench.welcomePage.walkthroughs.openOnInstall", "workbench.welcomePage.extraAnnouncements", "workbench.secondarySideBar.defaultVisibility", "chat.disableAIFeatures", "telemetry.telemetryLevel", "telemetry.feedback.enabled",
  "workbench.enableExperiments", "update.mode", "update.showReleaseNotes", "github.branchProtection", "github.showAvatar", "github.gitAuthentication",
  "workbench.activityBar.location", "workbench.statusBar.visible", "window.zoomLevel", "window.autoDetectColorScheme", "terminal.integrated.fontSize", "terminal.integrated.fontFamily", "workbench.experimental.fontSize", "workbench.experimental.fontFamily"]);
/** These two are Kural's own "Text size" and "Code font" in 2.0 (bridge/look.js writes them into the editor) -> {size, code}, what he has set of them. */
const LOOK = ["editor.fontSize", "editor.fontFamily"];
const lookOf = (s) => {
  const n = Math.round(Number(s?.[LOOK[0]])), f = String(s?.[LOOK[1]] || "").split(",").map((x) => x.replace(/["']/g, "").trim()).find((x) => x && !/^(monospace|serif|sans-serif|system-ui|ui-monospace)$/i.test(x));
  return { ...(n > 0 ? { size: Math.min(18, Math.max(11, n)) } : {}), ...(f ? { code: f.slice(0, 40) } : {}) };
};
const ofWindow = (k) => WINDOW.has(k) || /^workbench\.preferred\w*ColorTheme$/.test(k);
/** Settings that 2.0 takes: not Kural 1.x's own, not its theme, nothing of the window, and nothing that would switch off the question about trusting a folder. */
const takes = (k, v) => !k.startsWith("kural.") && !k.startsWith("security.workspace.trust") && !ofWindow(k) && !(k === "workbench.colorTheme" && /^Kural/.test(String(v)));
const settings = (o) => { const s = own(user(o, "settings.json")); return s && typeof s === "object" && !Array.isArray(s) ? s : s === null ? {} : undefined; };
const keys = (o) => { const k = own(user(o, "keybindings.json")); return Array.isArray(k) ? k : k === null ? [] : undefined; };
/** Its settings are there, but he may not open them. */
const shut = (o) => text(user(o, "settings.json")) === undefined;
const snippets = (o) => names(user(o, "snippets")).filter((n) => /\.(json|code-snippets)$/.test(n));

/** His own preferences for the chat ("moods" until 1.2): [{id, name, hint, instructions}]. */
const moods = (o) => { const seen = new Set(); return rawMoods(o).filter((m) => said(m?.name) && said(m?.instructions)).map((m) => ({ id: said(m.id), name: said(m.name), hint: said(m.hint), instructions: m.instructions })).filter((m) => { const k = `${m.name}\n${m.instructions}`; return !seen.has(k) && seen.add(k); }); };
/** Those that have no name or no text, so that they can be named: what stays behind is never silent. */
const halfMoods = (o) => rawMoods(o).filter((m) => !said(m?.name) || !said(m?.instructions)).map((m) => (said(m?.name) ? `${said(m.name).slice(0, 60)}, which has no text` : "one without a name"));
const said = (x) => (typeof x === "string" ? x.trim() : "");
const rawMoods = (o) => { const s = settings(o), l = s ? s["kural.chat.moods"] : s === undefined ? salvage(text(user(o, "settings.json")), "kural.chat.moods") : []; return Array.isArray(l) ? l : []; };
/** A list of {...} out of a settings.json that can't be read as a whole (a bracket is missing somewhere): the entries that are whole. One that isn't: {}. */
function salvage(all, key) {
  const at = new RegExp(`"${key.replace(/\./g, "\\.")}"\\s*:\\s*\\[`).exec(String(all || "")); if (!at) return [];
  const out = [], s = String(all).slice(at.index + at[0].length); let deep = 0, from = 0;
  for (const m of s.matchAll(/"(?:\\.|[^"\\\n])*"|\/\/[^\n]*|\/\*[\s\S]*?\*\/|[{}\]]/g)) {
    if (m[0] === "{") { if (!deep++) from = m.index; } else if (m[0] === "}") { if (deep && !--deep) try { out.push(jsonc(s.slice(from, m.index + 1))); } catch { out.push({}); } } else if (m[0] === "]" && !deep) break;
  }
  return out;
}
/** Is anything of 1.x there at all? Only looked at, not read. */
const there = (o) => [path.join(storage(o), "chats"), user(o, "settings.json"), path.join(o.dot, "extensions", "extensions.json")].some((f) => fs.existsSync(f));

/** How many rule files of 1.x a folder has: .kural/rules and .cursor/rules, at any depth (lib/rules/core.js). Links are not followed. */
function rules(dir) {
  let n = 0; const go = (d, deep) => { let l = []; try { l = fs.readdirSync(d, { withFileTypes: true }); } catch { return; } for (const e of l) if (e.isDirectory()) { if (deep < 8) go(path.join(d, e.name), deep + 1); } else if (/\.mdc?$/i.test(e.name)) n++; };
  for (const d of [".kural", ".cursor"]) go(path.join(dir, d, "rules"), 0); return n;
}
/** A file as it stands: when this is the same, there is nothing new in it. */
const sign = (f) => { try { const s = fs.statSync(f); return `${s.size} ${Math.floor(s.mtimeMs)}`; } catch { return ""; } };
/** May he read it? A file, or a folder. (Asked by opening it: Windows doesn't say otherwise.) */
const opens = (f) => { try { if (fs.statSync(f).isDirectory()) fs.readdirSync(f); else fs.closeSync(fs.openSync(f, "r")); return true; } catch { return false; } };

/** The ids (small letters) of extensions he had switched off in 1.x. db: database(). */
const offs = (db) => { const l = db.get("extensionsIdentifiers/disabled"); return new Set((Array.isArray(l) ? l : []).map((x) => String(x?.id || "").toLowerCase()).filter(Boolean)); };

module.exports = { where, jsonc, json, own, shut, text, names, storage, chats, foldersOf, database, unread, extensions, offs, user, settings, keys, snippets, moods, halfMoods, there, takes, ofWindow, LOOK, lookOf, rules, sign, opens };
