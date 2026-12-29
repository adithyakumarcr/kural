// The updater against a GitHub of our own (standin.js) with a key made for this run: never the net, and nothing is ever installed on this
// computer. dpkg, pkexec, ditto and open are stand-ins; the scripts, the checks and mac-swap.sh are the real ones.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), os = require("os"), path = require("path"), crypto = require("crypto"), { spawn, spawnSync } = require("child_process");
const { createHost } = require("../../host"), { github, sha } = require("./standin"), steps = require("../steps"), { parts } = require("../index");
const NEW = "2.0.0-beta.1", DEB = `kural_${NEW}+1.140.06880_amd64.deb`, ZIP = `Kural-${NEW}-macos-arm64.zip`, EXE = `Kural-${NEW}-windows-x64-setup.exe`;
const until = async (f, what, ms = 8000) => { for (const t = Date.now(); ; await new Promise((r) => setTimeout(r, 15))) { const v = f(); if (v) return v; if (Date.now() - t > ms) throw new Error(`never: ${what}`); } };
const put = (f, text, mode) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text, { mode }); if (mode) fs.chmodSync(f, mode); return f; }, read = (f) => { try { return fs.readFileSync(f, "utf8"); } catch { return ""; } };

/** o: options of the updater. releases: what GitHub has. Returns the host and what the stand-ins wrote down. */
async function setup(t, o = {}, releases = [{ version: NEW, files: { [DEB]: Buffer.from("deb"), [ZIP]: Buffer.from("zip"), [EXE]: Buffer.from("exe") } }]) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "kural-update-"))), home = path.join(base, "it's home"), data = path.join(home, ".config/Kural 2/kural"), g = await github({ releases }), closed = []; let h = null;
  t.after(async () => { await h?.close().catch(() => {}); g.close(); await new Promise((r) => setTimeout(r, 300)); fs.rmSync(base, { recursive: true, force: true }); });
  // as if nobody had asked yet; no timer of its own unless the test wants one
  const start = async (more = {}) => { h = await createHost({ data, areas: ["update"], options: { update: { off: false, version: "2.0.0-alpha.5", platform: "linux", arch: "x64", home, env: { PATH: process.env.PATH }, pid: 999999, first: 1e6, every: 1e6, close: () => closed.push(1), ...g.options, ...o, ...more } } }); return h; };
  await start(); const S = () => h.ctx.S.update, call = (n) => h.handlers[`update.${n}`]({});
  return { base, home, data, g, closed, start, S, call, log: () => read(path.join(data, "update.log")), host: () => h, look: async () => { call("check"); return until(() => S().state !== "look" && S(), "an answer"); }, gone: () => h.close() };
}

// ---------- looking
test("it looks, and says what there is: newer, nothing, no file for this computer, no answer, no net", async (t) => {
  const x = await setup(t, { place: { installed: true, can: true, inside: "/none/" } }); assert.equal(x.S().state, ""); assert.equal(x.g.asked.length, 0, "not by itself at once");
  assert.deepEqual((({ state, version, can }) => ({ state, version, can }))(await x.look()), { state: "new", version: NEW, can: true });
  const q = x.g.asked[0]; assert.equal(q.url, "/releases?per_page=30"); assert.equal(q.headers["user-agent"], "Kural"); assert.ok(!JSON.stringify(q).includes("alpha.5"), "GitHub isn't told which one he has"); assert.equal(q.headers.cookie, undefined);
  x.g.S.releases = [{ version: "2.0.0-alpha.5", files: {} }, { version: "1.3.0", files: {} }]; assert.equal((await x.look()).state, "none");
  x.g.S.releases = [{ version: NEW, files: { "notes.txt": Buffer.from("x") } }]; const n = await x.look(); assert.equal(n.can, false); assert.match(n.t, /no file for this computer/);
  x.g.S.status = 503; assert.match((await x.look()).t, /GitHub answered 503/); x.g.close(); assert.match((await x.look()).t, /no connection/);
});
test("which one is offered: a test version hears of test versions, a final one only of final ones", () => {
  const r = (v, more) => ({ tag_name: `v${v}`, prerelease: v.includes("-"), ...more }), all = [r("2.0.0-alpha.9"), r("2.0.0-beta.1"), r("1.3.0"), r("9.0.0", { draft: true }), { tag_name: "nightly" }, null];
  assert.equal(parts.newest(all, true).version, "2.0.0-beta.1"); assert.equal(parts.newest(all, false).version, "1.3.0"); assert.equal(parts.newest([], true), null); assert.equal(parts.newest({ message: "no" }, true), null);
  const a = [{ name: DEB }, { name: ZIP }, { name: EXE }]; assert.equal(parts.assetFor(a, "linux", "x64").name, DEB); assert.equal(parts.assetFor(a, "darwin", "arm64").name, ZIP); assert.equal(parts.assetFor(a, "win32", "x64").name, EXE); assert.equal(parts.assetFor(a, "darwin", "x64"), null);
});
test("by itself once a day, said once, and never when he switched it off or this copy isn't installed", async (t) => {
  const place = { installed: true, can: true, inside: "/none/" }, x = await setup(t, { place, first: 5, every: 20 }); await until(() => x.S().state === "new", "found by itself");
  const page = { said: [] }; x.host().ctx.on("state", (k) => { if (k === "update" && x.S().say) page.said.push(x.S().say.t); }); x.host().connect({ send() {}, on() {} }); x.host().ctx.fire("page:hello"); await until(() => page.said.length, "said"); assert.match(page.said[0], /Kural 2.0.0-beta.1 is ready/);
  await new Promise((r) => setTimeout(r, 120)); assert.equal(x.g.asked.length, 1, "once a day"); await x.gone(); await x.start(); await new Promise((r) => setTimeout(r, 80)); assert.equal(x.g.asked.length, 1, "also after a new start"); await x.gone();
  const y = await setup(t, { place }); y.host().handlers["prefs.set"]({ set: { updates: false } }); await y.gone(); await y.start({ first: 5, every: 20 }); await new Promise((r) => setTimeout(r, 80)); assert.equal(y.g.asked.length, 0); assert.equal((await y.look()).state, "new", "a click still counts"); await y.gone();
  const z = await setup(t, { place: { installed: false, can: false, t: "no" }, first: 5, every: 20 }); await new Promise((r) => setTimeout(r, 80)); assert.equal(z.g.asked.length, 0);
});
test("what it found yesterday is still offered after a new start, until this Kural is that one", async (t) => {
  const place = { installed: true, can: true, inside: "/none/" }, x = await setup(t, { place }); await x.look(); await x.gone(); await x.start(); assert.deepEqual([x.S().state, x.S().version, x.S().can], ["new", NEW, true]); assert.equal(x.g.asked.length, 1, "without asking again");
  await x.gone(); await x.start({ version: NEW }); assert.equal(x.S().state, "");
});
test("a release that has no file for this computer yet is not announced, and doesn't hide the one before it", async (t) => {
  const place = { installed: true, can: true, inside: "/none/" }, exe = (v) => ({ version: v, files: { [`Kural-${v}-windows-x64-setup.exe`]: Buffer.from("x") } }), x = await setup(t, { place, first: 5 }, [exe("2.0.0-beta.2"), { version: NEW, files: { [DEB]: Buffer.from("deb") } }]);
  await until(() => x.S().state === "new", "found"); assert.equal(x.S().version, NEW); assert.equal(x.S().can, true);
  const y = await setup(t, { place, first: 5 }, [exe("2.0.0-beta.2")]); await until(() => y.S().state === "new", "found"); let said = ""; y.host().ctx.on("state", () => { said ||= y.S().say?.t || ""; }); y.host().ctx.fire("page:hello"); await new Promise((r) => setTimeout(r, 40)); assert.equal(said, ""); assert.match(y.S().t, /no file for this computer/);
});
test("a click while it looks by itself is answered", async (t) => {
  const x = await setup(t, { place: { installed: true, can: true, inside: "/none/" }, first: 5 }, [{ version: "1.3.0", files: {} }]); const real = globalThis.fetch; t.after(() => { globalThis.fetch = real; }); let go; globalThis.fetch = async (...a) => { await new Promise((r) => { go = r; }); return real(...a); };
  await until(() => go, "it asks"); assert.equal(x.S().state, ""); x.call("check"); assert.equal(x.S().state, "look"); x.g.S.status = 503; go(); assert.match((await until(() => x.S().state === "bad" && x.S(), "an answer")).t, /GitHub answered 503/);
});

// ---------- what is refused
test("nothing runs that isn't signed with Kural's key, in the list, whole, newer and from the releases", async (t) => {
  const ran = [], x = await setup(t, { platform: "win32", place: { installed: true, can: true, inside: "C:\\K\\", start: "C:\\K\\Kural.exe" }, start: (...a) => { ran.push(a); return {}; } }), good = { version: NEW, files: { [EXE]: Buffer.from("exe") } };
  const wrong = crypto.generateKeyPairSync("ed25519").privateKey, other = `${sha(Buffer.from("other"))}  ${EXE}\n`;
  for (const [what, r, re] of [["another key", { ...good, key: wrong }, /not signed with Kural/], ["no signature", { ...good, nosig: true }, /no signed list/], ["not in the list", { ...good, sums: `${sha("x")}  other.exe\n` }, /not signed|doesn’t/], ["changed on the way", { ...good, sums: other }, /damaged or was changed/],
    ["an older file under a new number", { version: NEW, files: { "Kural-1.0.0-windows-x64-setup.exe": Buffer.from("old") } }, /didn’t work/], ["another place", { ...good, from: "http://127.0.0.1:1" }, /not from Kural’s own releases/]]) {
    x.g.S.releases = [r]; await x.look(); x.call("install"); const s = await until(() => ["bad", "new"].includes(x.S().state) && x.S().t && x.S(), what); assert.match(s.t, re, what); assert.equal(x.closed.length, 0, what);
  }
  await x.gone(); assert.equal(ran.length, 0); assert.ok(!fs.existsSync(path.join(x.data, "update", EXE)));
});
test("he stops the download, and it can start again", async (t) => {
  const x = await setup(t, { platform: "win32", place: { installed: true, can: true, inside: "C:\\K\\", start: "C:\\K\\Kural.exe" }, start: () => ({}) }, [{ version: NEW, files: { [EXE]: crypto.randomBytes(2e6) } }]); x.g.S.slow = 30; await x.look(); x.call("install");
  await until(() => x.S().state === "load" && x.S().got > 0, "it comes"); x.call("stop"); await until(() => x.S().state === "new", "stopped"); x.g.S.slow = 0; x.call("install"); await until(() => x.closed.length, "closes");
  // everything is here already and only the signed list is asked for: Stop counts then too
  x.host().ctx.fire("stay"); const real = globalThis.fetch; t.after(() => { globalThis.fetch = real; }); let asked = 0; globalThis.fetch = (u, o) => { asked++; return new Promise((_, no) => o.signal.addEventListener("abort", () => no(o.signal.reason))); };
  x.call("install"); await until(() => asked, "asks"); x.call("stop"); await until(() => x.S().state === "new", "stopped at once", 1000); assert.equal(x.closed.length, 1);
});
test("a disk that gets full while it downloads ends the download, and doesn't hang", { skip: !fs.existsSync("/dev/full"), timeout: 5000 }, async (t) => {
  const g = await github({ releases: [{ version: NEW, files: { [EXE]: crypto.randomBytes(3e6) } }] }); t.after(g.close); await assert.rejects(require("../update-net").downloadTo(`${g.url}/download/v${NEW}/${EXE}`, "/dev/full"), { code: "ENOSPC" });
});

// ---------- Ubuntu
const tools = process.platform === "linux" && !spawnSync("dpkg-deb", ["--version"]).error;
/** The real install-deb.sh with this folder for /usr/share/kural and a dpkg that only writes down what it was given. */
function ubuntu(x, name = "kural") {
  const root = path.join(x.base, "usr/kural/"), did = path.join(x.base, "dpkg.txt"), ran = path.join(x.base, "started.txt"), dpkg = put(path.join(x.base, "bin/dpkg"), `#!/bin/sh\n[ -e '${x.base}/locked' ] && { rm '${x.base}/locked'; echo 'dpkg: error: dpkg frontend lock was locked' >&2; exit 2; }\n[ "$LC_ALL" = C ] || exit 3\n[ -e '${x.base}/refuse' ] && { echo 'dpkg: error processing archive' >&2; exit 1; }\necho "$1 $(sha256sum "$2" | cut -d' ' -f1)" >> '${did}'\n`, 0o755);
  put(path.join(root, "kural-2"), `#!/bin/sh\nfor a in "$@"; do echo "$a"; done > '${ran}.new'; mv '${ran}.new' '${ran}'\n`, 0o755);
  const real = fs.readFileSync(path.join(__dirname, "../install-deb.sh"), "utf8"), helper = real.replace('[ "$(id -u)" = 0 ]', "true").replace("/usr/bin/dpkg", `'${dpkg}'`).replaceAll("/usr/share/kural/", root).replace("sleep 5", "sleep 0.1"); assert.notEqual(helper, real);
  const pack = path.join(x.base, `pack-${name}`); put(path.join(pack, "DEBIAN/control"), `Package: ${name}\nVersion: 1.0\nArchitecture: all\nMaintainer: t <t@t>\nDescription: t\n`); assert.equal(spawnSync("dpkg-deb", ["--build", pack, `${pack}.deb`]).status, 0);
  return { did: () => read(did), ran: () => read(ran), started: () => fs.existsSync(ran), deb: fs.readFileSync(`${pack}.deb`), o: { place: { installed: true, can: true, inside: root, start: path.join(root, "kural") }, helper: put(path.join(x.base, "helper.sh"), helper), pkexec: put(path.join(x.base, "pkexec"), `#!/bin/sh\n[ -e '${x.base}/no' ] && exit 126\nexec "$@"\n`, 0o755) } };
}
const onUbuntu = async (t, name) => { const x = await setup(t), u = ubuntu(x, name); await x.gone(); x.g.S.releases = [{ version: NEW, files: { [DEB]: u.deb } }]; const start = (more) => x.start({ ...u.o, ...more }); await start(); return { ...x, u, again: start }; };

test("Ubuntu: password first, then Kural closes, and only when it has gone the package is installed and Kural starts again", { skip: !tools }, async (t) => {
  const x = await onUbuntu(t); put(path.join(x.home, ".config/Kural 2/CachedProfilesData/a/extensions.builtin.cache"), "old"); await x.look(); x.call("install"); await until(() => x.closed.length === 1, "asked to close"); assert.equal(x.S().state, "close");
  await new Promise((r) => setTimeout(r, 200)); assert.equal(x.u.did(), "", "nothing while Kural is open"); await x.gone(); await until(x.u.started, "Kural again", 20000); await until(() => /started/.test(x.log()), "written down");
  assert.equal(x.u.did(), `-i ${sha(x.u.deb)}\n`); assert.equal(x.u.ran(), "", "his own folders: no flags"); assert.match(x.log(), /installed 2\.0\.0-beta\.1\n.*started/s); assert.ok(!fs.existsSync(path.join(x.data, "update")), "the download is cleared away"); assert.ok(!fs.existsSync(path.join(x.home, ".config/Kural 2/CachedProfilesData/a/extensions.builtin.cache")));
  await x.again({ version: NEW }); assert.equal(x.S().state, "", "it worked: nothing to say");
});
test("Ubuntu: he stays (unsaved text, a chat at work): nothing is installed, and the next click goes on without fetching again", { skip: !tools }, async (t) => {
  const x = await onUbuntu(t); await x.look(); x.call("install"); await until(() => x.closed.length === 1, "asked"); x.host().ctx.fire("stay"); assert.equal(x.S().state, "new"); await new Promise((r) => setTimeout(r, 250)); assert.equal(x.u.did(), ""); assert.ok(!x.u.started());
  const n = x.g.asked.filter((a) => a.url.endsWith(".deb")).length; fs.writeFileSync(path.join(x.base, "locked"), ""); x.call("install"); await until(() => x.closed.length === 2, "asked again"); assert.equal(x.g.asked.filter((a) => a.url.endsWith(".deb")).length, n); await x.gone(); await until(x.u.started, "Kural"); assert.match(x.u.did(), /^-i /, "Ubuntu was busy for a moment: it waited");
});
test("Ubuntu: he closes the password window, Kural dies, or another package comes: nothing is installed", { skip: !tools }, async (t) => {
  const x = await onUbuntu(t); fs.writeFileSync(path.join(x.base, "no"), ""); await x.look(); x.call("install"); const s = await until(() => x.S().t && x.S(), "why"); assert.equal(s.state, "new"); assert.match(s.t, /password window was closed/); assert.equal(x.closed.length, 0); fs.rmSync(path.join(x.base, "no"));
  // the host ends without a word (a crash): its end of the line closes, and that is no "go"
  const r = spawnSync("/bin/sh", [x.u.o.helper, put(path.join(x.base, "k.deb"), x.u.deb), sha(x.u.deb)], { input: "", encoding: "utf8" }); assert.equal(r.status, 7); assert.equal(x.u.did(), "");
  assert.equal(spawnSync("/bin/sh", [x.u.o.helper, put(path.join(x.base, "o.deb"), "other"), sha(x.u.deb)], { input: "go\n" }).status, 5); assert.equal(x.u.did(), "");
  const y = await onUbuntu(t, "other"); await y.look(); y.call("install"); assert.match((await until(() => y.S().state === "bad" && y.S(), "refused")).t, /last check/); assert.equal(y.closed.length, 0); assert.equal(y.u.did(), "");
});
test("Ubuntu: when it fails the old Kural starts again and says so", { skip: !tools }, async (t) => {
  const x = await onUbuntu(t); fs.writeFileSync(path.join(x.base, "refuse"), ""); await x.look(); x.call("install"); await until(() => x.closed.length, "asked"); await x.gone(); await until(x.u.started, "Kural again");
  await x.again(); assert.equal(x.S().state, "bad"); assert.match(x.S().t, /Kural 2\.0\.0-beta\.1 was not installed: dpkg: error processing archive.*Kural 2\.0\.0-alpha\.5 goes on as before/); await x.gone(); await x.again(); assert.equal(x.S().state, "new", "said once, and offered again"); assert.equal(x.S().t, undefined);
});
test("Ubuntu: a Kural that still runs keeps its files; root's part can only be Kural's own", { skip: !tools }, async (t) => {
  const real = read(path.join(__dirname, "../install-deb.sh")), at = (s) => { const i = real.indexOf(s); assert.ok(i >= 0, s); return i; }; assert.ok(at('"$(id -u)" = 0') < at("cp -- ") && at("cp -- ") < at('[ "$got" = "$2" ]') && at('[ "$got" = "$2" ]') < at("= kural ]") && at("= kural ]") < at("read -r go") && at("while runs") < at("dpkg -i"));
  const place = (o) => steps.place({ platform: "linux", arch: "x64", ...o }); assert.equal(place({}).can, false, "made from the source"); assert.equal(place({ here: path.join(__dirname, ".."), root: path.join(__dirname, "../../..") }).can, process.getuid() === 0, "a file he could change himself gets no administrator rights");
});

// ---------- Mac and Windows, from here
const app = (dir, v) => { for (const f of ["MacOS/Kural", "Frameworks/Electron Framework.framework/Electron Framework", "Frameworks/Electron Framework.framework/Versions/Current/Electron Framework", ...["", " (GPU)", " (Renderer)", " (Plugin)"].map((s) => `Frameworks/Kural Helper${s}.app/Contents/MacOS/Kural Helper${s}`)]) put(path.join(dir, "Contents", f), v, 0o755); return dir; };
async function onMac(t, whole = true, folder = "Applications") {
  const x = await setup(t); await x.gone(); const apps = path.join(x.base, folder), bin = path.join(x.base, "bin"), now = app(path.join(apps, "Kural.app"), "old"), next = app(path.join(x.base, "next/Kural.app"), "new"), opened = path.join(x.base, "opened.txt"); if (!whole) fs.rmSync(path.join(next, "Contents/Frameworks/Kural Helper (GPU).app"), { recursive: true });
  put(path.join(bin, "ditto"), `#!/bin/sh\nif [ "$1" = -x ]; then cp -a '${next}' "$4/"; else cp -a "$1" "$2"; fi\n`, 0o755); put(path.join(bin, "open"), `#!/bin/sh\nprintf '%s\\n' "$@" > '${opened}.new'; mv '${opened}.new' '${opened}'\n`, 0o755); put(path.join(bin, "pgrep"), "#!/bin/sh\nexit 1\n", 0o755);
  const o = { platform: "darwin", arch: "arm64", execPath: path.join(now, "Contents/Frameworks/Kural Helper.app/Contents/MacOS/Kural Helper"), env: { PATH: `${bin}:${process.env.PATH}` } }; await x.start(o); return { ...x, now, o, opened: () => read(opened), is: () => read(path.join(now, "Contents/MacOS/Kural")) };
}
test("Mac: the new app takes the old one's place after Kural has gone, and opens", { skip: process.platform === "win32" }, async (t) => {
  const x = await onMac(t); await x.look(); assert.equal(x.S().can, true); x.call("install"); await until(() => x.closed.length, "asked"); assert.equal(x.is(), "old"); x.host().ctx.fire("stay"); await x.gone(); await new Promise((r) => setTimeout(r, 200)); assert.equal(x.is(), "old", "he stayed, and closed it later: nothing happens");
  await x.start(x.o); await x.look(); x.call("install"); await until(() => x.closed.length === 2, "asked"); await x.gone(); await until(x.opened, "open"); assert.equal(x.is(), "new"); assert.match(x.opened(), /^-n\n.*Kural\.app\n--args\n--user-data-dir=.*Kural 2\n$/, "another data folder stays his"); assert.deepEqual(fs.readdirSync(path.dirname(x.now)), ["Kural.app"]);
});
test("Mac: no room for the last step is said while Kural is open, and a disk that fills up later doesn't stop it", { skip: process.platform === "win32" }, async (t) => {
  const x = await onMac(t), write = fs.writeFileSync, full = (which) => { fs.writeFileSync = (f, ...a) => { if (which.test(String(f))) throw Object.assign(new Error("ENOSPC: no space left on device, write"), { code: "ENOSPC" }); return write(f, ...a); }; }; t.after(() => { fs.writeFileSync = write; }); await x.look();
  full(/install\.sh$/); x.call("install"); await until(() => x.S().state === "bad" && !x.closed.length, "he reads it"); fs.writeFileSync = write; await x.look(); x.call("install"); await until(() => x.closed.length, "asked"); full(/./); try { await x.gone(); } finally { fs.writeFileSync = write; } await until(x.opened, "open"); assert.equal(x.is(), "new");
});
test("Mac: a new app that isn't whole leaves the old one, and he reads it", { skip: process.platform === "win32" }, async (t) => {
  const x = await onMac(t, false); await x.look(); x.call("install"); await until(() => x.closed.length, "asked"); await x.gone(); await until(x.opened, "open"); assert.equal(x.is(), "old"); await x.start(x.o); assert.match(x.S().t, /was not installed: .*Helper \(GPU\)\.app is missing.*Kural 2\.0\.0-alpha\.5 goes on/, "the reason, not only that it failed");
});
test("Mac: another Kural that is still open is never stopped: nothing is installed, and he reads why. A helper that hangs is stopped", { skip: process.platform !== "linux" }, async (t) => {
  for (const [what, prog, is] of [["another Kural", "MacOS/Kural", "old"], ["a helper", "Frameworks/Kural Helper.app/Contents/MacOS/Kural Helper", "new"]]) {
    const x = await onMac(t, true, "Apps (my+own)"); await x.gone(); for (const n of ["pgrep", "pkill"]) fs.rmSync(path.join(x.base, "bin", n), { force: true });      // the real ones
    const exe = path.join(x.now, "Contents", prog); put(exe, "#!/bin/sh\nread x\n", 0o755); const p = spawn(exe, [], { stdio: ["pipe", "ignore", "ignore"] }), end = new Promise((r) => p.once("exit", r)); let ended = false; end.then(() => { ended = true; }); t.after(() => p.kill());
    await x.start({ ...x.o, ticks: 3 }); await x.look(); x.call("install"); await until(() => x.closed.length, "asked"); await x.gone(); await until(x.opened, "open", 9000); assert.equal(ended, is === "new", what);
    if (is === "new") assert.equal(x.is(), "new"); else { await x.start(x.o); assert.match(x.S().t, /was not installed: another Kural is still open/); }
    p.kill(); await end;
  }
});
test("Kural 2 accepts key #1 alone: what key #0 signed is refused, 1.x takes both", () => {
  const { RELEASE_PUBLIC_KEYS: ours } = require("../release-keys"), { RELEASE_PUBLIC_KEYS: old } = require("../../../../extension/lib/release-keys"); assert.equal(old.length, 2); assert.deepEqual(ours, [old[1]]);
});
test("where Kural can't replace itself it says why, and offers only the page", async (t) => {
  const mac = (execPath) => steps.place({ platform: "darwin", execPath }); assert.equal(mac("/usr/local/bin/node").installed, false); assert.match(mac("/private/var/folders/x/AppTranslocation/y/d/Kural.app/Contents/MacOS/Kural").t, /Move Kural into Applications/); assert.match(mac("/none/Kural.app/Contents/MacOS/Kural").t, /may not change \/none/);
  assert.equal(steps.place({ platform: "win32", execPath: "C:\\node.exe" }).can, false); const x = await setup(t, { place: { installed: true, can: false, t: "Kural may not." } }); const s = await x.look(); assert.equal(s.state, "new"); assert.equal(s.can, false); assert.equal(s.t, "Kural may not."); x.call("install"); await new Promise((r) => setTimeout(r, 50)); assert.equal(x.closed.length, 0);
});
test("Windows: the setup runs silently after Kural has gone, from a script that knows letters like ö", async (t) => {
  const ran = [], execPath = "C:\\Users\\Zoë\\AppData\\Local\\Programs\\Kural\\Kural.exe", x = await setup(t, { platform: "win32", execPath, start: (...a) => { ran.push([...a, read(/-File "([^"]+)""$/.exec(a[1].at(-1))[1])]); return {}; } });
  await x.look(); assert.equal(x.S().can, true); x.call("install"); await until(() => x.closed.length, "asked"); assert.equal(ran.length, 0); await x.gone(); assert.equal(ran.length, 1); const [prog, , o, text] = ran[0]; assert.match(prog, /cmd\.exe$/i); assert.match(ran[0][1].at(-1), /^"start "" \/min powershell\.exe /, "PowerShell needs a console of its own"); assert.equal(o.windowsVerbatimArguments, true); assert.equal(o.detached, true); assert.equal(o.cwd, x.data, "not in Kural's folder: the setup renames it");
  assert.ok(text.startsWith("\uFEFF")); const at = (s) => { const i = text.indexOf(s); assert.ok(i >= 0, s); return i; }; assert.ok(at("Wait-Process -Id 999999") < at("StartsWith('C:\\Users\\Zoë\\AppData\\Local\\Programs\\Kural\\'") && at("StartsWith(") < at(EXE) && at("-ArgumentList '/S'") < at(`Start-Process -FilePath '${execPath}'`)); assert.ok(at("--user-data-dir=")); assert.ok(at("MainWindowHandle") < at("Stop-Process") && at("-not $open") < at("Stop-Process") && at("if ($open) { Log") < at(EXE), "a Kural with a window is not stopped");
  await x.start({ platform: "win32", execPath }); assert.match(x.S().t, /was not installed\. Kural/, "the script never ran: he reads it");
});
test("Windows: a script started like this really runs, from a folder with a space and an ö", { skip: process.platform !== "win32" && "needs PowerShell" }, async (t) => {
  const top = fs.mkdtempSync(path.join(os.tmpdir(), "kural-steps-")), dir = path.join(top, "Jörg M", "update"), out = path.join(dir, "ran.txt"); fs.mkdirSync(dir, { recursive: true }); t.after(() => fs.rmSync(top, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 }));
  steps.run({ name: "install", dir, text: `\uFEFFSet-Content -Encoding UTF8 -LiteralPath '${out}' -Value 'ö ran'\r\n` }); await until(() => fs.existsSync(out) && /ö ran/.test(read(out)), "the script");
});
test("another Kural from the same place is seen, its own parts are not", { skip: process.platform !== "linux" }, (t) => {
  const proc = fs.mkdtempSync(path.join(os.tmpdir(), "kural-proc-")); t.after(() => fs.rmSync(proc, { recursive: true, force: true })); const p = (id, up, exe, ...args) => { fs.mkdirSync(path.join(proc, `${id}`)); fs.symlinkSync(exe, path.join(proc, `${id}/exe`)); fs.writeFileSync(path.join(proc, `${id}/stat`), `${id} (a) b) S ${up} 1 1`); fs.writeFileSync(path.join(proc, `${id}/cmdline`), [exe, ...args, ""].join("\0")); }, K = "/usr/share/kural/kural-2";
  p(10, 1, K); p(11, 10, K, "--type=zygote"); p(12, 11, K, "--type=utility"); p(13, 12, "/usr/bin/node"); p(14, 1, K, "/usr/share/kural/x/relay.js"); p(15, 1, "/usr/share/kural/chrome_crashpad_handler"); const find = () => steps.another("/usr/share/kural/", proc, 12);
  assert.equal(find(), ""); p(20, 1, K, "--user-data-dir=/x"); p(21, 20, K, "--type=utility"); assert.equal(find(), "20");
});
