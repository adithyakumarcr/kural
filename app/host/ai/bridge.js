// Where the calls of mcp.js come in: a private socket and a token per chat, as in devices/bridge.js. The token alone is worth nothing (a command
// of Claude could read it): the chat takes a call only when it was just allowed, word for word, once (in-chat.js, take).
const net = require("net"), os = require("os"), fs = require("fs"), path = require("path"), crypto = require("crypto"); const WIN = process.platform === "win32", BIG = 16 << 20, no = (text) => ({ text, isError: true });
module.exports = ({ log = () => {} } = {}) => {
  const chats = new Map(); let server = null, sock = "", tmp = "", ready = null;
  const start = () => (ready ||= (async () => {
    if (WIN) sock = `\\\\.\\pipe\\kural-ai-${crypto.randomBytes(12).toString("hex")}`; else { tmp = fs.mkdtempSync(path.join(os.tmpdir(), "kural-a-")); sock = path.join(tmp, "s"); }      // (mkdtemp: 0700)
    server = net.createServer(connection); await new Promise((ok, bad) => { server.once("error", bad); server.listen(sock, ok); }); if (!WIN) fs.chmodSync(sock, 0o600);
  })().catch((e) => { ready = null; throw e; }));
  function connection(c) {
    let b = "", asked = false; const gone = new AbortController(); c.setEncoding("utf8"); c.on("error", () => {}); c.on("close", () => gone.abort());
    c.on("data", (d) => { if (asked) return; b += d; const i = b.indexOf("\n"); if (i < 0) { if (b.length > BIG) c.destroy(); return; } asked = true; let r = null; try { r = JSON.parse(b.slice(0, i)); } catch { /* not ours */ } b = ""; const s = r && typeof r.token === "string" && chats.get(r.token);
      Promise.resolve(s ? s(r.args && typeof r.args === "object" ? r.args : {}, gone.signal, String(r.tool || "")) : no("This chat is over.")).catch((e) => { log(`ai: ${e.stack}`); return no("Kural could not do this."); }).then((a) => { if (!c.destroyed) c.end(`${JSON.stringify(a)}\n`); }); });
  }
  return {
    /** take(args, signal, tool) -> {text, isError}. lead: this chat may lead agents, so it has their tools too. web: it may use the browser. crew: it is an agent, and may write to the others. Returns {servers, end()}. (timeout: agents may work for hours) */
    async open(take, lead = false, web = false, crew = false) { await start(); const token = crypto.randomBytes(32).toString("base64url"); chats.set(token, take); return { servers: { kural: { command: process.execPath, args: [path.join(__dirname, "mcp.js")], env: { ELECTRON_RUN_AS_NODE: "1", KURAL_AI_SOCKET: sock, KURAL_AI_TOKEN: token, ...(lead ? { KURAL_AI_LEAD: "1" } : {}), ...(web ? { KURAL_AI_WEB: "1" } : {}), ...(crew ? { KURAL_AI_CREW: "1" } : {}) }, alwaysLoad: true, timeout: 864e5 } }, end: () => chats.delete(token) }; },
    stop() { chats.clear(); server?.close(); server = null; ready = null; if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); tmp = ""; },
  };
};
