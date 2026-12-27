// What Gemini's program may do while it helps in a chat: look at the copies in its own folder, make pictures, nothing else. agy runs this file
// before each of its tools (.agents/hooks.json in that folder, never his own settings) and waits for the answer. Any doubt is a no.
//   node agy-hook.js <its folder> <a file for the note where agy keeps its pictures>
const fs = require("fs"), path = require("path");
const LOOK = /^(view_file|view_file_outline|read_file|list_dir|list_files|find_by_name|grep_search)$/, SAFE = /^(task_boundary|notify_user|command_status)$/;
// (native: on Windows the other one keeps the letters as they were asked for, c: is not C: then)
const inside = (p, dir) => { try { const r = fs.realpathSync.native(p), d = fs.realpathSync.native(dir); return r === d || r.startsWith(d + path.sep); } catch { return false; } };
/** Every text in the call that is a path must lie in one of the folders. */
function allowed(name, args, dirs) {
  if (SAFE.test(name)) return true; const paths = (v, k = "") => (typeof v === "string" ? (/path|file|dir|image/i.test(k) && !/name$/i.test(k) ? [v] : /^([~/\\]|[A-Za-z]:[\\/]|file:|\.\.)/.test(v) && !/\s/.test(v) ? [v] : []) : v && typeof v === "object" ? Object.entries(v).flatMap(([j, x]) => paths(x, Array.isArray(v) ? k : j)) : []);
  const l = paths(args || {}); if (name !== "generate_image" && (!LOOK.test(name) || !l.length)) return false; return l.every((p) => dirs.some((d) => d && inside(path.resolve(dirs[0], p), d)));
}
module.exports = { allowed };
if (require.main === module) {
  const [dir, note] = process.argv.slice(2), say = (ok) => { process.stdout.write(`${JSON.stringify(ok ? { decision: "allow", allow_tool: true } : { decision: "deny", reason: "Only the task and the files in this folder are yours here.", allow_tool: false })}\n`); process.exit(0); };
  let b = ""; process.stdin.on("data", (d) => (b += d)); process.stdin.on("error", () => say(false)); setTimeout(() => say(false), 8000);
  process.stdin.on("end", () => { try { const m = JSON.parse(b), c = m.toolCall || {}; fs.writeFileSync(note, JSON.stringify({ pictures: String(m.artifactDirectoryPath || "") }), { mode: 0o600 }); say(allowed(String(c.name || ""), c.args, [dir, m.artifactDirectoryPath])); } catch { say(false); } });
}
