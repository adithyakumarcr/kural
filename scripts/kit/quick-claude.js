#!/usr/bin/env node
// The kit's Claude (app/host/claude/test/fake-claude.js) that also answers the short questions of the editor: Ctrl+K (change, ask), Tab and the commit
// message, by what they hold. KURAL_CLAUDE=<this file>. In the words of Ctrl+K: "slow" waits 6 s, "broken" answers in the wrong form, "same" changes nothing.
// The file $FAKE_DIR/offline: no network, as the real one does it (it tries again and again). $FAKE_DIR/quick.jsonl: what was asked.
const fs = require("fs"), path = require("path"), args = process.argv.slice(2), arg = (n) => { const i = args.indexOf(n); return i < 0 ? "" : args[i + 1]; };
const MAIN = path.join(__dirname, "../../app/host/claude/test/fake-claude.js");
const system = (() => { try { return fs.readFileSync(arg("--system-prompt-file"), "utf8"); } catch { return arg("--system-prompt"); } })();
const kind = /code-editing engine/.test(system) ? "edit" : /autocomplete engine/.test(system) ? "tab" : /quick question about code/.test(system) ? "ask" : /You write one Git commit message/.test(system) ? "commit" : "";
if (!kind) { process.argv[1] = MAIN; require(MAIN); return; }
const D = process.env.FAKE_DIR, has = (n) => fs.existsSync(path.join(D, n)), log = (o) => fs.appendFileSync(path.join(D, "quick.jsonl"), `${JSON.stringify(o)}\n`);
const out = (o) => process.stdout.write(`${JSON.stringify(o)}\n`), words = (m) => (typeof m === "string" ? m : m.filter((b) => b.type === "text").map((b) => b.text).join("\n"));
function answer(q) {
  if (kind === "tab") { const line = /<CURSOR>/.test(q) ? q.slice(0, q.indexOf("<CURSOR>")).split("\n").at(-1) : ""; return `<insert>${/^\s*#\s*$/.test(line) ? "what the lines below do" : /\($/.test(line) ? "value)" : line.trim() ? " # from Claude" : "print(1)"}</insert>`; }
  if (kind === "commit") return /<already_suggested>/.test(q) ? "Rework the pre-flow and its limits" : `Change ${[...q.matchAll(/^file (\S+)/gm)].map((m) => path.basename(m[1])).slice(0, 3).join(", ")}`;
  if (kind === "ask") return `It is about **${/File: (\S+)/.exec(q)?.[1].split("/").pop()}**: ${q.split("\n").pop()}\n\n\`\`\`python\nmax(0.0, min(MAX_S, value))\n\`\`\``;
  const region = q.split("<<<REGION START>>>\n")[1].split("\n<<<REGION END>>>")[0], say = q.split("\nInstruction: ")[1].split("\n")[0], other = /Write it differently/.test(q);
  if (/broken/.test(say)) return "Sure, here you are."; if (/same/.test(say)) return `<code>\n${region}\n</code>`;
  if (!region.trim()) return `<code>\ndef made():\n    """${say}"""\n    return ${other ? 2 : 1}\n</code>`;
  const l = region.split("\n"), pad = /^\s*/.exec(l[0])[0]; return `<code>\n${pad}# ${other ? "again: " : ""}${say.slice(0, 60)}\n${l.join("\n")}\n</code>`;
}
let buf = "", open = null;
process.stdin.on("data", (d) => { buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); one(m); } }); process.stdin.on("end", () => process.exit(0));
function one(m) {
  if (m.type === "control_request") { if (open) { clearTimeout(open); clearInterval(open); open = null; out({ type: "result", subtype: "error_during_execution", is_error: true, result: "" }); } return out({ type: "control_response", response: { subtype: "success", request_id: m.request_id, response: {} } }); }
  if (m.type !== "user") return; const q = words(m.message.content); if (q === "/clear") return out({ type: "result", subtype: "success", result: "" });
  log({ kind, q }); if (has("offline")) { const gap = [600, 1000, 2400, 4000, 8000, 16000, 32000]; const again = (n) => { if (n > 7) { open = null; return out({ type: "result", subtype: "success", is_error: true, result: "API Error: Unable to connect to API (ENOTFOUND)" }); } out({ type: "system", subtype: "api_retry", attempt: n, max_retries: 10, error_status: null }); open = setTimeout(() => again(n + 1), gap[n - 1]); }; again(1); return; }
  const t = answer(q); open = setTimeout(() => { open = null; out({ type: "stream_event", event: { type: "content_block_delta", delta: { type: "text_delta", text: t } } }); out({ type: "result", subtype: "success", is_error: false, result: t }); }, /slow/.test(q.slice(-400)) ? 6000 : kind === "tab" ? 500 : 900);
}
