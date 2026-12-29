// Where the calls of mcp.js come in (moved from 1.x lib/devices/bridge.js). A private socket, and a token per chat. The token alone is worth
// nothing: a command of Claude could read it. So a call runs only when the chat has just allowed exactly this one (may), once.
const net = require("net"), os = require("os"), fs = require("fs"), path = require("path"), crypto = require("crypto"), { explain, broke } = require("./ssh");
const WIN = process.platform === "win32", TOOLS = ["run_command", "read_file", "write_file", "list_dir"], BIG = 10 << 20;
const no = (text) => ({ text, isError: true }), GONE = "This chat does not work on that remote PC any more.";

/** What Claude reads of a command. */
/** A command that a signal ended has 128 and its number as the exit code, and not every shell says which one that was (a job's end is told by the shell, not by the command). Not 129: Git ends so after an option it doesn't know. */
const SIGNALS = { 130: "Interrupted", 131: "Quit", 132: "Illegal instruction", 134: "Aborted", 135: "Bus error", 136: "Floating point exception", 137: "Killed", 139: "Segmentation fault", 141: "Broken pipe", 143: "Terminated" };
const exit = (r) => { const s = SIGNALS[r.code]; return `Exit code ${r.code}${s && !String(r.stderr).toLowerCase().includes(s.toLowerCase()) ? `: ${s}` : ""}`; };
function words(r, secs) { return [r.timedOut ? `Stopped after ${secs} s (timeout).` : `${exit(r)}.`, r.stdout && `Output:\n${r.stdout}${r.cut ? "\n(cut: there was more)" : ""}`, r.stderr && `Errors:\n${r.stderr}`, !r.stdout && !r.stderr && "(no output)"].filter(Boolean).join("\n"); }

module.exports = (ssh, { find, state = () => {}, log = () => {} }) => {
  const chats = new Map(); let server = null, sock = "", tmp = "", ready = null;
  function start() {
    return (ready ||= (async () => {
      if (WIN) sock = `\\\\.\\pipe\\kural-device-${crypto.randomBytes(12).toString("hex")}`; else { tmp = fs.mkdtempSync(path.join(os.tmpdir(), "kural-d-")); sock = path.join(tmp, "s"); }      // (mkdtemp: 0700)
      server = net.createServer(connection); await new Promise((ok, bad) => { server.once("error", bad); server.listen(sock, ok); }); if (!WIN) fs.chmodSync(sock, 0o600);
    })().catch((e) => { ready = null; throw e; }));
  }
  function connection(c) {
    let b = "", asked = false; const gone = new AbortController(); c.setEncoding("utf8"); c.on("error", () => {}); c.on("close", () => gone.abort());
    c.on("data", (d) => { if (asked) return; b += d; const i = b.indexOf("\n"); if (i < 0) { if (b.length > BIG) c.destroy(); return; } asked = true; let r = null; try { r = JSON.parse(b.slice(0, i)); } catch { /* not ours */ } b = ""; call(r, gone.signal).catch((e) => { log(`device: ${e.stack}`); return no("Kural could not do this."); }).then((a) => { if (!c.destroyed) c.end(`${JSON.stringify(a)}\n`); }); });
  }
  async function call(r, gone) {
    const s = r && typeof r.token === "string" && chats.get(r.token); if (!s) return no(GONE); const tool = String(r.tool || ""), a = r.args && typeof r.args === "object" ? r.args : {}; if (!TOOLS.includes(tool)) return no(`There is no tool ${tool}.`);
    const dev = find(s.device); if (!dev) return no("The user took this computer out of Kural."); const x = s.may(tool, a, dev); if (!x) { log(`device: a ${tool} without a yes was refused`); return no("The user has not allowed this. Call the tool by itself: then Kural asks."); }
    const signal = AbortSignal.any([s.ctl.signal, gone]), end = (o, text) => { s.done(x, o); return text ? { text, ...(o.ok ? {} : { isError: true }) } : no("Stopped."); }, o = { signal }; if (tool === "run_command" && !String(a.command || "").trim()) return end({ ok: false, why: "There was no command." }, "There was no command."); if (!/^(run_command|list_dir)$/.test(tool) && !a.path) return end({ ok: false, why: "There was no path." }, "There was no path.");
    const secs = Math.min(Math.max(Math.round(Number(a.timeout_seconds)) || 120, 1), 1800), file = String(a.path || "."), text = String(a.content ?? "");
    const y = tool === "run_command" ? await ssh.limited(dev, String(a.command), secs, o) : tool === "read_file" ? await ssh.read(dev, file, o) : tool === "write_file" ? await ssh.write(dev, file, text, o) : await ssh.list(dev, file, o);
    if (signal.aborted || y.stopped) return end({ ok: false, stopped: true }, "Stopped: the user stopped it, or the chat does not work on this computer any more."); if (y.code === 124) y.timedOut = true;      // `timeout` there ended it
    const how = y.timedOut && y.code === 124 ? "" : broke(y); if (how === "never") { const e = explain(y); if (y.code === 255) state(s.device, e); return end({ ok: false, why: e.t, never: true }, `Nothing was reached: ${e.t}`); }
    if (how === "lost") {      // (never "nothing was reached": a machine may have moved)
      const t = `The connection to ${dev.name} was lost.${tool === "run_command" ? " The command may have run there, wholly or in part. Look before it is sent again." : tool === "write_file" ? " The file may be there only in part." : ""}`; state(s.device, { state: "off", t: "The connection was lost." });
      return end({ ok: false, out: tool === "run_command" ? y.stdout : "", why: t }, `${t}${y.stdout ? `\nOutput until then:\n${y.stdout}` : ""}`);
    }
    state(s.device, { state: "ok", t: null });
    const good = y.code === 0, lines = `${y.stdout}${y.stderr ? `${y.stdout && !y.stdout.endsWith("\n") ? "\n" : ""}${y.stderr}` : ""}`;
    if (tool === "run_command") return end({ ok: good, out: lines, why: y.timedOut ? `Stopped after ${secs} s` : good ? "" : exit(y) }, words(y, secs)); if (!good) return end({ ok: false, why: y.stderr }, y.stderr || "It didn’t work.");
    return end({ ok: true }, tool === "write_file" ? `Wrote ${file} (${Buffer.byteLength(text)} bytes).` : (y.stdout || "(empty)") + (y.cut ? "\n(cut: there was more)" : ""));
  }
  return {
    /** A chat works on this computer. may(tool, args, dev) -> what the chat keeps for this call when he allowed it, or null. done(that, {ok, out, why, stopped, never: nothing was sent}). */
    async open({ device, name, may, done }) {
      await start(); const token = crypto.randomBytes(32).toString("base64url"), ctl = new AbortController(); chats.set(token, { device, may, done, ctl });
      return { device, servers: { device: { command: process.execPath, args: [path.join(__dirname, "mcp.js")], env: { ELECTRON_RUN_AS_NODE: "1", KURAL_DEVICE_SOCKET: sock, KURAL_DEVICE_TOKEN: token, KURAL_DEVICE_NAME: name } } }, end() { chats.delete(token); ctl.abort(); } };
    },
    stop() { for (const s of chats.values()) s.ctl.abort(); chats.clear(); server?.close(); server = null; ready = null; if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); tmp = ""; },
  };
};
