#!/usr/bin/env node
// Stands in for `claude -p` with stream-json: answers by what the request holds, and writes each one down.
const fs = require("fs");
const args = process.argv.slice(2), arg = (n) => args[args.indexOf(n) + 1];
const log = (o) => { if (process.env.FAKE_QUICK_LOG) fs.appendFileSync(process.env.FAKE_QUICK_LOG, JSON.stringify(o) + "\n"); };
if (args[0] === "--version") { console.log("2.1.326 (Claude Code)"); process.exit(0); }
if (args[0] === "auth") { console.log(JSON.stringify({ loggedIn: true })); process.exit(0); }
if (process.env.FAKE_QUICK_BROKEN) { process.stderr.write("broken on purpose\n"); process.exit(3); }
log({ start: true, args, cwd: process.cwd() });
const out = (o) => process.stdout.write(JSON.stringify(o) + "\n");
const result = (text, is_error = false) => out({ type: "result", subtype: "success", is_error, result: text });
let buf = "", pending = null;
process.stdin.on("data", (d) => {
  buf += d;
  for (let i; (i = buf.indexOf("\n")) >= 0;) {
    const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1);
    if (m.type === "control_request") {
      if (pending) { clearTimeout(pending); pending = null; out({ type: "result", subtype: "error_during_execution", is_error: true, result: "" }); }
      out({ type: "control_response", response: { subtype: "success", request_id: m.request_id } }); continue;
    }
    const q = m.message.content;
    if (q === "/clear") { result(""); continue; }
    log({ ask: q, model: arg("--model") });
    const text = q.includes("<CURSOR>") ? "<insert>xs)</insert>" : q.startsWith("EDIT") ? "<code>\n    return 2\n</code>" : "It returns two.";
    const go = () => {
      pending = null; out({ type: "stream_event", event: { type: "content_block_delta", delta: { type: "text_delta", text } } });
      if (q.includes("NOT LOGGED")) result("Not logged in. Please run /login", true); else result(text);
    };
    if (q.includes("SLOW")) pending = setTimeout(go, 30000); else if (process.env.FAKE_QUICK_DELAY) setTimeout(go, +process.env.FAKE_QUICK_DELAY); else go();
  }
});
process.stdin.on("end", () => process.exit(0));
