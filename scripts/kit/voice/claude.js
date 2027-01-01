#!/usr/bin/env node
// The kit's Claude, with a talker whose answers are rules: $FAKE_DIR/talk.json [[regex, answer]], choose.json [[regex, json]]; what it was asked: talk.jsonl
const fs = require("fs"), path = require("path"), args = process.argv.slice(2), arg = (n) => { const i = args.indexOf(n); return i < 0 ? "" : args[i + 1]; }, D = process.env.FAKE_DIR, MAIN = path.join(__dirname, "../../../app/host/claude/test/fake-claude.js");
const read = (n) => { try { return fs.readFileSync(arg(n), "utf8"); } catch { return arg(n.replace("-file", "")); } }, sys = read("--system-prompt-file"), kind = /^You are Kural's voice/.test(sys) ? "talk" : /^You choose what a spoken sentence/.test(sys) ? "choose" : "";
if (!kind) { process.argv[1] = MAIN; require(MAIN); return; }
const has = (n) => fs.existsSync(path.join(D, n)), rules = (n) => { try { return JSON.parse(fs.readFileSync(path.join(D, n), "utf8")); } catch { return []; } }, out = (o) => process.stdout.write(`${JSON.stringify(o)}\n`), wait = (ms) => new Promise((r) => setTimeout(r, ms)), words = (m) => (typeof m === "string" ? m : m.filter((b) => b.type === "text").map((b) => b.text).join("\n"));
const TALK = [["finished>", "$END"], ["\\b(add|change|fix|refactor|run|rename|write|look at the page)\\b", "I’ll start that. <work>$SAID</work>"], ["what.*(going on|chat doing|happening)|how far", "$STATE"], ["", "Half a second is enough. The timer starts when the valve opens."]];
let no = 0;
async function one(m) {
  if (m.type === "control_request") { no++; out({ type: "control_response", response: { subtype: "success", request_id: m.request_id, response: {} } }); return out({ type: "result", subtype: "error_during_execution", is_error: true, result: "" }); }
  if (m.type !== "user") return; const q = words(m.message.content), me = ++no; if (q === "/clear") return out({ type: "result", subtype: "success", result: "" }); fs.appendFileSync(path.join(D, "talk.jsonl"), `${JSON.stringify({ kind, q })}\n`);
  if (has("offline")) { await wait(300); return out({ type: "result", subtype: "success", is_error: true, result: "API Error: Unable to connect to API (ENOTFOUND)" }); }
  if (has("limit")) { await wait(300); return out({ type: "result", subtype: "success", is_error: true, result: "Claude AI usage limit reached|1799999999" }); }
  if (has("out")) { await wait(300); return out({ type: "result", subtype: "success", is_error: true, result: "Not logged in · Please run /login" }); }
  const said = kind === "talk" ? /<said>([\s\S]*?)<\/said>/.exec(q)?.[1].trim() ?? (/<finished>/.test(q) ? "finished>" : "") : JSON.parse(/^Sentence: (.*)$/m.exec(q)?.[1] || '""'); if (!said) return out({ type: "result", subtype: "success", is_error: false, result: "" });
  let t = [...rules(`${kind}.json`), ...(kind === "talk" ? TALK : [["", '{"chat":true}']])].find(([r]) => new RegExp(r, "i").test(said))[1];
  const end = /What Claude wrote at the end:\n([\s\S]*?)\n<\/finished>/.exec(q)?.[1] || "", state = /^The chat ".*$/m.exec(q)?.[0] || "", step = /^Its last step: (.*)$/m.exec(q)?.[1] || "";
  t = t.replace("$END", () => `It is done. ${end.split("\n")[0].slice(0, 200)}`).replace("$SAID", () => said.replace(/^Run /, "run ").replace(/[.?]$/, "")).replace("$STATE", () => (/works now/.test(state) ? `It is still working. ${step ? `Right now: ${step}` : ""}` : /waits/.test(state) ? "It waits for you. A card is open." : "Nothing runs right now."));
  if (kind === "choose") { await wait(700); if (me === no) { out({ type: "stream_event", event: { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: t } } }); out({ type: "result", subtype: "success", is_error: false, result: t }); } return; }
  await wait(+(rules("wait.json").ms || 500)); for (const w of t.match(/\S+\s*/g)) { if (me !== no) return; out({ type: "stream_event", event: { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: w } } }); await wait(25); } if (me === no) out({ type: "result", subtype: "success", is_error: false, result: t });
}
let buf = ""; process.stdin.on("data", (d) => { buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); one(m); } }); process.stdin.on("end", () => process.exit(0));
