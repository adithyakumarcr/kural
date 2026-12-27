// The line to the Kural host: a private socket, one JSON object {name, args} per line. It comes back by itself.
const net = require("net"), fs = require("fs"), path = require("path");

/** <user data>/User/globalStorage/<id> (or a profile's) -> <user data>/kural/bridge.json */
function infoFile(globalStorage) {
  let dir = globalStorage;
  for (let i = 0; i < 6; i++) { dir = path.dirname(dir); const f = path.join(dir, "kural", "bridge.json"); if (fs.existsSync(f)) return f; }
  return path.join(globalStorage, "..", "..", "..", "kural", "bridge.json");
}
/** "p-…" from <data>/workspaces/p-…/<name>.code-workspace, else "". */
function projectOf(workspaceFile) {
  if (!workspaceFile || !workspaceFile.endsWith(".code-workspace") || path.basename(path.dirname(path.dirname(workspaceFile))) !== "workspaces") return "";
  return path.basename(path.dirname(workspaceFile)).match(/^p-[a-z0-9]+$/i)?.[0] || "";
}

function connect({ globalStorage, project, onMessage, onOpen = () => {}, onClose = () => {}, log = () => {} }) {
  let sock = null, open = false, stopped = false, wait = 300, timer = null;
  const send = (name, args = {}) => { if (!open) return false; sock.write(JSON.stringify({ name, args }) + "\n"); return true; };
  function again() { if (stopped || timer) return; timer = setTimeout(() => { timer = null; dial(); }, wait); wait = Math.min(wait * 2, 5000); }
  function dial() {
    let info; try { info = JSON.parse(fs.readFileSync(infoFile(globalStorage), "utf8")); } catch { return again(); }
    let rest = "";
    const s = (sock = net.connect(info.socket));
    s.setEncoding("utf8");
    s.on("connect", () => { open = true; send("hello", { token: info.token, project, pid: process.pid }); onOpen(); });
    s.on("data", (d) => {
      wait = 300; rest += d;
      for (let i; (i = rest.indexOf("\n")) >= 0;) {
        const line = rest.slice(0, i); rest = rest.slice(i + 1);
        try { const m = JSON.parse(line); Promise.resolve(onMessage(m.name, m.args || {})).catch((e) => log(`${m.name}: ${e.stack || e}`)); } catch (e) { log(e.message); }
      }
    });
    s.on("error", () => {});
    s.on("close", () => { if (open) onClose(); open = false; again(); });
  }
  dial();
  return { send, get open() { return open; }, dispose() { stopped = true; clearTimeout(timer); sock?.destroy(); } };
}
module.exports = { connect, infoFile, projectOf };
