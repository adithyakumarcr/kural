// One running `claude -p` that talks stream-json both ways (moved from 1.x lib/ai/claude.js and made smaller).
//
// Every tool goes through Kural before it runs: `initialize` registers hooks, as the Agent SDK does it, so also Claude's own
// allow rules can't skip the policy or the checkpoint (D4). A hook answers at once: allow, deny, or "ask", and then Claude asks
// with can_use_tool, which may wait for hours. onFailure "block": a hook that fails stops the tool. (Checked with 2.1.326.)
const fs = require("fs"), path = require("path"), crypto = require("crypto"), { spawn } = require("child_process"), { StringDecoder } = require("string_decoder");
const { killTree } = require("./killtree"), kids = require("./kids"), { cleanEnv, WIN } = require("./find"), { rest } = require("./family");
const HOOKS = { PreToolUse: [{ matcher: "*", hookCallbackIds: ["pre"], timeout: 600, onFailure: "block" }], PostToolUse: [{ matcher: "*", hookCallbackIds: ["post"], timeout: 60 }], PostToolUseFailure: [{ matcher: "*", hookCallbackIds: ["post"], timeout: 60 }] };

// Git in Claude's commands: a folder inside a repository that only looks like one (HEAD, config, objects, refs as ordinary files) is
// not opened, and no repository's own setting starts a program at every "git status". Added to what he has in his environment.
const GIT_SAFE = [["safe.bareRepository", "explicit"], ["core.fsmonitor", "false"]];
const gitSafe = (env) => { let n = +env.GIT_CONFIG_COUNT || 0; const more = {}; for (const [k, v] of GIT_SAFE) { more[`GIT_CONFIG_KEY_${n}`] = k; more[`GIT_CONFIG_VALUE_${n++}`] = v; } return { ...more, GIT_CONFIG_COUNT: String(n) }; };
// A folder whose authors he does not trust: `claude -p` would run its hooks and its MCP servers at the start, before any message
// and without a question (seen with 2.1.326). So none of its settings, skills and servers. His own connectors are out as well: the
// switch knows only "all" or "those I name".
const STRANGE = ["--setting-sources", "user", "--strict-mcp-config", "--mcp-config", '{"mcpServers":{}}'];

/** o: {mcp: servers of Kural itself for this chat, settings: Claude Code's own, for this run only, bin, cwd, trusted: he trusts the authors of every folder, tmp: its own folder, model, effort, append | system: text, tools: [], dirs: [], resume | session, persist, safe, args: [], env}
 *  h: {message(m), pre(input) -> {decision, reason, input: a changed one, context: what Claude is told with it}, post(input, failed), permission(request, signal) -> {allow, message, input}, exit({code, error, stderr}), log} */
class Claude {
  constructor(o, h) { this.o = o; this.h = h; this.open = new Map(); this.asks = new Map(); this.stderr = ""; this.gone = false; this.ready = null; }
  start() {
    const o = this.o, args = ["-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose", "--include-partial-messages"];
    if (o.model) args.push("--model", o.model); if (o.effort) args.push("--effort", o.effort); if (o.thinking) args.push(...require("./thinks").FLAG);
    if (o.safe) args.push("--safe-mode", "--strict-mcp-config"); else args.push("--replay-user-messages");
    // long texts go through a file: Windows allows 32,000 letters on a command line
    fs.mkdirSync(o.tmp, { recursive: true, mode: 0o700 }); const text = (n, t) => { const f = path.join(o.tmp, n); fs.writeFileSync(f, t, { mode: 0o600 }); return f; };
    // (in a file: everybody on this computer can read a command line, and a token stands in it)
    if (!o.safe) { const mcp = o.mcp ? text("mcp.json", JSON.stringify({ mcpServers: o.mcp })) : ""; args.push(...(o.trusted !== true ? [...STRANGE.slice(0, -1), mcp || STRANGE.at(-1)] : mcp ? ["--mcp-config", mcp] : [])); }
    if (o.system) args.push("--system-prompt-file", text("system.md", o.system)); if (o.append) args.push("--append-system-prompt-file", text("append.md", o.append));
    args.push("--tools", (o.tools || []).join(",")); if (!o.safe) args.push("--permission-mode", "default", "--permission-prompt-tool", "stdio");
    for (const d of o.dirs || []) args.push("--add-dir", d); if (o.resume) args.push("--resume", o.resume); else if (o.session) args.push("--session-id", o.session); if (!o.persist) args.push("--no-session-persistence");
    if (o.settings) args.push("--settings", text("settings.json", JSON.stringify(o.settings)));      // what he switched off in Kural (../skills)
    args.push(...(o.args || []));
    // CLAUDE_CODE_TMPDIR: Claude Code writes the output of running commands there, which is how the chat shows them live
    const own = cleanEnv({ CLAUDE_CODE_TMPDIR: o.tmp, CLAUDE_CODE_MCP_AUTO_BACKGROUND_MS: "0" /* a call that waits for agents stays a call */, ...o.env }), env = { ...own, ...gitSafe(own) }, dec = new StringDecoder("utf8"), since = Date.now(); let buf = "";
    const end = (x) => { if (this.gone) return; this.gone = true; for (const f of this.open.values()) f(null); this.open.clear(); for (const a of this.asks.values()) a.abort(); this.asks.clear(); if (this.pid && (!this.told || x.signal === "SIGKILL")) this.rest = rest({ pid: this.pid, since, dir: o.tmp }).catch((e) => this.h.log?.(`what it left: ${e.message}`)); /* it ended by itself: nothing it started goes on alone. When Kural asks it to end it ends its commands, and what it had opened for him (a browser) stays */ this.h.exit?.({ code: null, error: "", stderr: this.stderr, ...x }); };
    // its own process group, so that stopping it stops the commands it started too (a chat's conversation is kept, and its program ends with the chat: index.js. Every other one is a short question)
    try { this.p = (o.persist ? spawn : kids.spawn)(o.bin, args, { cwd: o.cwd, env, stdio: ["pipe", "pipe", "pipe"], windowsHide: true, detached: !WIN }); } catch (e) { queueMicrotask(() => end({ error: e.message, why: e.code })); return this; }
    this.pid = this.p.pid; this.p.on("error", (e) => end({ error: e.message, why: e.code })); this.p.on("close", (code, signal) => end({ code, signal })); this.p.on("exit", (code, signal) => setTimeout(() => end({ code, signal }), 500).unref()); this.p.stdin.on("error", () => {});
    this.p.stderr.on("data", (d) => { this.stderr = (this.stderr + d).slice(-8000); });
    this.p.stdout.on("data", (d) => { buf += dec.write(d); let i; while ((i = buf.indexOf("\n")) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (!l.trim()) continue; let m; try { m = JSON.parse(l); } catch { continue; } try { this.got(m); } catch (e) { this.h.log?.(`claude: ${e.stack}`); } } });
    // The first message waits for this: nothing may run before the hooks are in place.
    if (!o.safe) this.ready = this.ask({ subtype: "initialize", hooks: HOOKS }, 60000).then((r) => { if (!r || r.hooks_applied === false) return null; this.info = r; return r; });
    return this;
  }
  got(m) {
    if (m.type === "control_response") { const id = m.response?.request_id, f = this.open.get(id); if (f) { this.open.delete(id); f(m.response.subtype === "success" ? m.response.response || {} : null); } return; }
    if (m.type === "control_cancel_request") { this.asks.get(m.request_id)?.abort(); return; }
    if (m.type === "control_request") return void this.asked(m);
    this.h.message?.(m);
  }
  async asked(m) {
    const r = m.request || {}, id = m.request_id, say = (response) => this.write({ type: "control_response", response: { subtype: "success", request_id: id, response } }), bad = (error) => this.write({ type: "control_response", response: { subtype: "error", request_id: id, error } });
    try {
      if (r.subtype === "hook_callback") {
        if (r.callback_id !== "pre") { const t = await this.h.post?.(r.input || {}, r.input?.hook_event_name === "PostToolUseFailure"); return say(typeof t === "string" && t ? { hookSpecificOutput: { hookEventName: r.input.hook_event_name, additionalContext: t } } : {}); }
        const v = await this.h.pre(r.input || {}); return say(v.decision ? { hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: v.decision, permissionDecisionReason: v.reason || "", ...(v.input ? { updatedInput: v.input } : {}), ...(v.context ? { additionalContext: v.context } : {}) } } : {});
      }
      if (r.subtype === "can_use_tool") {
        const a = new AbortController(); this.asks.set(id, a); let v; try { v = await this.h.permission(r, a.signal); } finally { this.asks.delete(id); } if (a.signal.aborted) return;
        return say(v.allow ? { behavior: "allow", updatedInput: v.input || r.input } : { behavior: "deny", message: v.message || "The user said no." });
      }
      bad(`Kural doesn't know ${r.subtype}`);
    } catch (e) { this.h.log?.(`claude asked ${r.subtype}: ${e.stack}`); if (r.subtype === "can_use_tool") say({ behavior: "deny", message: "Kural could not ask the user." }); else if (r.callback_id === "pre") say({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: "Kural could not check this, so it does not run." } }); /* (after an error Claude Code would go on) */ else if (r.subtype === "hook_callback") say({}); else bad(e.message); }
  }
  write(o) { if (this.p && !this.gone && this.p.stdin.writable) this.p.stdin.write(JSON.stringify(o) + "\n"); }
  /** uuid comes back in the echo, and takes the message out again as long as Claude hasn't read it. */
  send(content, uuid = crypto.randomUUID()) { this.write({ type: "user", uuid, message: { role: "user", content } }); return uuid; }
  ask(request, ms = 8000) { return new Promise((done) => { if (!this.p || this.gone) return done(null); const id = crypto.randomUUID(), t = setTimeout(() => { this.open.delete(id); done(null); }, ms); this.open.set(id, (v) => { clearTimeout(t); done(v); }); this.write({ type: "control_request", request_id: id, request }); }); }
  /** true: it is out again. false: Claude has read it. null: this Claude Code can't. */
  async takeBack(uuid) { const r = await this.ask({ subtype: "cancel_async_message", message_uuid: uuid }, 3000); return r ? !!r.cancelled : null; }
  interrupt() { return this.ask({ subtype: "interrupt" }, 3000); }
  model(model) { return this.ask({ subtype: "set_model", model: model || "default" }); }
  kill() { if (this.p && !this.gone) { this.told = true; killTree(this.p); } }
}
module.exports = { Claude, gitSafe };
