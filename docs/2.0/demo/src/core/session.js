// Claude Code itself in a terminal: `claude` opens its prompt, `exit` or Ctrl C twice leaves it. Owner: code-side
// t.ai = {bye} while it is open. talk(t, text) = one line that he sends there
import { S, chat } from "./store.js"; import * as A from "./actions.js"; import { claudeState, lineOf } from "./faults.js";
const L = (c, s) => ({ c, s }), HELP = [["/clear", "Clear conversation history"], ["/cost", "Show the usage of this session"], ["/help", "Show help and available commands"], ["/login", "Sign in with your Anthropic account"], ["/model", "Set the AI model"], ["/status", "Show version, model and account"], ["/exit", "Exit"]];
export function open(t) { t.ai = { bye: false }; t.run = null; t.busy = ""; }
export function leave(t) { t.ai = null; t.busy = ""; }
/** Ctrl C: the first one asks, the second one leaves */
export function breakOff(t) { if (t.busy) { t.tok++; t.busy = ""; t.lines.push(L("dim", "  Interrupted by user")); return; } if (t.draft) { t.draft = ""; return; } if (t.ai.bye) return leave(t); t.ai.bye = true; t.lines.push(L("dim", "  Press Ctrl-C again to exit")); }
export async function talk(t, text) {
  const s = text.trim(), out = (...l) => t.lines.push(...l.map((x) => (typeof x === "string" ? L("out", x) : x))), me = ++t.tok; t.ai.bye = false; if (!s) return { ok: true, code: 0 }; t.lines.push({ c: "cmd", ai: true, s, cwd: t.dir, code: 0 }); const done = { ok: true, code: 0 };
  if (/^(\/?exit|\/?quit)$/.test(s)) { leave(t); return done; } if (s === "/clear") { t.lines.length = 0; return done; }
  if (s === "/help" || s === "?") { out(...HELP.map(([c, w]) => `  ${c.padEnd(10)}${w}`)); return done; }
  if (s === "/status") { out("  Version   2.1.90", `  cwd       ~/${t.dir}`, `  Login     ${claudeState() === "out" ? "none" : "Claude account"}`, "  Memory    CLAUDE.md"); return done; } if (s === "/cost") { out("  Total usage in this session: 0 tokens"); return done; } if (s === "/model") { out("  The model is set in Kural: the name beside the send button."); return done; }
  if (s === "/login") { if (claudeState() !== "out") { out("  You are logged in already."); return done; } out("  Opening your browser to sign in"); lineOf("login")?.run?.(); return done; } if (s[0] === "/" && !/\s/.test(s)) { out(`  Unknown command: ${s}`); return done; }
  t.busy = "claude"; await A.sleep(900); if (t.tok !== me) return done; t.busy = ""; const how = claudeState();
  if (how !== "ok") { out(L("err", how === "out" ? "  Not logged in. Run /login" : how === "limit" ? "  Claude usage limit reached. Your limit will reset at 3:40pm (Europe/Berlin)." : how === "offline" ? "  API Error: Connection error." : "  API Error 529: Overloaded.")); return done; }
  const c = chat.value; if (c && !c.draft.text.trim()) { c.draft.text = s; S.line.focus = Math.random(); out("● This stands in the chat box of Kural now. There you see each change and can undo it."); } else out("● The chat box of Kural holds another text already. Send that one first, then I can take this."); return done;
}
