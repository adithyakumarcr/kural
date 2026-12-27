// host.log: what the host did, for finding faults. Never the words of a chat. Two files of 2 MB at most.
const fs = require("fs"), path = require("path");
function logFile(file, { max = 2 << 20, echo = false } = {}) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 }); let size = 0; try { size = fs.statSync(file).size; } catch { /* a new file */ }
  return (text) => {
    const l = `${new Date().toISOString()} ${String(text).slice(0, 4000)}\n`; if (echo) process.stderr.write(l);
    try { if (size > max) { fs.renameSync(file, file + ".old"); size = 0; } fs.appendFileSync(file, l, { mode: 0o600 }); size += Buffer.byteLength(l); } catch { /* a full disk must not stop the host */ }
  };
}
module.exports = { logFile };
