// Kural 2: a fresh VS Code source takes VSCodium's changes and then every patch of patches/kural, for Linux, Mac and Windows, and
// scripts/app/patches.sh writes the same patches back from it. Nothing is downloaded: it needs build/vscode-src and
// build/vscodium-src of this computer (only read) and is skipped without them; GitHub's job "first" does it from the network.
// Also: fetch.sh never throws away what somebody changed in a source.
const assert = require("assert"), fs = require("fs"), os = require("os"), path = require("path");
const { spawnSync } = require("child_process");
const root = path.join(__dirname, "../../.."), src = path.join(root, "build/vscode-src"), codium = path.join(root, "build/vscodium-src");
if (!fs.existsSync(path.join(src, ".git")) || !fs.existsSync(path.join(codium, ".git"))) { console.log("skip patches-fit: no VS Code source on this computer"); process.exit(0); }

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "kural-fit-"));
const env = { ...process.env, GIT_ALLOW_PROTOCOL: "file", VSCODIUM_DIR: path.join(tmp, "codium") };
const run = (cmd, args, more = {}) => spawnSync(cmd, args, { cwd: root, encoding: "utf8", env: { ...env, ...more }, maxBuffer: 1 << 28 });
const good = (r, what) => { assert.strictEqual(r.status, 0, `${what}\n${r.stdout.slice(-1500)}\n${r.stderr.slice(-1500)}`); return r.stdout; };
let fail = 0;
const check = (name, fn) => { try { fn(); console.log("ok  ", name); } catch (e) { fail++; console.log("FAIL", name, e.message); } };
try {
  good(run("git", ["clone", "-q", "--shared", fs.realpathSync(codium), env.VSCODIUM_DIR]), "VSCodium's repository");
  const at = (o) => path.join(tmp, o), fetch = (o, ...more) => run("bash", ["scripts/vscode/fetch.sh", ...more, at(o)], { KURAL_OS: o });
  for (const o of ["linux", "osx", "windows"]) check(`a fresh source for ${o}: everything applies, and patches.sh writes the same patches back`, () => {
    good(run("git", ["clone", "-q", "--shared", "--no-checkout", fs.realpathSync(src), at(o)]), "clone");
    assert.match(good(fetch(o), "fetch.sh"), /kural patch: 0140-ask[\s\S]*Done in/);
    assert.match(good(run("bash", ["scripts/app/patches.sh", "--check"], { KURAL_VSCODE: at(o) }), "patches.sh --check"), /patches\/kural is what the source has/);
  });
  check("patches.sh refuses a change that is in no patch, and fetch.sh keeps it", () => {
    const f = path.join(at("linux"), "src/vs/base/common/uri.ts"), mine = "\n// Kural: work of an afternoon\n";
    fs.appendFileSync(f, mine);
    const p = run("bash", ["scripts/app/patches.sh"], { KURAL_VSCODE: at("linux") });
    assert.strictEqual(p.status, 1); assert.match(p.stderr, /In no patch[\s\S]*src\/vs\/base\/common\/uri\.ts/);
    fs.writeFileSync(path.join(at("linux"), ".kural-source-stamp"), "of an older fetch.sh\n");
    const r = fetch("linux"); assert.strictEqual(r.status, 1); assert.match(r.stderr, /changed by hand/);
    assert(fs.readFileSync(f, "utf8").endsWith(mine), "the change is gone");
    const ref = good(fetch("linux", "--force"), "--force").match(/refs\/kural\/before-\S+/)[0];
    assert(!fs.readFileSync(f, "utf8").endsWith(mine));
    assert(good(run("git", ["-C", at("linux"), "show", `${ref}:src/vs/base/common/uri.ts`]), "the kept state").endsWith(mine));
  });
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
process.exit(fail ? 1 : 0);
