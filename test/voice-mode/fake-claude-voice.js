#!/usr/bin/env node
// A stand-in for Claude Code in voice mode's end-to-end tests (setting "kural.claudePath" points here). It plays three
// parts, told apart by how Kural starts it:
//   - Get started's checks: --version, `auth status` (logged in), a probe with no input, a test question.
//   - The voice talker: started with a system prompt that mentions "voice assistant". Replies come from the JSON file
//     $FAKE_VOICE_SCRIPT ([{match: "<regex>", reply: "<text>", firstMs?}], first match on the message's <now> part wins) or a default; streamed in
//     small pieces like --include-partial-messages, after `firstMs` (default 150 ms).
//   - The chat's Claude (a delegated job): "delete" asks permission for a Bash command and reports what happened;
//     "refactor" reads a file (a tool step), works for $FAKE_VOICE_JOB_MS (default 3000) and reports; anything else is
//     echoed ("You said: …"). Echoes each message first with --replay-user-messages, like Claude Code.
// Every request is appended to $FAKE_VOICE_LOG (JSON lines), so a test can see what reached "Claude".
const fs = require("fs");
const args = process.argv.slice(2);
const logReq = (o) => { if (process.env.FAKE_VOICE_LOG) try { fs.appendFileSync(process.env.FAKE_VOICE_LOG, JSON.stringify({ t: Date.now(), ...o }) + "\n"); } catch { /* test only */ } };

if (args[0] === "--version") { console.log("2.1.300 (Claude Code)"); process.exit(0); }
if (args[0] === "auth" && args[1] === "status") {
  console.log(JSON.stringify({ loggedIn: true, authMethod: "claude.ai", apiProvider: "firstParty", email: "tester@example.com", orgName: "Tester's Organization", subscriptionType: "pro" }));
  process.exit(0);
}
if (!args.includes("-p")) { console.log("fake claude"); process.exit(0); }

const out = (o) => process.stdout.write(JSON.stringify(o) + "\n");
const argOf = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const model = `claude-${argOf("--model") || "sonnet"}-9-9`;
const session = argOf("--session-id") || argOf("--resume") || "s";
let system = argOf("--system-prompt") || "";
const spf = argOf("--system-prompt-file");
if (spf) try { system += fs.readFileSync(spf, "utf8"); } catch { /* none */ }
const talker = /voice assistant/i.test(system);
const script = (() => { try { return JSON.parse(fs.readFileSync(process.env.FAKE_VOICE_SCRIPT, "utf8")); } catch { return []; } })();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let inited = false, queue = Promise.resolve(), current = null, nextReq = 1;
const pendingPerm = new Map();

const textOf = (m) => { const c = m.message && m.message.content; return typeof c === "string" ? c : (c || []).filter((b) => b.type === "text").map((b) => b.text).join("\n"); };

async function stream(text, firstMs, ask) {
  await sleep(firstMs);
  if (ask.stopped) return false;
  out({ type: "stream_event", event: { type: "message_start", message: { model } }, session_id: session });
  out({ type: "stream_event", event: { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } }, session_id: session });
  for (let i = 0; i < text.length; i += 8) {
    if (ask.stopped) return false;
    out({ type: "stream_event", event: { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: text.slice(i, i + 8) } }, session_id: session });
    await sleep(15);
  }
  out({ type: "stream_event", event: { type: "content_block_stop", index: 0 }, session_id: session });
  out({ type: "assistant", message: { model, role: "assistant", content: [{ type: "text", text }] }, session_id: session });
  return true;
}
const result = (text, err) => out({ type: "result", subtype: err ? "error_during_execution" : "success", is_error: !!err, result: text, session_id: session, duration_ms: 10 });

function permission(tool, input) {
  const id = `perm-${nextReq++}`;
  out({ type: "control_request", request_id: id, request: { subtype: "can_use_tool", tool_name: tool, input, tool_use_id: `tu-${id}` } });
  return new Promise((r) => pendingPerm.set(id, r));
}

async function answer(text, ask) {
  logReq({ role: talker ? "talker" : "chat", text, model });
  if (talker) {
    // (Kural's talker sends the conversation, the job and then <now>: what to answer. Rules match <now> only.)
    const now = (/<now>([\s\S]*?)<\/now>/.exec(text) || [null, text])[1];
    const hit = script.find((s) => new RegExp(s.match, "i").test(now));
    const reply = hit ? hit.reply : "Sure. Here is a short answer for you.";
    const ok = await stream(reply, hit && hit.firstMs !== undefined ? hit.firstMs : 150, ask);
    return result(ok ? reply : "", !ok);
  }
  // (Only the chat's own Claude, the one Kural answers permissions for, does tool steps: a chat title helper gets the
  // same words and must just answer.)
  const chat = args.includes("--permission-prompt-tool");
  if (chat && /delete/i.test(text)) {
    const input = { command: "rm -f notes-old.txt", description: "Delete notes-old.txt" };
    out({ type: "assistant", message: { model, role: "assistant", content: [{ type: "tool_use", id: "tu-del", name: "Bash", input }] }, session_id: session });
    const r = await permission("Bash", input);
    const allowed = r && r.behavior === "allow";
    logReq({ role: "chat", permission: "Bash", allowed });
    out({ type: "user", message: { role: "user", content: [{ type: "tool_result", tool_use_id: "tu-del", content: allowed ? "" : "The user declined.", is_error: !allowed }] }, session_id: session });
    const said = allowed ? "Deleted notes-old.txt." : "Okay, I didn't delete anything.";
    await stream(said, 50, ask);
    return result(said);
  }
  if (chat && /refactor/i.test(text)) {
    const input = { file_path: "src/tokenizer.js" };
    out({ type: "assistant", message: { model, role: "assistant", content: [{ type: "tool_use", id: "tu-read", name: "Read", input }] }, session_id: session });
    await sleep(300);
    out({ type: "user", message: { role: "user", content: [{ type: "tool_result", tool_use_id: "tu-read", content: "function parse() {}" }] }, session_id: session });
    const total = Number(process.env.FAKE_VOICE_JOB_MS) || 3000;
    for (let t = 0; t < total && !ask.stopped; t += 100) await sleep(100);
    if (ask.stopped) return result("", true);
    const said = "I split parse() into two smaller functions:\n\n```js\nfunction parse(src) { return tokens(src).map(node); }\n```";
    await stream(said, 50, ask);
    return result(said);
  }
  const said = `You said: ${text}`;
  await stream(said, 30, ask);
  return result(said);
}

let buf = "";
process.stdin.on("data", (d) => {
  buf += d;
  for (let i; (i = buf.indexOf("\n")) >= 0;) {
    const line = buf.slice(0, i); buf = buf.slice(i + 1);
    let m; try { m = JSON.parse(line); } catch { continue; }
    if (m.type === "control_response" && m.response && pendingPerm.has(m.response.request_id)) {
      const r = pendingPerm.get(m.response.request_id); pendingPerm.delete(m.response.request_id); r(m.response.response); continue;
    }
    if (m.type === "control_request") {
      const sub = m.request && m.request.subtype;
      if (sub === "interrupt" && current) current.stopped = true;
      out({ type: "control_response", response: { subtype: "success", request_id: m.request_id, response: sub === "initialize" ? { commands: [], models: [], pid: process.pid } : {} } });
      continue;
    }
    if (m.type !== "user") continue;
    const text = textOf(m);
    if (text.trim() === "/clear") { queue = queue.then(() => result("")); continue; }
    if (!inited) { inited = true; out({ type: "system", subtype: "init", model, session_id: session, mcp_servers: [] }); }
    if (args.includes("--replay-user-messages")) out({ type: "user", isReplay: true, message: m.message, session_id: session });
    queue = queue.then(() => { current = { stopped: false }; return answer(text, current); }).catch(() => {});
  }
});
process.stdin.on("end", () => queue.then(() => process.exit(0)));
