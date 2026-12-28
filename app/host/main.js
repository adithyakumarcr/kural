// Kural's host inside the app: the frame starts it with utilityProcess.fork(this file, [], {env: {KURAL_DATA}}).
// process.parentPort gets {port: "page"} with a MessagePort for every page that connects, and {quit: true} before the end; the host
// answers {bye: true} when everything is on disk (protocol/README.md). {ping: n} is answered with {pong: n}, so the frame sees that it isn't stuck (frame/alive.js). {ready: true} says it runs, {failed: "why"} that it can't.
// {close: true}: a new version is ready, the window closes as with the X; {stay: true} comes back when he chose to stay.
// {working: {run: [ids], ask: [ids]}} after every change: the chats that work and those that wait for his answer (closing the window). unsaved: true with it while the disk is full and something of the chats is not on it.
const fs = require("fs"), os = require("os"), path = require("path");
const { createHost } = require("./host"), { portWire } = require("../protocol/link.mjs"), { logFile } = require("./core/log"), { hisPath } = require("./core/path"), files = require("./core/files"), { words } = require("./core/disk");

const debugged = () => { try { return !!require("inspector").url(); } catch { return false; } };      // it stands still at a breakpoint then
function main(parent, data, quit = (code) => process.exit(code)) {
  if (!data || !path.isAbsolute(data)) { parent.postMessage({ failed: "KURAL_DATA is missing" }); return quit(2); }
  const log = logFile(path.join(data, "host.log")); let host = null, ending = null; const early = [], lines = [];
  // One fault in one chat must not end the others: written down, and it goes on.
  process.on("uncaughtException", (e) => log(`fault: ${e?.stack || e}`)); process.on("unhandledRejection", (e) => log(`fault: ${e?.stack || e}`));
  const connect = (port) => { const go = host.connect(portWire(port)); port.on?.("close", go); };
  const end = () => (ending ||= (async () => { try { await (await started)?.close(); } catch (e) { log(`end: ${e.stack}`); } log("bye"); parent.postMessage({ bye: true }); setTimeout(() => quit(0), 50); })());
  parent.on("message", (e) => { const m = e.data || {}; if (m.port === "page" && e.ports?.[0]) { if (host) connect(e.ports[0]); else early.push(e.ports[0]); } else if (m.port === "browser" && e.ports?.[0]) { if (host) host.ctx.areas.browser?.line(e.ports[0]); else lines.push(e.ports[0]); } else if (m.quit) end(); else if (m.stay) host?.ctx.fire("stay"); else if (m.ping) parent.postMessage({ pong: m.ping, ...(debugged() ? { debug: true } : {}) }); });
  process.on("SIGTERM", end); process.on("SIGINT", end);
  const working = (h) => {
    let last = ""; const say = () => { const l = h.ctx.chats.all().filter((m) => !m.parent), of = (s) => l.filter((m) => m.status === s).map((m) => m.id), working = { run: of("run"), ask: of("ask"), ...(h.ctx.disk.full && h.ctx.chats.unwritten ? { unsaved: true } : {}) }, t = JSON.stringify(working); if (t !== last) { last = t; parent.postMessage({ working }); } };
    h.connect({ send: (m) => { if (m.ev === "chat.meta" || m.ev === "chat.gone" || (h.ctx.disk.full && m.ev === "chat.event")) say(); else if (m.ev === "state" && m.args.set?.faults) queueMicrotask(say); /* (what was refused is known a moment later) */ }, on() {} }); say();
  };
  hisPath().catch((e) => log(`PATH: ${e.message}`));      // begun here, and nobody waits for it at the start
  // Which window this one belongs to: the next one sees by it whether Kural was closed, or only this process ended (tester D23).
  const up = process.ppid; const born = process.platform === "linux" ? files.born(up).split(" ")[1] || "" : process.platform === "darwin" ? files.began(up) || "" : "";      // Windows: the number alone
  // A test of the barrier (claude/barrier.c): 127.0.0.66 is a machine. It only ever holds more, and the finished program knows it only when its data is not in his folder for settings: start it with KURAL_TEST_BARRIER=1 and a --user-data-dir of its own.
  const barrierTest = process.env.KURAL_TEST_BARRIER === "1" && (fs.existsSync(path.join(__dirname, "test")) || path.relative(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config"), data).startsWith(".."));
  const started = createHost({ data, log, options: { claude: { parent: `${up} ${born}`.trim(), barrierTest }, import: { self: true }, update: { close: () => parent.postMessage({ close: true }) } } }).then((h) => { host = h; log(`started (process ${process.pid}, node ${process.version})`); lines.splice(0).forEach((p) => h.ctx.areas.browser?.line(p)); early.splice(0).forEach(connect); parent.postMessage({ ready: true }); working(h); return h; },
    (e) => { log(`could not start: ${e.stack}`); parent.postMessage({ failed: words(e, data) || e.message }); setTimeout(() => quit(1), 50); return null; });
  return started;
}
module.exports = { main };
if (process.parentPort) main(process.parentPort, process.env.KURAL_DATA);
