// Settings, shortcuts, snippets and extensions of 1.x into 2.0's own folders. What he has set in 2.0 stays as it is.
// Each file of 2.0 is written whole (files.write), after a copy of what it was: <name>.before-import, made once.
const fs = require("fs"), path = require("path");
const old = require("./old"), files = require("../core/files");

const many = (n, one, more) => (n === 1 ? one : more.replace("#", n));
/** What he had under another name in 1.3, in one sentence. pairs: [[was, is]] */
const named = (pairs = []) => (!pairs.length ? "" : pairs.length === 1 ? `Your ${pairs[0][0]} of 1.3 is called ${pairs[0][1]} here: there was a ${pairs[0][0]} in Kural 2 already.` : `Some of yours have another name here, because Kural 2 had theirs already: ${pairs.slice(0, 5).map(([a, b]) => `${a} is ${b}`).join(", ")}${pairs.length > 5 ? `, and ${pairs.length - 5} more` : ""}.`);
function keep(file) { const b = `${file}.before-import`; if (fs.existsSync(file) && !fs.existsSync(b)) fs.copyFileSync(file, b); }

/** Returns {n: settings, shortcuts and snippet files that came along, left: [sentences], bad: something couldn't be read}. roles: Kural 2 has them, so his preferences are no loss (index.js hands them over) */
function settings(o, userDir, roles = false) {
  let n = 0, bad = false; const left = [], theirs = old.settings(o), file = path.join(userDir, "settings.json");
  if (theirs === undefined) bad = !!left.push("The settings of 1.3 are there but can't be read: its settings.json is damaged, or Kural may not open it.");
  else {
    const mine = old.own(file);
    if (mine === undefined) bad = !!left.push("The settings didn't come along: the settings.json of Kural 2 can't be read.");
    else {
      const take = Object.entries(theirs).filter(([k, v]) => old.takes(k, v) && !old.LOOK.includes(k) && !Object.hasOwn(mine || {}, k));
      if (take.length) { keep(file); files.write(file, JSON.stringify({ ...Object.fromEntries(take), ...mine }, null, 2) + "\n"); n += take.length; }
      const own = Object.keys(theirs).filter(old.ofWindow).length; if (own) left.push(`${many(own, "1 setting of the window stayed", "# settings of the window stayed")} in 1.3: Kural 2 has a window of its own.`);
      const moods = roles ? 0 : old.moods(o).length;
      if (moods) left.push(`${many(moods, "1 preference of yours", "# preferences of yours")} stayed in 1.3: Kural 2 has none yet.`);
    }
  }
  const keys = old.keys(o), kfile = path.join(userDir, "keybindings.json");
  if (keys === undefined) bad = !!left.push("The keyboard shortcuts of 1.3 are there but can't be read: its keybindings.json is damaged, or Kural may not open it.");
  else if (keys.length) {
    const mine = old.own(kfile);
    if (mine !== null && !Array.isArray(mine)) bad = !!left.push("The keyboard shortcuts didn't come along: the keybindings.json of Kural 2 can't be read.");
    else {
      const kural = keys.filter((k) => /^-?kural\./.test(k?.command || "")), have = new Set((mine || []).map((k) => JSON.stringify(k)));
      const take = keys.filter((k) => !kural.includes(k) && !have.has(JSON.stringify(k)));
      // VS Code takes the later entry: his of 2.0 stand after, so they win
      if (take.length) { keep(kfile); files.write(kfile, JSON.stringify([...take, ...(mine || [])], null, 2) + "\n"); n += take.length; }
      if (kural.length) left.push(`${many(kural.length, "1 keyboard shortcut is", "# keyboard shortcuts are")} for commands of 1.3 that Kural 2 doesn't have.`);
    }
  }
  for (const s of old.snippets(o)) {
    const to = path.join(userDir, "snippets", s); if (fs.existsSync(to)) continue;
    fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(old.user(o, "snippets", s), to); n++;
  }
  return { n, left, bad };
}
/** Why a file couldn't be written, in his words. */
const why = (e) => (e.code === "ENOSPC" || /no space left/i.test(e.message) ? "the disk is full" : e.message);

const newer = (a, b) => String(a).localeCompare(String(b), "en", { numeric: true }) > 0;
/** Of 1.x's extensions those that 2.0 doesn't have, or has older. */
const missing = (l, dir) => { const have = old.json(path.join(dir, "extensions.json")); return l.filter((x) => { const h = Array.isArray(have) && have.find((e) => e?.identifier?.id?.toLowerCase() === x.id.toLowerCase()); return !h || newer(x.version, h.version); }); };
/** Half folders of a run that was cut off (a big extension, and Kural was closed). */
function tidy(dir) { let l = []; try { l = fs.readdirSync(dir); } catch { /* no extensions yet */ } for (const n of l) if (n.endsWith(".importing")) fs.rmSync(path.join(dir, n), { recursive: true, force: true }); }
/** dir: 2.0's extensions folder. off: the ids he had switched off, they stay behind (2.0 couldn't take over the switch). step(i, of, name) after each. stopped(): Kural is being closed. had: id -> version that came along before: what he took out in 2.0 stays out. Returns {n, left, failed: ["id (why)"], bad: how many couldn't be copied}. */
async function extensions(o, dir, off = new Set(), step = () => {}, stopped = () => false, had = {}) {
  const all = old.extensions(o), on = all.filter((x) => !off.has(x.id.toLowerCase())), theirs = on.filter((x) => had[x.id.toLowerCase()] !== x.version), file = path.join(dir, "extensions.json"), left = []; let n = 0;
  if (on.length < all.length) left.push(`Not brought over, because it was switched off in 1.3: ${all.filter((x) => !on.includes(x)).map((x) => x.id).join(", ")}.`);
  if (!theirs.length) return { n, left, failed: [], bad: 0 };
  const read = () => { const l = old.json(file); return l === null ? [] : Array.isArray(l) ? l : undefined; };
  if (!read()) return { n, left: [...left, "The extensions didn't come along: the list of Kural 2's extensions couldn't be read."], failed: [], bad: theirs.length };
  fs.mkdirSync(dir, { recursive: true });
  const added = [], failed = []; let full = false;
  for (const [i, x] of theirs.entries()) {
    if (stopped()) break; if (full) { failed.push(x.id); continue; }
    const have = read()?.find((e) => e?.identifier?.id?.toLowerCase() === x.id.toLowerCase()), to = path.join(dir, x.name);
    if (!have || newer(x.version, have.version)) try {
      // beside it first, then renamed: a stop half way leaves no half extension
      if (!fs.existsSync(to)) { const tmp = `${to}.importing`; fs.rmSync(tmp, { recursive: true, force: true }); await fs.promises.cp(x.folder, tmp, { recursive: true, verbatimSymlinks: true }); files.again(() => fs.renameSync(tmp, to)); }
      added.push({ ...x.entry, location: { $mid: 1, path: process.platform === "win32" ? `/${to.replace(/\\/g, "/")}` : to, scheme: "file" }, relativeLocation: x.name }); n++;
    } catch (e) { fs.rmSync(`${to}.importing`, { recursive: true, force: true }); failed.push(`${x.id} (${why(e)})`); full = why(e) !== e.message; }
    step(i + 1, theirs.length, x.id);
  }
  if (added.length) {
    const now = read() || [], ids = new Set(added.map((e) => e.identifier.id.toLowerCase()));      // read again: VS Code may have written it meanwhile
    keep(file); files.write(file, JSON.stringify([...now.filter((e) => !ids.has(e?.identifier?.id?.toLowerCase())), ...added]));
  }
  return { n, left, failed, full, bad: failed.length };      // (an editor that is open takes them in by itself: VS Code watches that list)
}

module.exports = { settings, extensions, missing, tidy, why, many, named };
