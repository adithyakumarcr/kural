const fs = require("fs"), os = require("os"), path = require("path"), Module = require("module"), stand = require("./electron");
process.setMaxListeners(0);      // every start listens for what goes wrong
/** The real frame on the stand-in. The host doesn't start: its process is a stand-in too */
module.exports = async function start(more = () => ({})) {
  const electron = stand(), data = fs.mkdtempSync(path.join(os.tmpdir(), "kural-frame-")), load = Module._load, log = [], did = [], host = { working: { run: [], ask: [] }, port: () => null, stay() {}, quit: async () => {} };
  Module._load = function (n, p, m) { if (n === "electron") return electron; if (n === "./host" && /frame.main\.js$/.test(p?.filename || "")) return (e, o) => ((host.o = o), host); return load.call(this, n, p, m); };
  const si = global.setInterval; global.setInterval = (...a) => si(...a).unref();
  try {
    delete require.cache[require.resolve("../main")]; const dirty = new Set(), vs = { app: path.join(__dirname, "../.."), data, log: (t) => log.push(t), isDirty: () => false, quit: () => did.push("quit"), quitting: () => false, stay: () => did.push("stay"), stays() {}, trust: async () => {}, ...more(electron, did) };
    const api = await require("../main").start(vs), win = electron.win, page = win.contentView.children[0].webContents; page.ipc.emit("kural:page"); page.sent.length = 0;
    return { electron, api, win, page, log, did, host, call: (n, a = {}) => page.ipc["kural:call"]({}, n, a), keys: () => page.sent.filter(([, n]) => n === "key").map(([, , a]) => a.name), end: () => fs.rmSync(data, { recursive: true, force: true, maxRetries: 8, retryDelay: 50 }) };
  } finally { Module._load = load; global.setInterval = si; }
};
