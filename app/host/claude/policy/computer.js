// The other computer a chat works on (host/devices): may this call run there? permission-policy.js asks here first, nobody else decides it.
//
//                        it can move something                       nothing can move there
//   command, write       the held key, every time, in Agent and Auto  Agent: a card every time. Auto: runs
//   read, list           a card every time, in every mode             a card once in a chat. Auto: runs. A secret file: a card every time
//   Plan                 commands and writes are refused              the same
//
// There is no "always" for commands and writes. (README, rules that don't bend, 1 and 4.)
const path = require("path"), { dangerous } = require("./danger"), { isSecret } = require("../../core/secrets");
const TOOL = /^mcp__device__(run_command|read_file|write_file|list_dir)$/;
/** A device file is no file: only to open the port of a drive can start something. "../dev/x" and "/proc/self/root/dev/x" are the same. */
const port = (p) => /(^|\/)(dev|sys|proc)(\/|$)/.test(path.posix.normalize(String(p || "")));

/** null: no tool of it. it: {id, name, moves, read: he allowed reading in this chat} or null when the chat works on none. */
function onComputer(tool, input = {}, mode, it) {
  const m = TOOL.exec(tool); if (!m) return null; if (!it) return { deny: true, message: "This chat does not work on another computer. The user can choose one with + in the chat box." };
  const what = m[1], reads = what === "read_file" || what === "list_dir", changes = !reads || (what === "read_file" && port(input.path)), computer = { id: it.id, name: it.name }, why = (...l) => ({ risky: { why: l.filter(Boolean).join(" ") } });
  if (changes) {
    if (mode !== "agent" && mode !== "auto") return { deny: true, message: `Plan mode runs nothing and changes nothing on ${it.name}.` }; const danger = what === "run_command" ? dangerous(input.command, "/")?.why || "" : "";
    if (it.moves !== false) return { ask: true, remote: true, computer, to: { l: [it.name], open: false }, ...why(`${it.name} can move something.`, danger) }; return mode === "auto" ? { allow: true } : { ask: true, computer, ...(danger ? why(danger) : {}) };
  }
  const secret = what === "read_file" && isSecret(input.path); if (it.moves !== false) return { ask: true, computer, ...(secret ? { secret: true, ...why("This file may hold a password.") } : {}) };
  if (mode === "auto") return { allow: true }; if (secret) return { ask: true, computer, secret: true, ...why("This file may hold a password.") }; return it.read ? { allow: true } : { ask: true, computer, once: true };
}
module.exports = { onComputer, TOOL };
