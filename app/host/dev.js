// The real host in plain Node, for building pages in a browser (Vite) and for scripts:
//   const host = await createDev();  const leave = host.connect(wire);  ...  leave(); await host.close();
// wire = {send(object), on(fn)} as in protocol/link.mjs: a WebSocket needs only
//   {send: (m) => ws.send(JSON.stringify(m)), on: (f) => ws.on("message", (d) => f(JSON.parse(d)))}
// Its data is its own folder (KURAL_DATA, else ~/.cache/kural-2-dev/<worktree>), never the installed Kural's. One folder per worktree:
// build/ is shared between them, and only one host may run on a folder.
const path = require("path"), os = require("os");
const { createHost } = require("./host"), { logFile } = require("./core/log");
async function createDev({ data = process.env.KURAL_DATA || path.join(os.homedir(), ".cache/kural-2-dev", path.basename(path.join(__dirname, "../.."))), log, ...more } = {}) {
  process.env.KURAL_TEST_COPY = "1";      // it has his home folder and his accounts (core/hold.js)
  data = path.resolve(data); log ||= logFile(path.join(data, "host.log")); return createHost({ data, log, ...more });
}
module.exports = { createDev };
