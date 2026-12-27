// The socket the bridge extension of every Code connects to: <data>/bridge.sock (0600), found through <data>/bridge.json
// with its token. One JSON object {name, args} per line. Anything on this computer can try to reach it, so: a token first,
// every message checked against protocol/BRIDGE_UP, and no message that answers a question or sends a chat message.
const net = require("net"), fs = require("fs"), path = require("path"), os = require("os"), crypto = require("crypto");
const { BRIDGE_UP, BRIDGE_DOWN, check } = require("../../protocol/messages.mjs"), files = require("../core/files");

const MAX_LINE = 8 << 20, sha = (s) => crypto.createHash("sha256").update(String(s)).digest();

module.exports = (ctx, on = {}) => {
  const links = new Map(), info = path.join(ctx.data, "bridge.json"), token = crypto.randomBytes(32).toString("base64url");
  let server = null, sock = "", tmp = "", seq = 0;

  const write = (s, name, args) => { try { s.write(JSON.stringify({ name, args }) + "\n"); return true; } catch { return false; } };
  const mark = () => ctx.set("bridge", Object.fromEntries([...links.keys()].map((p) => [p, true])));

  function accept(s) {
    let project = null, rest = "";
    const early = setTimeout(() => s.destroy(), 5000);
    const limit = () => (project ? MAX_LINE : 4096);
    s.setEncoding("utf8"); s.on("error", () => {});
    s.on("data", (d) => {
      rest += d;
      // whole lines first, then the limit: a long message may arrive in one piece with the short hello before it
      for (let i; (i = rest.indexOf("\n")) >= 0 && !s.destroyed;) {
        const line = rest.slice(0, i); rest = rest.slice(i + 1);
        if (line.length > limit()) return s.destroy();
        let m; try { m = JSON.parse(line); } catch { return s.destroy(); }
        const bad = !m || typeof m.name !== "string" ? "not a message" : check(BRIDGE_UP, m.name, m.args || {});
        if (bad) { ctx.log(`bridge: refused: ${bad}`); if (!project) return s.destroy(); continue; }
        const a = m.args || {};
        if (!project) {
          if (m.name !== "hello" || !crypto.timingSafeEqual(sha(a.token), sha(token)) || !ctx.S.projects.some((p) => p.id === a.project)) return s.destroy();
          clearTimeout(early); project = a.project;
          const old = links.get(project), link = { s, waiting: new Map(), dirty: new Set(), editor: null };
          links.set(project, link); old?.s.destroy(); mark(); on.hello?.(project);
          continue;
        }
        const link = links.get(project); if (link?.s !== s) return s.destroy();
        if (m.name === "done") { const f = link.waiting.get(a.r); link.waiting.delete(a.r); f?.(a); }
        else if (m.name !== "hello") try { on[m.name]?.(project, a, link); } catch (e) { ctx.log(`bridge ${m.name}: ${e.stack}`); }
      }
      if (rest.length > limit()) s.destroy();
    });
    s.on("close", () => {
      clearTimeout(early); const link = links.get(project); if (link?.s !== s) return;
      links.delete(project); on.gone?.(project); for (const f of link.waiting.values()) f({ ok: false }); if (link.dirty.size) ctx.fire("bridge:dirty", { project, paths: [] }); mark();
    });
  }

  const api = {
    connected: (project) => links.has(project),
    send(project, name, args = {}) {
      const bad = check(BRIDGE_DOWN, name, args); if (bad) throw new Error(bad);
      const l = links.get(project); return !!l && write(l.s, name, args);
    },
    /** A message with r: resolves with the bridge's {ok, v}, or {ok: false} after `ms`. */
    ask(project, name, args = {}, ms = 3000) {
      const l = links.get(project); if (!l) return Promise.resolve({ ok: false, gone: true });
      const r = ++seq;
      return new Promise((done) => {
        const t = setTimeout(() => { l.waiting.delete(r); done({ ok: false }); }, ms);
        l.waiting.set(r, (v) => { clearTimeout(t); done(v); });
        api.send(project, name, { ...args, r });
      });
    },
    dirty: (project) => new Set(links.get(project)?.dirty || []),
    editor: (project) => links.get(project)?.editor || null,
    drop(project) { links.get(project)?.s.destroy(); },
    async start() {
      sock = process.platform === "win32" ? `\\\\.\\pipe\\kural-${crypto.randomBytes(12).toString("hex")}` : path.join(ctx.data, "bridge.sock");
      // a socket's name may only be about 100 bytes long: a long data folder gets one in a private folder of its own
      if (process.platform !== "win32" && Buffer.byteLength(sock) > 100) { tmp = fs.mkdtempSync(path.join(os.tmpdir(), "kural-")); sock = path.join(tmp, "bridge.sock"); }
      if (process.platform !== "win32") fs.rmSync(sock, { force: true });       // host.lock: no other host is alive on this folder
      server = net.createServer(accept);
      await new Promise((done, bad) => { server.once("error", bad); server.listen(sock, done); });
      if (process.platform !== "win32") fs.chmodSync(sock, 0o600);
      const say = () => files.write(info, JSON.stringify({ socket: sock, token }) + "\n"); try { say(); } catch (e) { if (!ctx.disk.failed(e)) throw e; ctx.on("disk:free", () => { try { if (server) say(); } catch (x) { ctx.disk.failed(x); } }); }
    },
    stop() {
      for (const l of links.values()) l.s.destroy();
      server?.close(); server = null;
      fs.rmSync(info, { force: true }); if (process.platform !== "win32" && sock) fs.rmSync(sock, { force: true }); if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
    },
  };
  return api;
};
