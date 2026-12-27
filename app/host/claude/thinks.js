// Claude Code says what it thinks only when started with a hidden option. An older one refuses to start with an option it does not know,
// so each program is asked once (no message goes out) and the answer is kept in a file. When in doubt: without it.
const fs = require("fs"), os = require("os"), { spawn } = require("child_process"), { cleanEnv } = require("./find"), files = require("../core/files");
const FLAG = ["--thinking-display", "summarized"];

module.exports = (file, env, patience = 4000) => {
  const asked = new Map();
  const ask = (bin) => new Promise((done) => {
    let err = "", p; try { p = spawn(bin, ["-p", "--output-format", "stream-json", "--verbose", ...FLAG], { cwd: os.tmpdir(), env: cleanEnv(env || {}), stdio: ["ignore", "pipe", "pipe"], windowsHide: true }); } catch { return done(null); }
    const t = setTimeout(() => { p.kill(); done(null); }, patience); p.stdout.on("data", (d) => (err = (err + d).slice(-4000))); p.stderr.on("data", (d) => (err = (err + d).slice(-4000)));
    p.on("error", () => { clearTimeout(t); done(null); }); p.on("close", (code) => { clearTimeout(t); done(code === null ? null : !/unknown option/i.test(err)); });
  });
  return async (bin) => {
    let key; try { const real = fs.realpathSync(bin), s = fs.statSync(real); key = `${real} ${s.size} ${s.mtimeMs}`; } catch { return false; }
    let kept = {}; try { kept = files.readJson(file) || {}; } catch { /* it can't be opened now: asked again */ } if (key in kept) return kept[key];
    if (!asked.has(key)) asked.set(key, ask(bin).then((yes) => { if (yes === null) asked.delete(key); else try { files.write(file, JSON.stringify({ [key]: yes })); } catch { /* the disk is full: known now, asked again after the next start */ } return yes === true; }));
    return asked.get(key);
  };
};
module.exports.FLAG = FLAG;
