// New versions of Kural: looks once a day and on a click whether GitHub has one, fetches it, and lets it take this one's place.
// The rules are 1.x's (extension/lib/updates.js), and so are the files beside this one:
//   - only the releases of this repository, over https; nothing about him goes there, only "which versions are there?"
//   - nothing runs before the list of checksums is signed by Kural's key (release-keys.js) and the file is in that list
//   - nothing is installed while Kural runs. It asks for the password first (Ubuntu), then closes like with the X: unsaved text and
//     working chats are asked about, and with "stay" nothing has happened. Then a small script puts the new one in place and starts it
//   - how it went is in <data>/update.log. When it failed he reads it at the next start
// state.update: see protocol/messages.mjs. The frame closes the window (options.update.close) and says when he stays ("stay").
const fs = require("fs"), os = require("os"), path = require("path"), crypto = require("crypto"), { spawn } = require("../claude/kids"), { held, HELD } = require("../core/hold");
const { parseVersion, compareVersions } = require("./version-compare"), { validateAssetVersion, expectedSha, pickManifest } = require("./release-verify"), { LIMITS, fetchLimited, readCapped, downloadTo, isOffline } = require("./update-net");
const steps = require("./steps"), files = require("../core/files"), REPO = "adithyakumarcr/kural", HOUR = 36e5, HEAD = { "User-Agent": "Kural" };

/** The file this computer needs. */
const assetFor = (assets, platform, arch) => { const re = { "linux x64": /^kural_.*_amd64\.deb$/, "darwin arm64": /^Kural-.*-macos-arm64\.zip$/, "win32 x64": /^Kural-.*-windows-x64-setup\.exe$/ }[`${platform} ${arch}`]; return (re && (assets || []).find((a) => re.test(a?.name))) || null; };
const isTest = (v) => !!parseVersion(v)?.pre.length;
/** The newest release. A final Kural is only offered final ones, a test version also newer test versions. */
function newest(releases, tests) {
  let best = null; for (const r of Array.isArray(releases) ? releases : []) { if (!r || r.draft || !parseVersion(r.tag_name) || (!tests && (r.prerelease || isTest(r.tag_name)))) continue; if (!best || compareVersions(r.tag_name, best.tag_name) > 0) best = r; }
  return best && { ...best, version: best.tag_name.replace(/^v/, "") };
}
const hash = (file) => new Promise((ok, bad) => { const h = crypto.createHash("sha256"); fs.createReadStream(file).on("data", (d) => h.update(d)).on("error", bad).on("end", () => ok(h.digest("hex"))); });

module.exports = (ctx) => {
  // A copy made from the source never asks GitHub. A test hands in a stand-in for it (test/standin.js; the finished program doesn't have that folder)
  const source = fs.existsSync(path.join(__dirname, "test")), opt = { platform: process.platform, arch: process.arch, env: process.env, pid: process.ppid, first: 60000, every: HOUR, ...(source ? { off: true } : {}), ...ctx.options.update };
  if (source && opt.off && process.env.KURAL_TEST_UPDATE) Object.assign(opt, { off: false }, require("./test/standin").options(process.env.KURAL_TEST_UPDATE));
  const api = opt.api || `https://api.github.com/repos/${REPO}/releases?per_page=30`, site = opt.site || `https://github.com/${REPO}/releases/download/`, keys = opt.keys || require("./release-keys").RELEASE_PUBLIC_KEYS, version = opt.version || (() => { try { return require("../../package.json").version; } catch { return ""; } })() || "0.0.0";
  const dir = path.join(ctx.data, "update"), logFile = path.join(ctx.data, "update.log"), memo = path.join(ctx.data, "update.json"), where = opt.place || (() => { if (held(opt.api)) return { installed: false, can: false, t: HELD }; try { return steps.place(opt); } catch (e) { ctx.log(`update: ${e.message}`); return { installed: false, can: false, t: "Kural can’t replace itself on this computer." }; } })();
  const mem = { last: 0, told: "", ...files.readJson(memo, true) }, note = (set) => { Object.assign(mem, set); try { files.writeJson(memo, mem); } catch (e) { ctx.log(`update: ${e.message}`); } };
  // rel: the release that is offered. got: {file, sha, rel}, fetched and checked. armed: it takes Kural's place when Kural ends. asks: Ubuntu's password window and what waits behind it
  let rel = null, got = null, armed = null, asks = null, busy = false, looks = false, his = false, stop = null, timers = [], n = 0, quiet = null;
  const set = (state, more = {}) => ctx.set("update", { state, version: rel?.version || "", url: rel?.html_url || "", can: !!(rel && where.can && assetFor(rel.assets, opt.platform, opt.arch)), checked: mem.last, ...more });
  const offer = (more) => set("new", !where.can ? { t: where.t, ...more } : !assetFor(rel.assets, opt.platform, opt.arch) ? { t: "It has no file for this computer.", ...more } : more);
  const brief = (r) => ({ version: r.version, html_url: r.html_url, assets: (r.assets || []).map((a) => ({ name: a?.name, size: a?.size, browser_download_url: a?.browser_download_url })) });
  /** Once, wherever he is: the page shows it for a moment. */
  function say(t) { n++; const go = () => { ctx.set("update", { ...ctx.S.update, say: { n: `${Date.now()} ${n}`, t } }); clearTimeout(quiet); quiet = setTimeout(() => { const { say: _, ...rest } = ctx.S.update || {}; ctx.set("update", rest); }, 10000); quiet.unref?.(); }; if (ctx.hasPage()) go(); else { let done = false; ctx.on("page:hello", () => { if (!done) { done = true; setImmediate(go); } }); } }
  const words = (e) => (isOffline(e) ? "There is no connection to github.com." : e.code === "ENOSPC" ? "There is not enough room on the disk." : e.said ? e.message : `It didn’t work: ${String(e.message).slice(0, 200)}.`), told = (t) => Object.assign(new Error(t), { said: true });

  async function look(byHim) {
    if (looks && byHim && !his) { his = true; return set("look"); }      // it was just looking by itself: now he wants the answer
    if (busy || armed) return; if (opt.off) { if (byHim) set("none", { t: "This Kural was made from its source: it has no updates." }); return; } busy = looks = true; his = !!byHim; const was = ctx.S.update; if (his) set("look");
    try {
      const res = await fetchLimited(api, { ms: LIMITS.list.ms, headers: { ...HEAD, Accept: "application/vnd.github+json" } }); if (!res.ok) throw told(`GitHub answered ${res.status}. Try again later.`);
      const list = JSON.parse((await readCapped(res, LIMITS.list.bytes)).toString("utf8")), of = (l) => newest(l, isTest(version)), fits = (x) => !!assetFor(x?.assets, opt.platform, opt.arch);
      // a release can come out for one system first: then the newest that has a file for this one
      let r = of(Array.isArray(list) ? list.filter(fits) : []); if (!r || compareVersions(r.version, version) <= 0) r = of(list); note({ last: Date.now(), found: r && compareVersions(r.version, version) > 0 ? brief(r) : undefined }); ctx.log(`update: this is ${version}, the newest is ${r?.version || "none"}`);
      if (!r || compareVersions(r.version, version) <= 0) { rel = got = null; return set("none", { t: "This is the newest version." }); }
      if (got && got.rel.version !== r.version) got = null; rel = r; offer(!his && was?.state === "bad" && was.t ? { t: was.t } : {});
      if (!his && fits(r) && mem.told !== r.version) { note({ told: r.version }); say(`Kural ${r.version} is ready. It is in Settings, under General.`); }
    } catch (e) { ctx.log(`update: ${e.message}`); if (his) { if (rel) offer({ t: words(e) }); else set("bad", { t: words(e) }); } else if (was) ctx.set("update", was); } finally { busy = looks = his = false; }
  }

  async function fetchIt(signal) {
    const asset = assetFor(rel.assets, opt.platform, opt.arch), ours = (a) => typeof a?.browser_download_url === "string" && a.browser_download_url.startsWith(site); if (!asset) throw told("This version has no file for this computer.");
    validateAssetVersion(asset.name, rel.version, version); if (!ours(asset)) throw told("The file is not from Kural’s own releases, so Kural leaves it alone.");
    const m = pickManifest(rel.assets); if (!m || !ours(m.sums) || !ours(m.sig)) throw told("This version has no signed list of its files, so Kural doesn’t install it.");
    const text = async (a) => { const res = await fetchLimited(a.browser_download_url, { ms: LIMITS.manifest.ms, headers: HEAD, signal }); if (!res.ok) throw told(`GitHub answered ${res.status}. Try again later.`); return (await readCapped(res, LIMITS.manifest.bytes)).toString("utf8"); }; let sha; const sums = await text(m.sums), sig = await text(m.sig); try { sha = expectedSha(sums, sig, asset.name, keys); } catch (e) { ctx.log(`update: ${e.message}`); throw told("This version is not signed with Kural’s key, so Kural doesn’t install it."); }
    if (got && got.sha === sha && fs.existsSync(got.file) && (await hash(got.file)) === sha) return;
    got = null; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); const size = +asset.size || 0, room = opt.platform === "darwin" ? 5 : 2;      // the file, and on a Mac what is in it
    try { const s = fs.statfsSync(dir); if (s.bavail * s.bsize < size * room) throw told(`There is not enough room on the disk: Kural needs ${Math.ceil((size * room) / 1e6)} MB for the new version.`); } catch (e) { if (e.said) throw e; }
    const file = path.join(dir, asset.name); let last = 0; await downloadTo(asset.browser_download_url, file, { cancel: signal, expectedSize: size, headers: HEAD, onProgress: (g, all) => { if (Date.now() - last < 200) return; last = Date.now(); set("load", { got: g, total: all || size }); } });
    if ((await hash(file)) !== sha) { fs.rmSync(dir, { recursive: true, force: true }); throw told("The file arrived damaged or was changed, so Kural deleted it. Try again later."); }
    ctx.log(`update: ${asset.name} is here, signed and whole`); got = { file, sha, rel };
  }

  /** VS Code keeps the descriptions of its built-in extensions, Kural's bridge is one: the new Kural would start with the old one's. */
  const caches = () => { const d = path.join(path.dirname(ctx.data), "CachedProfilesData"); try { return fs.readdirSync(d).map((p) => path.join(d, p, "extensions.builtin.cache")); } catch { return []; } };
  /** It starts again with the folders it runs with now. */
  function args() {
    const home = opt.home || os.homedir(), std = opt.platform === "darwin" ? path.join(home, "Library", "Application Support") : opt.platform === "win32" ? opt.env.APPDATA || path.join(home, "AppData", "Roaming") : opt.env.XDG_CONFIG_HOME || path.join(home, ".config"), mine = path.dirname(ctx.data);
    return [...(path.resolve(mine) === path.join(std, "Kural 2") ? [] : [`--user-data-dir=${mine}`]), ...(opt.env.KURAL_EXT ? [`--extensions-dir=${opt.env.KURAL_EXT}`] : [])];
  }
  const all = () => ({ ...where, pid: opt.pid, dir, logFile, clear: caches(), args: args(), version: got.rel.version, file: got.file, sha: got.sha });
  const exec = (file, a) => new Promise((ok, bad) => { let err = ""; const p = spawn(file, a, { stdio: ["ignore", "ignore", "pipe"], env: opt.env }); p.stderr.on("data", (d) => { err = (err + d).slice(-500); }); p.on("error", bad); p.on("close", (c) => (c ? bad(new Error(err.trim() || `${file} ended with ${c}`)) : ok())); });

  /** Ubuntu: the password now, while he sees Kural. Behind it root holds its own checked copy and waits for "go". */
  async function password() {
    const out = path.join(dir, "out"), err = path.join(dir, "err"); for (const f of [out, err]) fs.rmSync(f, { force: true });
    const p = (asks = steps.run({ ...opt, start: undefined, name: "install", dir, stdin: "pipe", text: steps.linux({ ...all(), pkexec: opt.pkexec, helper: opt.helper || path.join(__dirname, "install-deb.sh") }) })); p.stdin.on("error", () => {});
    const code = await new Promise((ok) => { const t = setInterval(() => { try { if (/^ready$/m.test(fs.readFileSync(out, "utf8"))) { clearInterval(t); ok(null); } } catch { /* not yet */ } }, 100), gone = (c) => { clearInterval(t); ok(c ?? -1); }; p.once("exit", gone); p.once("error", () => gone(-1)); });
    if (code === null) return void p.once("exit", () => { if (asks !== p) return; asks = armed = null; set("bad", { t: "The installation was ended from outside. Nothing was installed." }); });
    asks = null; let why = ""; try { why = fs.readFileSync(err, "utf8").trim().split("\n").at(-1); } catch { /* none */ } ctx.log(`update: not installed (${code}) ${why}`);
    if (code === 126) throw Object.assign(told("The password window was closed. Nothing was installed."), { again: true });
    throw told(code === 127 ? "Ubuntu didn’t let Kural ask for the password. Nothing was installed." : code === 5 || code === 6 ? "The file didn’t pass the last check, so it was not installed." : `It could not be installed: ${why || `error ${code}`}.`);
  }

  const pending = () => ({ version: got.rel.version, url: got.rel.html_url || "", at: stamp() });
  async function install() {
    if (busy || armed || !rel) return; if (!where.can) return offer(); busy = true; const ctl = (stop = new AbortController());
    try {
      if (opt.platform === "linux" && steps.another(where.inside, opt.proc)) throw told("Another Kural is open on this computer. Close it first.");
      set("load", { got: 0, total: 0 }); await fetchIt(ctl.signal); ctl.signal.throwIfAborted(); stop = null; let fresh = "";
      if (opt.platform === "linux") { set("pass"); await password(); }
      if (opt.platform === "darwin") {
        set("close", { t: "Unpacking" }); const to = path.join(dir, "new"); fs.rmSync(to, { recursive: true, force: true }); fs.mkdirSync(to, { mode: 0o700 }); await exec("ditto", ["-x", "-k", got.file, to]); fresh = path.join(to, "Kural.app"); if (!fs.existsSync(fresh)) throw told("There is no Kural.app in the file.");
      }
      const file = opt.platform === "linux" ? "" : steps.write({ ...opt, name: "install", dir, text: opt.platform === "darwin" ? steps.mac({ ...all(), fresh, ticks: opt.ticks }) : steps.windows(all()) });
      if (file) { mem.pending = pending(); files.writeJson(memo, mem); }
      armed = { fresh, file }; set("close"); ctx.log(`update: ${got.rel.version} takes this one’s place when Kural has closed`); opt.close?.();
    } catch (e) {
      stop = null; if (ctl.signal.aborted) return offer(); ctx.log(`update: ${e.message}`); if (e.again || isOffline(e)) offer({ t: words(e) }); else set("bad", { t: words(e) });
    } finally { busy = false; }
  }
  /** He stays: nothing has happened. What was fetched is kept for the next click. */
  function stay() { if (!armed) return; armed = null; if (mem.pending) note({ pending: undefined }); const p = asks; asks = null; p?.stdin.end("no\n"); offer(); }

  /** How the last one went, from its script's log. The first fault is the reason, what follows comes from it. */
  function before() {
    const was = mem.pending; if (!was) return; note({ pending: undefined }); let l = []; try { l = fs.readFileSync(logFile, "utf8").trim().split("\n").filter((x) => x.slice(0, 19) >= was.at); } catch { /* the script didn't run */ }
    ctx.log(`update: the last one, to ${was.version}: ${l.join(" | ") || "nothing written"}`); if (compareVersions(version, was.version) >= 0) return;
    const why = /failed: (.*)$/.exec(l.find((x) => / failed: /.test(x)) || "")?.[1]; if (rel?.version !== was.version) rel = { version: was.version, html_url: was.url, assets: [] };
    set("bad", { t: `Kural ${was.version} was not installed${why ? `: ${why.replace(/\.$/, "")}` : ""}. Kural ${version} goes on as before.` }); say(ctx.S.update.t);
  }
  const stamp = () => { const d = new Date(), p = (x) => String(x).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };

  return {
    handlers: {
      "update.check": () => { look(true); return {}; },
      "update.install": () => { install(); return {}; },
      "update.stop": () => { stop?.abort(); return {}; },
    },
    start() {
      set("", {}); if (where.installed && !opt.off && ctx.S.prefs.updates !== false && mem.found && compareVersions(mem.found.version, version) > 0) { rel = mem.found; offer(); }      // found yesterday: it is still there
      try { before(); } catch (e) { ctx.log(`update: ${e.stack}`); } ctx.on("stay", stay);
      const tick = () => { if (!busy && !armed) { if (!got) fs.rmSync(dir, { recursive: true, force: true }); if (where.installed && !opt.off && ctx.S.prefs.updates !== false && Math.abs(Date.now() - mem.last) >= 24 * HOUR) look(false); } };
      timers = [setTimeout(tick, opt.first), setInterval(tick, opt.every)]; for (const t of timers) t.unref?.();
    },
    /** Kural ends. All was asked and saved: now the new version may come. */
    stop() {
      for (const t of timers) clearTimeout(t); stop?.abort(); if (!armed) { asks?.stdin.end(); return; }
      if (opt.platform === "linux") { note({ pending: pending() }); return void asks.stdin.end("go\n"); }
      steps.run({ ...opt, dir, file: armed.file });
    },
    get done() { return !busy; },
  };
};
module.exports.parts = { assetFor, newest };
