// A chat that runs on ChatGPT: one `codex app-server` (OpenAI's own program, with his own account) that speaks the messages of ../claude/process.js, so chat.js,
// the steps, the cards and the list of changes know no second way.
//
// Codex itself can do nothing here. thread/start with `isolatedDynamicTools`: the model has Kural's tools and no other (no shell, no patches, no connectors,
// none of his or the project's settings); its switches are off all the same, its sandbox is read only, it stands in an empty folder, every question it asks is
// answered with no, and an item that is none of Kural's tools ends it. A call comes as item/tool/call: h.pre, h.permission, then Kural runs it (tools.js),
// then h.post, in the order of Claude's hooks.
//
// Such a conversation is never written to disk by codex. When its process ends, a new one hears it as text (chat.js, launch).
const fs = require("fs"), path = require("path"), crypto = require("crypto"), { Server } = require("../ai/codex"), { TOOLS, SPECS, check } = require("./tools"), { Commands } = require("./commands");
const OFF = ["view_image", "multi_agent", "image_generation", "goals", "sleep_tool", "tool_suggest", "memories", "shell_snapshot", "skill_mcp_dependency_install", "daemon_auto_start", "daemon_updates"];
const FINE = new Set(["userMessage", "agentMessage", "reasoning", "plan", "dynamicToolCall", "contextCompaction", "hookPrompt"]);
const say = (e) => { const i = e?.codexErrorInfo, k = typeof i === "string" ? i : Object.keys(i || {})[0] || "", code = i && typeof i === "object" ? Object.values(i)[0]?.httpStatusCode : 0; return `${k ? `[${k}${code ? ` ${code}` : ""}] ` : ""}${e?.message || "ChatGPT stopped by itself."}`; };

/** o: {bin, env: of codex, run: of the commands, cwd, tmp, session, model, base, append, without: [tools it doesn't have], team(tool, input, signal): the agents, web: the same for the browser, strange(), pid(pid, session | null): for a start after a crash}. h: as in ../claude/process.js */
class ChatGPT {
  constructor(o, h) { this.o = o; this.h = h; this.ai = "codex"; this.gone = false; this.stderr = ""; this.wait = []; this.read = new Set(); this.seen = new Map(); this.notes = []; this.busy = false; this.turn = ""; this.thread = ""; this.info = null; this.ready = null; this.why = ""; this.usage = null; this.stopper = new AbortController(); this.line = Promise.resolve(); this.streams = new Set(); this.thought = new Map(); }
  start() {
    const o = this.o, empty = path.join(o.tmp, "empty"); fs.mkdirSync(empty, { recursive: true, mode: 0o700 });
    this.cmds = new Commands({ tmp: o.tmp, session: o.session, cwd: o.cwd, env: o.run, pid: o.pid, started: (id, task) => this.tell({ type: "system", subtype: "task_started", tool_use_id: id, task_id: task }), ended: (id, status, t) => { this.notes.push(t); this.tell({ type: "system", subtype: "task_notification", tool_use_id: id, status }); } });
    // (the last option means nothing to codex: after a crash the next Kural finds this process by it)
    const s = (this.s = new Server(o.bin, o.env, { cwd: empty, more: [...OFF.flatMap((f) => ["-c", `features.${f}=false`]), "-c", `shell_environment_policy.set.KURAL_CHAT=${JSON.stringify(o.session)}`], on: (m, p) => this.got(m, p), asked: (m, p) => (m === "item/tool/call" ? this.call(p) : undefined) }));
    this.pid = s.p.pid; s.over = (t) => this.end({ error: this.pid ? "" : t, stderr: s.err || t }); this.ready = this.open().catch((e) => { this.why = e.raw || e.message; return null; }); return this;
  }
  async open() {
    await this.s.hello(); const r = await this.s.ask("thread/start", { model: this.o.model, cwd: path.join(this.o.tmp, "empty"), approvalPolicy: "never", sandbox: "read-only", ephemeral: true, isolatedDynamicTools: true, environments: [], baseInstructions: this.o.base, developerInstructions: this.o.append, dynamicTools: SPECS.filter((t) => !this.o.without?.includes(t.name)) }, 60000);
    if (r.isolatedDynamicTools !== true) throw new Error("This version of OpenAI's program does not let Kural decide which tools it has. Update it in Settings > AI."); this.thread = r.thread.id; return (this.info = { ok: true });
  }
  tell(m) { if (!this.gone) try { this.h.message?.(m); } catch (e) { this.h.log?.(`chatgpt: ${e.stack}`); } }
  end(x) { if (this.gone) return; this.gone = true; this.stopper.abort(); this.rest = this.cmds.end(); this.h.exit?.({ code: null, error: "", stderr: "", ...x }); }
  kill() { this.stopper.abort(); this.cmds?.end(); if (this.s && !this.gone) this.s.close(); }

  // ---------- what he says
  /** Read at the next step while it works. Until then takeBack() gets it out again. */
  send(content, uuid = crypto.randomUUID()) { this.wait.push({ uuid, content: typeof content === "string" ? [{ type: "text", text: content }] : content }); if (!this.busy) this.next(); return uuid; }
  async takeBack(uuid) { if (this.going?.l.some((x) => x.uuid === uuid)) await Promise.race([this.going.end, new Promise((r) => setTimeout(r, 1500))]);      // (on its way: it has arrived, or it waits again)
    const i = this.wait.findIndex((x) => x.uuid === uuid); if (i >= 0) { this.wait.splice(i, 1); return true; } return false; }
  input(l) { const notes = this.notes.splice(0); return [...(notes.length ? [`<kural_note>\n${notes.join("\n")}\n</kural_note>`] : []).map((text) => ({ type: "text", text, text_elements: [] })), ...l.flatMap((x) => x.content).map((b) => (b.type === "image" ? { type: "image", url: `data:${b.source.media_type};base64,${b.source.data}` } : { type: "text", text: b.text, text_elements: [] }))]; }
  heard(l) { for (const x of l) { this.read.add(x.uuid); this.tell({ type: "user", isReplay: true, uuid: x.uuid }); } }
  async next() {
    const l = this.wait.splice(0); if (!l.length || this.gone) return; this.busy = true; this.bad = null; this.turn = ""; this.halt = false; const n = (this.nth = (this.nth || 0) + 1); if (this.stopper.signal.aborted) this.stopper = new AbortController(); this.heard(l); const compact = l.length === 1 && l[0].content.length === 1 && l[0].content[0].text === "/compact"; this.compacting = compact;
    try { if (compact) await this.s.ask("thread/compact/start", { threadId: this.thread }, 60000); else { const r = await this.s.ask("turn/start", { threadId: this.thread, model: this.o.model, input: this.input(l), ...(this.o.effort ? { effort: this.o.effort } : {}), summary: "auto", environments: [], clientUserMessageId: l[0].uuid }, 60000); if (this.busy && this.nth === n) { this.turn ||= r.turn?.id || ""; if (this.halt) this.interrupt(); } } } catch (e) { if (this.busy && this.nth === n) this.finish({ status: "failed", error: { message: e.raw || e.message } }); }
  }
  /** What he wrote meanwhile goes along before the next step. */
  async steer() { if (!this.wait.length || !this.turn || this.stopper.signal.aborted) return; const l = this.wait.splice(0); let over; const going = (this.going = { l, end: new Promise((r) => (over = r)) }); try { await this.s.ask("turn/steer", { threadId: this.thread, expectedTurnId: this.turn, input: this.input(l), clientUserMessageId: l[0].uuid }, 5000); this.heard(l); } catch (e) { this.h.log?.(`chatgpt steer: ${e.message}`); this.wait.unshift(...l); } finally { if (this.going === going) this.going = null; over(); } }
  async interrupt() { this.stopper.abort(); this.halt = true; if (this.turn && this.busy) await this.s.ask("turn/interrupt", { threadId: this.thread, turnId: this.turn }, 3000).catch(() => {}); return {}; }
  async model(m) { this.o.model = String(m).replace(/^codex:/, ""); return {}; }
  /** The questions chat.js asks Claude's program while it runs. */
  async ask({ subtype, task_id }) {
    if (subtype === "stop_task") return { stopped: this.cmds.stop(task_id) }; if (subtype !== "get_context_usage" || !this.usage?.window) return null; const { used, window } = this.usage;
    return { totalTokens: used, maxTokens: window, categories: [{ id: "messages", kind: "used", tokens: used }, { id: "free", kind: "free", tokens: Math.max(0, window - used) }] };
  }

  // ---------- what comes
  got(method, p) {
    if (method === "account/rateLimits/updated") return this.tell({ type: "rate_limit_event", codex: p.rateLimits }); if (p.threadId && this.thread && p.threadId !== this.thread) return; const i = p.item || {};
    if (method === "turn/started") { this.turn = p.turn?.id || this.turn; if (this.halt) this.interrupt(); return; }
    if ((method === "item/started" || method === "item/completed") && !FINE.has(i.type)) return this.strange(i.type);
    if (method === "item/started") { if (i.type === "reasoning") this.tell({ type: "stream_event", event: { type: "content_block_start", content_block: { type: "thinking" } } }); if (i.type === "contextCompaction") this.tell({ type: "system", subtype: "status", status: "compacting" }); return; }
    // what it thinks: its summary, or (from a model that sends none) the thinking itself; never both of one item
    if (method === "item/reasoning/summaryTextDelta") { if (this.thought.get(p.itemId) !== "raw") this.think(p.itemId, p.delta, "sum"); return; }
    if (method === "item/reasoning/summaryPartAdded") { if (this.thought.get(p.itemId) === "sum") this.think(p.itemId, "\n\n", "sum"); return; }
    if (method === "item/reasoning/textDelta") { if (this.thought.get(p.itemId) !== "sum") this.think(p.itemId, p.delta, "raw"); return; }
    if (method === "item/completed" && i.type === "reasoning") { if (!this.thought.has(i.id)) { const l = (i.summary?.length ? i.summary : i.content) || []; this.think(i.id, l.map((x) => (typeof x === "string" ? x : x?.text || "")).join("\n\n"), "sum"); } return; }
    if (method === "item/agentMessage/delta") { if (!p.delta) return; if (!this.streams.has(p.itemId)) { this.streams.add(p.itemId); this.tell({ type: "stream_event", event: { type: "content_block_start", content_block: { type: "text" } } }); } return this.tell({ type: "stream_event", event: { type: "content_block_delta", delta: { type: "text_delta", text: p.delta } } }); }
    if (method === "item/completed") { if (i.type === "agentMessage" && (i.text || this.streams.has(i.id))) this.assistant([{ type: "text", text: i.text || "" }]); if (i.type === "contextCompaction") this.tell({ type: "system", subtype: "compact_boundary", compact_metadata: { trigger: this.compacting ? "manual" : "auto" } }); return; }
    if (method === "thread/tokenUsage/updated") { const u = p.tokenUsage || {}; this.usage = { used: u.last?.totalTokens || 0, window: u.modelContextWindow || this.usage?.window || 0, all: Math.max(0, (u.total?.inputTokens || 0) - (u.total?.cachedInputTokens || 0)) + (u.total?.outputTokens || 0) }; return; }
    if (method === "error") { if (p.willRetry) { const i = p.error?.codexErrorInfo; this.tell({ type: "system", subtype: "api_retry", error_status: i && typeof i === "object" ? Object.values(i)[0]?.httpStatusCode ?? null : 503 }); } else this.bad = p.error; return; }
    if (method === "turn/completed") this.finish(p.turn || {});
  }
  think(id, text, how) { if (!text) return; this.thought.set(id, how); this.tell({ type: "stream_event", event: { type: "content_block_delta", delta: { type: "thinking_delta", thinking: text } } }); }
  assistant(content) { this.tell({ type: "assistant", message: { role: "assistant", model: this.o.model, content, ...(this.usage ? { usage: { input_tokens: this.usage.used, ...(this.usage.all ? { kural_all: this.usage.all } : {}) } } : {}) } }); }
  /** Something ran that is no tool of Kural's: with these options that can't be. Nobody asked the policy, so it ends at once. */
  strange(type) { if (this.bad?.strange) return; this.h.log?.(`chatgpt: codex did "${type}" by itself: stopped`); this.bad = { strange: true, message: `OpenAI's program did something that Kural did not check (${type}). Kural stopped it.` }; const t = this.bad.message; this.kill(); this.end({ stderr: t }); }
  /** The end of an answer. After Stop a command may still be ending: what it changed belongs to this answer, so its last hook comes first. */
  async finish(turn) {
    if (!this.busy || this.ending) return; this.ending = true; this.turn = ""; this.stopper.abort(); let t; await Promise.race([this.line, new Promise((r) => { t = setTimeout(r, 2000); })]); clearTimeout(t); this.ending = false; this.over(turn);
  }
  over(turn) {
    this.busy = false; const ok = turn.status === "completed" && !this.bad, stopped = turn.status === "interrupted"; this.stopper = new AbortController(); this.streams.clear(); this.thought.clear(); if (!ok) this.wait = [];
    if (ok && this.usage) this.assistant([]); this.tell({ type: "result", subtype: ok ? "success" : "error_during_execution", is_error: !ok, result: "", ...(ok ? {} : { errors: [stopped ? "Stopped." : say(this.bad || turn.error)] }), modelUsage: { [this.o.model]: { contextWindow: this.usage?.window || 0 } } }); this.compacting = false; if (this.wait.length) this.next();
  }

  // ---------- a tool
  /** One after the other, as the model asked for them: what one changes the next one sees. */
  call(p) { const stop = this.stopper.signal, r = this.line.then(() => this.tool(p, stop)); this.line = r.catch(() => {}); return r; }
  async tool(p, stop) {
    const back = (text, ok = false, pics = []) => ({ success: ok, contentItems: [{ type: "inputText", text: text || "(nothing)" }, ...pics.map((x) => ({ type: "inputImage", imageUrl: `data:${x.type};base64,${x.data}` }))] }), over = () => this.gone || stop.aborted, name = p.tool, T = Object.hasOwn(TOOLS, name) && !this.o.without?.includes(name) ? TOOLS[name] : null, id = `gpt-${crypto.randomUUID()}`;
    if (over() || (p.threadId && p.threadId !== this.thread)) return back("The user pressed Stop."); if (!T || p.namespace) return back(`There is no tool ${name}.`); let input; try { input = check(name, p.arguments, this.o.cwd); } catch (e) { return back(e.message); }
    const hook = { session_id: this.o.session, cwd: this.o.cwd, tool_name: name, tool_input: input, tool_use_id: id }, done = async (text, ok, pics = []) => { this.tell({ type: "user", message: { role: "user", content: [{ type: "tool_result", tool_use_id: id, is_error: !ok, content: [{ type: "text", text }, ...pics.map((x) => ({ type: "image", source: { type: "base64", media_type: x.type, data: x.data } }))] }] } }); await this.steer(); return back(text, ok, pics); };
    this.assistant([{ type: "tool_use", id, name, input }]);
    // the policy first. Only a clear yes runs anything; a mistake in Kural is a no
    let v; try { v = (await this.h.pre({ hook_event_name: "PreToolUse", ...hook })) || {}; } catch (e) { this.h.log?.(`chatgpt pre: ${e.stack}`); return done("Kural could not check this, so it does not run.", false); } if (over()) return back("The user pressed Stop."); if (v.decision === "deny") return done(v.reason || "Kural does not allow this.", false); let use = v.input || input;
    if (v.decision !== "allow") { const a = new AbortController(), halt = () => a.abort(); stop.addEventListener("abort", halt); let r; try { r = await this.h.permission({ subtype: "can_use_tool", tool_name: name, input: use, tool_use_id: id }, a.signal); } catch (e) { this.h.log?.(`chatgpt permission: ${e.stack}`); r = { message: "Kural could not ask the user." }; } finally { stop.removeEventListener("abort", halt); } if (r?.allow !== true) return done(r?.message || "The user said no.", false); use = r.input || use; }
    let r = null, bad = ""; if (over()) bad = "Stopped."; else try { r = await T.run(use, { id, cwd: this.o.cwd, signal: stop, cmds: this.cmds, seen: this.seen, team: this.o.team, web: this.o.web, strange: () => this.o.strange?.() || [] }); } catch (e) { bad = e.message || "It did not work."; }
    let more = ""; try { more = await this.h.post?.({ hook_event_name: bad ? "PostToolUseFailure" : "PostToolUse", ...hook, tool_input: use, ...(bad ? { error: over() ? "" : bad, is_interrupt: over() } : { tool_response: r.response }) }, !!bad); } catch (e) { this.h.log?.(`chatgpt post: ${e.stack}`); }
    if (over()) return back("The user pressed Stop."); if (typeof more !== "string") more = ""; return bad ? done([bad, more].filter(Boolean).join("\n\n"), false) : done([r.text, more, v.context].filter(Boolean).join("\n\n"), true, r.pics);
  }
}
module.exports = { ChatGPT, OFF, FINE };
