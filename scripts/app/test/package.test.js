// package.py with made-up builds of VS Code in the real shapes of the three systems: the names each system looks for must fit
// together, or the program doesn't start (Mac), has no way in (Windows), or 1.x's updater doesn't know it.
const assert = require("node:assert"), { test } = require("node:test"), fs = require("fs"), os = require("os"), path = require("path"), { execFileSync, spawnSync } = require("child_process");
const ROOT = path.join(__dirname, "../../.."), skip = process.platform === "win32" && "needs links";
const T = fs.mkdtempSync(path.join(os.tmpdir(), "k2-pack-")); process.on("exit", () => fs.rmSync(T, { recursive: true, force: true }));
const put = (dir, files) => { for (const [f, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), typeof text === "string" ? text : JSON.stringify(text)); } };
const read = (...p) => fs.readFileSync(path.join(...p), "utf8"), there = (...p) => fs.existsSync(path.join(...p));

/** The repository, with a made-up page instead of a built one. */
const root = path.join(T, "root");
function repository() {
  if (there(root)) return; fs.mkdirSync(path.join(root, "app/ui"), { recursive: true }); fs.mkdirSync(path.join(root, "extension/media"), { recursive: true });
  for (const f of ["bridge", "patches", "assets", "vendor", "scripts", "LICENSE", "THIRD_PARTY_NOTICES.md", "app/package.json", "app/frame", "app/host", "app/protocol", "app/ui/src", "extension/media/codicons"]) fs.symlinkSync(path.join(ROOT, f), path.join(root, f));
  put(root, { "app/ui/dist/index.html": "<p>page</p>" });
  for (const n of Object.keys(JSON.parse(read(root, "app/package.json")).dependencies)) put(root, { [`app/node_modules/${n}/LICENSE`]: `licence of ${n}` });
}
/** VS Code's own words (modelService.ts, minified): what changed on disk comes into an editor as one piece. */
const VSCODE_TAKES = 'class j{constructor(a,b,c,d){Object.assign(this,{startLineNumber:a,startColumn:b,endLineNumber:c,endColumn:d})}}const _r={replaceMove:(r,t)=>({range:r,text:t,forceMoveMarkers:!0})};class P1{static _commonPrefix(e,t,i,n,r,a){let c=Math.min(t,r),l=0;for(let u=0;u<c&&e.getLineContent(i+u)===n.getLineContent(a+u);u++)l++;return l}static _commonSuffix(e,t,i,n,r,a){let c=Math.min(t,r),l=0;for(let u=0;u<c&&e.getLineContent(i+t-u)===n.getLineContent(a+r-u);u++)l++;return l}static _computeEdits(e,t){let i=e.getLineCount(),n=t.getLineCount(),r=this._commonPrefix(e,i,1,t,n,1);if(i===n&&r===i)return[];let a=this._commonSuffix(e,i-r,r,t,n-r,r),c,l;return a>0?(c=new j(r+1,1,i-a+1,1),l=new j(r+1,1,n-a+1,1)):r>0?(c=new j(r,e.getLineMaxColumn(r),i,e.getLineMaxColumn(i)),l=new j(r,1+t.getLineLength(r),n,1+t.getLineLength(n))):(c=new j(1,1,i,e.getLineMaxColumn(i)),l=new j(1,1,n,1+t.getLineLength(n))),[_r.replaceMove(c,t.getValueInRange(l,0))]}}';
/** And how it closes (the tracker of its safety copies, and one editor's tab), as far as Kural changes it. */
const VSCODE_CLOSES = 'class T1{constructor(o){Object.assign(this,o)}scheduleBackup(e){this.suspended||this.copies.add(e)}discardBackup(e){this.suspended||this.copies.delete(e)}async onFinalBeforeShutdown(e){this.suspended=!0;try{let i=this.workingCopyService.modifiedWorkingCopies;return i.length?await this.confirmBeforeShutdown(i):await this.noVeto([])}finally{this.suspended=!1}}async confirmBeforeShutdown(e){let t=await this.fileDialogService.showSaveConfirm(e.map(i=>i.name));if(t===0){let i=this.workingCopyService.modifiedWorkingCopies.length;await this.saveAll(e);return i-this.workingCopyService.modifiedWorkingCopies.length<e.length?!0:this.noVeto(e)}return!0}async noVeto(e){for(let t of e)this.copies.delete(t);return!1}}'
  + 'class G1{constructor(o){Object.assign(this,o)}async doHandleCloseConfirmation(e,t){if(this.answer===2)return!0;await e.save();return e.isDirty()}}';
/** What VS Code's build writes into resources/app, as far as package.py reads it. */
const WB = 'var a=1;R.registerCommand("_workbench.colorizeTextMateTokens",async(e,t)=>{let i=e.get(TF),r=t?(await i.files.resolve(t)):0});R.registerCommand("_workbench.changes",async(e)=>({resource:U.revive(e)}));'
  + 'XE=mk("explorerService"),CS=mk("commandService");class S{onSaveError(e,t,i){let r=e,n=t.resource,o=1;t.lastResolvedFileStat;globalThis.own=(globalThis.own||0)+1}};q={_reason:"openFileHandler",extraFileResources:this.instantiationService.invokeFunction(gg),x:1};' + VSCODE_TAKES + VSCODE_CLOSES + 'export{a as main};';
const inside = {
  "product.json": { nameShort: "VSCodium", nameLong: "VSCodium", applicationName: "codium", dataFolderName: ".vscode-oss", updateUrl: "https://x", win32AppUserModelId: "VSCodium.VSCodium", checksums: { "vs/workbench/workbench.desktop.main.js": "old" } },
  "package.json": { name: "VSCodium", version: "1.140.0" }, "out/nls.messages.json": ["Welcome to VSCodium", "https://vscodium.com/VSCodium"], "out/main.js": 'p={applicationName:"codium",nameShort:"VSCodium"}',
  "out/vs/workbench/workbench.desktop.main.js": WB, "out/vs/workbench/workbench.desktop.main.css": "a{}", "out/media/code-icon.svg": "<svg/>", "node_modules/shell-quote/package.json": { name: "shell-quote", version: "1.10.0" }, "extensions/git/package.nls.json": { d: "VSCodium does" },
};
const run = (out) => { repository(); const r = spawnSync("python3", ["-I", path.join(ROOT, "scripts/app/package.py"), root, out], { encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); };
const same = (app) => {
  const p = JSON.parse(read(app, "product.json")), v = JSON.parse(read(ROOT, "app/package.json")).version;
  // the data's names: from these comes the folder in ~/Library/Application Support, %APPDATA% and ~/.config, and it isn't 1.x's
  assert.deepEqual([p.nameShort, p.applicationName, p.dataFolderName, p.kural.version, p.updateUrl], ["Kural 2", "kural-2", ".kural-2", v, undefined]);
  assert.match(p.checksums["vs/workbench/workbench.desktop.main.js"], /^[\w+/]{43}$/); assert.match(read(app, "out/main.js"), /applicationName:"kural-2"/);
  for (const f of ["kural/app/frame/main.js", "kural/app/host/main.js", "kural/app/ui/dist/index.html", "kural/LICENSE", "extensions/kural-bridge/package.json"]) assert(there(app, f), f);
  assert(!there(app, "kural/app/host/claude/test"));
  for (const f of ["browser", "plugins", "skills", "roles", "rules", "shortcuts"].map((n) => `host/${n}/index.js`).concat("frame/page/index.js", "frame/design-page.js", "host/voice/helper/kural_voice/__main__.py", "host/voice/helper/requirements.lock")) assert(there(app, "kural/app", f), f);
  // whatever a packed file asks for is packed as well: something new in a folder that is left out ("test", "standin") would only be missed in the finished program
  let asked = 0; for (const d of ["frame", "host", "protocol"]) for (const f of fs.readdirSync(path.join(app, "kural/app", d), { recursive: true })) { if (!/\.m?js$/.test(f)) continue; const p = path.join(app, "kural/app", d, f);
    for (const [, r] of read(p).matchAll(/(?:\brequire\(|\bfrom |\bimport\()"(\.\.?\/[^"]+)"/g)) { if (r.includes("/test/")) continue; /* only when a test asks (KURAL_TEST_...) */ asked++; assert(["", ".js", ".mjs", ".json", "/index.js"].some((e) => fs.statSync(path.join(path.dirname(p), r + e), { throwIfNoEntry: false })?.isFile()), `${d}/${f} asks for ${r}`); } }
  assert(asked > 200, `only ${asked}`);
  assert.equal(read(app, "kural/licenses/vue.txt"), "licence of vue"); for (const f of ["fira-code", "codicons-icons", "codicons-code"]) assert(there(app, `kural/licenses/${f}.txt`), f); assert.equal(JSON.parse(read(app, "node_modules/shell-quote/package.json")).version, "1.11.0");
};

test("Linux: the program and the command are kural-2", { skip }, () => {
  const out = path.join(T, "linux"); put(out, Object.fromEntries(Object.entries(inside).map(([f, t]) => [`resources/app/${f}`, t])));
  put(out, { codium: "x", "bin/codium": '#!/usr/bin/env sh\nELECTRON="$P/codium" # VSCodium\necho "args $@"\n', "resources/app/resources/linux/code.png": "old" }); run(out); same(path.join(out, "resources/app"));
  assert(there(out, "kural-2") && !there(out, "codium")); assert.match(read(out, "bin/kural-2"), /^#!.*\n.*\nELECTRON="\$P\/kural-2" # Kural 2\n/);
  const v = JSON.parse(read(ROOT, "app/package.json")).version, says = (...a) => execFileSync("sh", [path.join(out, "bin/kural-2"), ...a], { encoding: "utf8" }); for (const a of ["--version", "-v", "--help", "-h"]) assert.equal(says(a), `Kural ${v}\nargs ${a}\n`); assert.equal(says("a b", "--version"), "args a b --version\n"); assert.equal(says(), "args \n"); assert(fs.statSync(path.join(out, "bin/kural-2")).mode & 0o100);
});

test("Mac: Kural.app as 1.x's updater demands it, with four helpers Electron finds", { skip }, () => {
  const out = path.join(T, "mac", "Kural.app"), C = path.join(out, "Contents"), plist = (d) => execFileSync("python3", ["-I", "-c", "import plistlib,json,sys;sys.stdout.buffer.write(plistlib.dumps(json.loads(sys.argv[1])))", JSON.stringify(d)], { encoding: "utf8" });
  const back = (...p) => JSON.parse(execFileSync("python3", ["-I", "-c", "import plistlib,json,sys;print(json.dumps(plistlib.load(open(sys.argv[1],'rb'))))", path.join(...p)], { encoding: "utf8" }));
  put(C, { ...Object.fromEntries(Object.entries(inside).map(([f, t]) => [`Resources/app/${f}`, t])), "MacOS/VSCodium": "x", "Resources/VSCodium.icns": "old", "Resources/app/bin/codium": '#!/usr/bin/env bash\nwhich codium\nELECTRON="$CONTENTS/MacOS/VSCodium"\n',
    "Info.plist": plist({ CFBundleName: "VSCodium", CFBundleExecutable: "VSCodium", CFBundleIdentifier: "com.vscodium", CFBundleIconFile: "VSCodium.icns", CFBundleIconName: "VSCodium", CFBundleShortVersionString: "1.140.0", NSCameraUsageDescription: "VSCodium", NSBluetoothAlwaysUsageDescription: "An application in Visual Studio Code wants to use Bluetooth.",
      CFBundleURLTypes: [{ CFBundleURLSchemes: ["vscodium"] }], CFBundleDocumentTypes: [{ CFBundleTypeName: "VSCodium document" }] }) });
  fs.mkdirSync(path.join(C, "Frameworks/Electron Framework.framework/Versions/A"), { recursive: true });
  put(C, { "Frameworks/Electron Framework.framework/Versions/A/Electron Framework": "x" });
  fs.symlinkSync("A", path.join(C, "Frameworks/Electron Framework.framework/Versions/Current")); fs.symlinkSync("Versions/Current/Electron Framework", path.join(C, "Frameworks/Electron Framework.framework/Electron Framework"));
  const kinds = ["", " (GPU)", " (Plugin)", " (Renderer)"];
  for (const k of kinds) { const h = `Frameworks/VSCodium Helper${k}.app/Contents`; put(C, { [`${h}/MacOS/VSCodium Helper${k}`]: "x", [`${h}/Info.plist`]: plist({ CFBundleName: `VSCodium Helper${k}`, CFBundleExecutable: `VSCodium Helper${k}`, CFBundleIdentifier: `com.vscodium.helper${k && `.${k.slice(2, -1)}`}` }) }); fs.chmodSync(path.join(C, h, `MacOS/VSCodium Helper${k}`), 0o755); }
  fs.chmodSync(path.join(C, "MacOS/VSCodium"), 0o755);
  run(out); same(path.join(C, "Resources/app"));
  const d = back(C, "Info.plist"), v = JSON.parse(read(ROOT, "app/package.json")).version;
  assert.deepEqual([d.CFBundleName, d.CFBundleExecutable, d.CFBundleIdentifier, d.CFBundleShortVersionString, d.CFBundleIconFile, d.CFBundleIconName, d.CFBundleURLTypes[0].CFBundleURLSchemes[0]], ["Kural", "Kural", "com.kural", v, "Kural.icns", undefined, "kural-2"]);
  assert(there(C, "MacOS/Kural") && there(C, "Resources/Kural.icns") && !there(C, "Resources/VSCodium.icns")); assert.match(d.NSMicrophoneUsageDescription, /Kural/); assert(!/VSCodium|Visual Studio/.test(JSON.stringify(d)));
  for (const k of kinds) { const n = `Kural Helper${k}`, h = back(C, `Frameworks/${n}.app/Contents/Info.plist`); assert(there(C, `Frameworks/${n}.app/Contents/MacOS/${n}`), n); assert.deepEqual([h.CFBundleName, h.CFBundleExecutable], [n, n]); assert.match(h.CFBundleIdentifier, /^com\.kural\.helper/); }
  assert.match(read(C, "Resources/app/bin/kural"), /which kural-2\nELECTRON="\$CONTENTS\/MacOS\/Kural"/); assert.equal(fs.readlinkSync(path.join(C, "Resources/app/bin/kural")), "kural-2");
  // the check 1.x's updater makes before it lets the app in (the version of a file with the same text in Kural 2 too)
  const r = spawnSync("bash", ["-c", '. "$1"; kural_app_ok "$2" || { echo "$kural_why"; exit 1; }', "x", path.join(ROOT, "extension/lib/mac-swap.sh"), out], { encoding: "utf8" }); assert.equal(r.status, 0, r.stdout + r.stderr);
});

test("Windows: Kural.exe, both commands, tiles, line ends as they were", { skip }, () => {
  const out = path.join(T, "win"); put(out, Object.fromEntries(Object.entries(inside).map(([f, t]) => [`resources/app/${f}`, t])));
  put(out, { "VSCodium.exe": "MZ", "VSCodium.VisualElementsManifest.xml": '<V ShortDisplayName="VSCodium" />', "bin/codium.cmd": '@echo off\r\n"%~dp0..\\VSCodium.exe" "%~dp0..\\resources\\app\\out\\cli.js" %*\r\n',
    "bin/codium": '#!/usr/bin/env sh\nAPP_NAME="codium"\nNAME="VSCodium"\nSERVERDATAFOLDER=".vscodium-server"\nELECTRON="$VSCODE_PATH/$NAME.exe"\n', "bin/codium-tunnel.exe": "MZ", "resources/app/node-compile-cache/main/x": "old", "resources/app/resources/win32/code.ico": "old", "resources/app/resources/win32/code_70x70.png": "old" });
  run(out); same(path.join(out, "resources/app"));
  for (const f of ["Kural.exe", "Kural.VisualElementsManifest.xml", "bin/kural.cmd", "bin/kural", "bin/kural-2"]) assert(there(out, f), f);
  assert.deepEqual(fs.readdirSync(path.join(out, "bin")).sort(), ["kural", "kural-2", "kural-2.cmd", "kural.cmd"]); assert(!there(out, "resources/app/node-compile-cache"));
  const v = JSON.parse(read(ROOT, "app/package.json")).version; assert.equal(read(out, "bin/kural-2.cmd"), '@echo off\r\n' + ["-v", "--version", "-h", "--help"].map((a) => `if "%~1"=="${a}" echo Kural ${v}\r\n`).join("") + '"%~dp0..\\Kural.exe" "%~dp0..\\resources\\app\\out\\cli.js" %*\r\n');
  assert.equal(read(out, "bin/kural"), `#!/usr/bin/env sh\ncase "$1" in -v|--version|-h|--help) echo "Kural ${v}";; esac\n` + 'APP_NAME="kural-2"\nNAME="Kural"\nSERVERDATAFOLDER=".kural-2-server"\nELECTRON="$VSCODE_PATH/$NAME.exe"\n');
  assert.equal(read(out, "Kural.VisualElementsManifest.xml"), '<V ShortDisplayName="Kural" />'); assert.notEqual(read(out, "resources/app/resources/win32/code.ico"), "old");
});

test("a file that changed on disk comes into an open editor place by place: the cursor stays in its line", { skip }, () => {
  const out = path.join(T, "places"); put(out, Object.fromEntries(Object.entries(inside).map(([f, t]) => [`resources/app/${f}`, t]))); put(out, { codium: "x", "bin/codium": "#!/usr/bin/env sh\n", "resources/app/resources/linux/code.png": "old" }); run(out);
  const js = read(out, "resources/app/out/vs/workbench/workbench.desktop.main.js"), takes = new Function(`${js.slice(js.indexOf("class j{"), js.indexOf("R.registerCommand", js.indexOf("class j{")))};return P1`)();
  const model = (text) => { const nl = text.includes("\r\n") ? "\r\n" : "\n", l = text.split(nl), at = [0]; for (const x of l) at.push(at.at(-1) + x.length + nl.length); const off = (n, c) => { assert(n >= 1 && n <= l.length && c >= 1 && c <= l[n - 1].length + 1, `no such place ${n}:${c}`); assert(!/[\ud800-\udbff]/.test(l[n - 1][c - 2]), `in the middle of a letter ${n}:${c}`); return at[n - 1] + c - 1; };
    return { off, getLineCount: () => l.length, getLineContent: (n) => l[n - 1], getLineLength: (n) => l[n - 1].length, getLineMaxColumn: (n) => l[n - 1].length + 1, getValueInRange: (r) => text.slice(off(r.startLineNumber, r.startColumn), off(r.endLineNumber, r.endColumn)) }; };
  const take = (a, b) => { const m = model(a), l = takes._computeEdits(m, model(b)).map((e) => [m.off(e.range.startLineNumber, e.range.startColumn), m.off(e.range.endLineNumber, e.range.endColumn), e.text]); let t = a; for (const [s, e, x] of [...l].reverse()) t = t.slice(0, s) + x + t.slice(e); assert.equal(t, b); return l; };
  const rows = Array.from({ length: 200 }, (_, i) => `row_${i + 1} = ${i + 1}`), text = (set, nl = "\n") => rows.map((r, i) => set[i + 1] ?? r).join(nl) + nl;
  for (const nl of ["\n", "\r\n"]) assert.deepEqual(take(text({}, nl), text({ 140: "row_140 = 15", 150: "row_150 = 16" }, nl)).map(([, , t]) => t), ["5", "6"]);
  const abc = ["a", "b", "ab", "", "c", "\u{1F7E2}", "\u{1F534} a", "\u{1F634}"]; let seed = 7; const any = (n) => (seed = (seed * 48271) % 2147483647) % n;      // every kind of change, with and without a last line end
  for (let i = 0; i < 3000; i++) { const one = () => Array.from({ length: any(9) }, () => abc[any(8)]), nl = i % 2 ? "\n" : "\r\n"; take(one().join(nl), one().join(nl)); }
  const big = Array.from({ length: 100000 }, (_, i) => `line ${i}`), t0 = Date.now(); take(big.join("\n"), big.map((x, i) => (i % 99999 ? x : x + "!")).join("\n")); take(big.join("\n"), big.map((x) => x + "!").join("\n")); assert(Date.now() - t0 < 4000, `${Date.now() - t0} ms`);
});

/** The classes above as package.py leaves them, with a stand-in for the bridge: asks(command, ...). */
function closing(asks) {
  const out = path.join(T, "closes"); if (!there(out)) { put(out, Object.fromEntries(Object.entries(inside).map(([f, t]) => [`resources/app/${f}`, t]))); put(out, { codium: "x", "bin/codium": "#!/usr/bin/env sh\necho", "resources/app/resources/linux/code.png": "old" }); run(out); }
  const text = read(out, "resources/app/out/vs/workbench/workbench.desktop.main.js").replace(/export\{[^}]*\};?/, ""), i = { invokeFunction: (f) => f({ get: () => ({ executeCommand: async (...a) => asks(...a) }) }) };
  const { T1, G1, S } = new Function("R", "U", "TF", "mk", "gg", "q", `${text};return{T1,G1,S}`.replace("var a=1;", "var a=1,XE,CS;")).call({ instantiationService: { invokeFunction() {} } }, { registerCommand() {} }, {}, 0, (n) => n, 0, 0); return { T1, G1, S, i };
}
const file = (name) => ({ name, resource: `file:///${name}`, dirty: true, isModified() { return this.dirty; }, isDirty() { return this.dirty; } });

test("closing goes on by itself after a clash was answered with one of the texts, not after Cancel; one that is broken off leaves no copy of a file that is saved", { skip }, async () => {
  for (const [answer, no] of [["text", false], ["", true]]) for (const how of ["save", "stands"]) {
    const a = file("a"), b = file("b"), c = file("c"), copies = new Set([a, b]), boxes = []; let open = how === "stands";      // stands: b's question is there when he closes. c: he typed just now, its copy isn't made yet
    const { T1, i } = closing(async (n, l, saved, wait) => { assert.equal(n, "kuralBridge.clashOver"); if (!open || saved === (how === "stands")) return []; if (!wait) return [b.resource]; open = false; if (answer) b.dirty = false; return [b.resource]; });
    const all = [a, b, c], t = new T1({ copies, workingCopyService: { get modifiedWorkingCopies() { return all.filter((x) => x.dirty); } }, editorService: { instantiationService: i }, fileDialogService: { showSaveConfirm: async (l) => (boxes.push(l.join()), 0) }, saveAll: async (l) => { for (const x of l) if (x !== b) x.dirty = false; else open = true; } });
    assert.equal(await t.onFinalBeforeShutdown(2), no, `${how} ${answer}`); assert.deepEqual(boxes, how === "save" ? ["a,b,c"] : answer ? ["a,c"] : [], "no box about a file that was just saved");
    assert.deepEqual([...copies], no ? (how === "save" ? [b] : [a, b, c]) : []);
  }
});
test("text that came into another file while the question stood is never lost by the closing", { skip }, async () => {
  for (const saved of [false, true]) {      // the question stood before he closed, or came with his Save
    const a = file("a"), b = file("b"), copies = new Set([a]); b.dirty = false; let open = true;
    const { T1, i } = closing(async (n, l, of, wait) => { if (!open || of !== saved) return []; if (wait) { open = false; a.dirty = false; b.dirty = true; } return [a.resource]; });
    const t = new T1({ copies, workingCopyService: { get modifiedWorkingCopies() { return [a, b].filter((x) => x.dirty); } }, editorService: { instantiationService: i }, fileDialogService: { showSaveConfirm: async () => 0 }, saveAll: async () => {} });
    assert.equal(await t.onFinalBeforeShutdown(2), true); assert.deepEqual([...copies], [b], "and it has its safety copy");
  }
});
test("closing without the bridge, and a plain Cancel, are as always", { skip, timeout: 20000 }, async () => {
  for (const asks of [() => { throw new Error("no such command"); }, () => new Promise(() => {})]) {
    const a = file("a"), copies = new Set([a]), { T1, G1, i } = closing(asks), t = (box, saved) => new T1({ copies, workingCopyService: { get modifiedWorkingCopies() { return a.dirty ? [a] : []; } }, editorService: { instantiationService: i }, fileDialogService: { showSaveConfirm: async () => box }, saveAll: async () => { a.dirty = !saved; } });
    assert.equal(await t(2).onFinalBeforeShutdown(2), true); assert.equal(await t(0, false).onFinalBeforeShutdown(2), true); assert.deepEqual([...copies], [a]); assert.equal(await new G1({ instantiationService: i, answer: 2 }).doHandleCloseConfirmation(a), true); assert.equal(await t(0, true).onFinalBeforeShutdown(2), false); assert.equal(copies.size, 0);
  }
});
test("Ctrl+W: the tab closes once the clash is answered; a save VS Code refuses asks Kural's question, also after a crash, and VS Code's own only without the bridge", { skip }, async () => {
  for (const answer of [true, false]) { const a = Object.assign(file("a"), { save: async () => false }), { G1, i } = closing(async (n, l, saved, wait) => { assert.deepEqual([l, saved], [[a.resource], true]); if (wait && answer) a.dirty = false; return l; }); assert.equal(await new G1({ instantiationService: i }).doHandleCloseConfirmation(a), !answer); }
  const said = []; let gone = false; const { S, i } = closing(async (...a) => { if (gone) throw new Error("gone"); said.push(a); }), s = Object.assign(new S(), { instantiationService: i }), of = (etag, scheme = "file") => ({ resource: { scheme, toString: () => "file:///a" }, lastResolvedFileStat: { etag } }), refused = async (...a) => { globalThis.own = 0; s.onSaveError(...a); await new Promise((r) => setTimeout(r, 5)); return globalThis.own; };
  assert.deepEqual([await refused({}, of("kural-clash"), { reason: 1 }), await refused({ fileOperationResult: 3 }, of("x"), { reason: 1 })], [0, 0]); assert.deepEqual(said, Array(2).fill(["kuralBridge.clashSave", "file:///a", 1]));
  assert.equal(await refused({ fileOperationResult: 6 }, of("x"), {}), 1); assert.equal(await refused({ fileOperationResult: 3 }, of("x", "vscode-remote"), {}), 1); gone = true; assert.equal(await refused({ fileOperationResult: 3 }, of("x"), {}), 1);
});
