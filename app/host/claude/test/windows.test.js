// The policy as it is on Windows (./windows.js): Git Bash's paths, and nothing that watches connections.
const test = require("node:test"), assert = require("node:assert/strict"), { fs } = require("./windows"), { decide } = require("../policy/permission-policy"), { changesMain } = require("../policy/main");
const T = "C:\\Users\\Jo Bär\\cell", web = `${T}\\web`, robot = `${T}\\robot`, G = "/c/Users/Jo Bär/cell"; for (const d of [web, robot]) { fs.mkdirSync(`${d}\\.git`, { recursive: true }); fs.writeFileSync(`${d}\\.git\\HEAD`, "ref: refs/heads/main\n"); fs.writeFileSync(`${d}\\a.txt`, "x\n"); }
const v = (command, more = {}) => decide({ tool: "Bash", input: { command, cwd: web }, mode: "auto", plain: true, watched: false, repos: [{ dir: web, access: "edit", id: "web" }, { dir: robot, access: "context", id: "robot" }], cwd: web, writeRoots: [web, robot], readRoots: [web, robot], privateFolders: false, ...more });
test("a device at COM3, in any case", () => { for (const c of ["echo G0 > com3", "mode Com3:"]) assert.ok(v(c).remote, c); });
test("Git Bash's paths are the same folders: a locked repository and main hold", () => {
  for (const g of [G, "C:/Users/Jo Bär/cell", "/C/users/jo bär/CELL", "~/cell"]) { const q = (s) => (g[0] === "~" ? `${g}${s}` : `"${g}${s}"`);
    for (const mode of ["auto", "agent"]) for (const c of [`echo hi > ${q("/robot/a.txt")}`, `cd ${q("/robot")} && npm install`, `sed -i s/x/y/ ${q("/robot/a.txt")}`, `rm -rf ${q("/robot")}`]) assert.equal(v(c, { mode }).access, "context", `${mode}: ${c}`);
    assert.match(changesMain(`git -C ${q("/web")} commit -am x`, web), /changes main/); assert.match(changesMain(`cd ${q("/web")} && git commit -am x`, web), /changes main/); assert.ok(v(`cat ${q("/web/a.txt")}`, { mode: "plan" }).allow, g); }
  assert.equal(v("rm -rf /c/users/JO\\ BÄR/cell/ROBOT", { cwd: G + "/web", input: { command: "touch ../robot/x", cwd: `${G}/web` } }).access, "context");
});
test("PowerShell is refused in every mode: Kural reads bash", () => { for (const mode of ["auto", "agent", "plan"]) assert.ok(v("", { mode, tool: "PowerShell", input: { command: "Set-Content ..\\robot\\a.txt hi" } }).deny); });
test("Auto asks as Agent does: only Git Bash meets the guard. A program it can't see through needs the held key", () => {
  fs.writeFileSync(`${web}\\move.exe`, "MZ\x90"); assert.ok(v("npm run deploy").ask); assert.ok(v("npm run deploy", { allowAll: ["command"] }).allow); assert.ok(v("git status").allow); assert.ok(decide({ tool: "Edit", input: { file_path: `${web}\\a.txt` }, mode: "auto", plain: true, cwd: web, writeRoots: [web], readRoots: [web], repos: [], privateFolders: false }).allow);
  for (const c of ["./move.exe 10.0.0.9", "./move", "cmd /c robotctl.exe start", "cmd //c move.exe", "start robotctl.exe", "powershell -File .\\\\go.ps1"]) assert.ok(v(c, { allowAll: ["command"] }).remote, c); for (const c of ["cmd /c dir", "npm test"]) assert.ok(!v(c, { allowAll: ["command"] }).remote, c);
});
test("reading commands of an ordinary day run without a question, also with his folder in front and in each way to write it, and in Plan", () => {
  fs.mkdirSync(`${web}\\src`, { recursive: true }); fs.writeFileSync(`${web}\\src\\a.js`, "1\n"); const W = web, F = web.replaceAll("\\", "/"), day = ["git status", "git status 2>&1", "git log --oneline -5", "git branch -a", "ls -la", "dir", "dir src", "type node", "type -a python", "where python", "where git npm", "which node", "cat a.txt", "head -5 a.txt", "rg -n x src", "grep -rn x . | head -5", "find . -name '*.js'", "ls 2>/dev/null", "cat src/a.js | grep 1"];
  for (const mode of ["agent", "auto", "plan"]) { for (const c of [...day, ...[W, F, `${G}/web`].flatMap((d) => [`cd "${d}" && git status`, `git -C "${d}" status`, `cat "${d}/a.txt"`, `ls "${d}/src"`, `rg x "${d}/src"`])]) assert.ok(v(c, { mode }).allow, `${mode}: ${c}`); for (const c of ["dir /c/Users", "dir ~", "where /R C:/Users id_rsa", "where C:/Users:*.key", "type node > a.txt"]) assert.ok(!v(c, { mode }).allow, `${mode}: ${c}`); }
  fs.writeFileSync(`${web}\\go.sh`, "ssh cell-robot.invalid reboot\n"); for (const c of [`"${W}\\go.sh"`, `bash "${F}/go.sh"`, `"${G}/web/go.sh"`, "./go.sh"]) assert.ok(v(c, { allowAll: ["command"] }).remote, c);
});
test("output that goes nowhere is no change outside the project", () => { for (const c of ["npm test > /dev/null 2>&1", "npm test 2>/dev/null", "npm test > nul"]) assert.ok(v(c, { allowAll: ["command"] }).allow, `${c}: ${v(c, { allowAll: ["command"] }).risky?.why}`); assert.ok(v("echo x > /c/dev/x", { allowAll: ["command"] }).ask); });
test("everyday programs get no robot card: pip's launchers, make of MSYS2 or scoop, $PWD in rsync; his own program in PATH does", () => {
  const H = "C:\\Users\\Jo Bär", put = (f) => { fs.mkdirSync(f.replace(/\\[^\\]*$/, ""), { recursive: true }); fs.writeFileSync(f, "MZ\x90"); }, was = process.env.PATH, far = (c) => v(c, { allowAll: ["command"] }).remote; try {
    for (const d of ["C:\\Python312", `${H}\\venvs\\cell`]) { put(`${d}\\python.exe`); put(`${d}\\Scripts\\pytest.exe`); } const roam = `${H}\\AppData\\Roaming\\Python\\Python312\\Scripts`; put(`${roam}\\ruff.exe`); put("C:\\msys64\\usr\\bin\\strings.exe"); put("C:\\msys64\\home\\jo\\cell\\weld.exe"); put(`${H}\\scoop\\shims\\jo.exe`); put(`${H}\\AppData\\Local\\Volta\\bin\\npm.exe`); put(`${H}\\tools\\Scripts\\mine.exe`); put(`${H}\\tools\\bin\\own.exe`);
    process.env.PATH = ["C:\\Python312\\Scripts", roam, "C:\\msys64\\usr\\bin", `${H}\\scoop\\shims`, `${H}\\AppData\\Local\\Volta\\bin`, `${H}\\tools\\Scripts`].join(";");
    const launcher = (d, n = "__main__.py") => { put(`${d}\\black.exe`); fs.appendFileSync(`${d}\\black.exe`, Buffer.from(`#!C:\\pipx\\python.exe\r\nPK\x01\x02${"\0".repeat(42)}${n}PK\x05\x06${"\0".repeat(18)}`, "latin1")); }; launcher(`${H}\\.local\\bin`); launcher(`${H}\\tools\\zip`, "robot.bin"); process.env.PATH += `;${H}\\.local\\bin`;
    assert.ok(!far("black ."), "pipx copies such a launcher into a folder of its own"); assert.ok(far(`"${H.replaceAll("\\", "/")}/tools/zip/black.exe" .`), "any other program with something packed behind it is one of his");
    for (const c of ["pytest -q", "npm test", "ruff check .", "strings a.txt", "jo a=1", 'rsync -av "$PWD/src/" /tmp/out/', 'cp a.txt "$PWD/b.txt"', '"$HOME/.cargo/bin/cargo" test']) assert.ok(!far(c), `${c}: ${v(c).risky?.why}`);
    for (const c of ["/c/msys64/home/jo/cell/weld.exe start", "mine 10.0.0.9", "PATH=.:$PATH move", 'PATH="$HOME/tools/bin:$PATH" own', 'export PATH="$HOME/tools/bin:$PATH"; own go']) assert.ok(far(c), c);
  } finally { process.env.PATH = was; }
});
test("a folder given to a container is read for its card, also as C:\\\\… and with $(pwd)", () => {
  fs.writeFileSync(`${web}\\go.py`, "HOST = '10.0.0.9'\n"); for (const m of ['"$(pwd)"', '"$PWD"', '"C:/Users/Jo Bär/cell/web"', `"${G}/web"`]) { const x = v(`docker run --rm -v ${m}:/app img python3 /app/go.py`); assert.ok(x.remote, m); assert.deepEqual(x.to.l, ["10.0.0.9"], m); }
  fs.writeFileSync(`${web}\\compose.yml`, "services:\n  a:\n    image: x\n    volumes:\n      - ${PWD}/:/app\n    command: python3 go.py\n"); assert.deepEqual(v("docker compose up").to.l, ["10.0.0.9"], "his folder's name has a space");
});
test("rm in Git Bash's own form: inside the project it is inside", () => { assert.ok(!/outside/.test(v(`rm -rf "${G}/web/dist"`).risky?.why || "")); assert.match(v(`rm -rf "${G}/other"`).risky.why, /outside the project/); });
test("a long text of the same words is looked at once, not a thousand times", () => {
  const was = fs.realpathSync, t = "a=".repeat(4000); let n = 0; const count = (f) => (...a) => { n++; return f(...a); }; fs.realpathSync = Object.assign(count(was), { native: count(was.native) }); try { v(`curl -d "${t}" http://localhost:4010/`); } finally { fs.realpathSync = was; } assert.ok(n && n < 300, `${n} looks at the disk`);
});
test("git is started by its whole path: a repository can't bring one, and one installed meanwhile is found", () => {
  const { gitExe } = require("../find"), env = { ProgramFiles: "C:\\Program Files", LOCALAPPDATA: "C:\\U\\Local" }, at = (l, PATH) => gitExe({ win: true, env: { ...env, Path: PATH }, is: (f) => l.includes(f) });
  assert.equal(at(["D:\\Git\\cmd\\git.exe", ".\\git.exe", "git.exe"], ".;;D:\\Git\\cmd"), "D:\\Git\\cmd\\git.exe"); assert.equal(at(["C:\\Program Files\\Git\\cmd\\git.exe"], "C:\\Windows"), "C:\\Program Files\\Git\\cmd\\git.exe"); assert.match(at([], ""), /^C:\\.*git\.exe$/); assert.equal(gitExe({ win: false }), "git");
});
test("codex from npm is found by its script: a .cmd can't be started as a program", () => {
  const { find } = require("../../ai/run"), was = [process.env.PATH, process.env.APPDATA], js = "C:\\npm\\node_modules\\@openai\\codex\\bin\\codex.js"; try { process.env.PATH = "C:\\Windows"; process.env.APPDATA = "C:\\none"; assert.equal(find("codex"), ""); fs.mkdirSync("C:\\npm\\node_modules\\@openai\\codex\\bin", { recursive: true }); fs.writeFileSync(js, ""); fs.writeFileSync("C:\\npm\\codex.cmd", ""); process.env.PATH = "C:\\Windows;C:\\npm"; assert.equal(find("codex"), js); } finally { process.env.PATH = was[0]; if (was[1] === undefined) delete process.env.APPDATA; else process.env.APPDATA = was[1]; }
});
test("taskkill that isn't there or refuses: the program itself is ended", () => { const { killTree } = require("../killtree"); let n = 0; for (const e of [new Error("ENOENT"), null]) killTree({ pid: 4711, kill: () => n++ }, { win: true, taskkill: (p, a, o, f) => f(e) }); assert.equal(n, 1); });
