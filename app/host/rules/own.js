// CLAUDE.md and AGENTS.md: the programs of the AIs read them, each only some. Kural passes on the others, so that both work by the same words.
// Claude Code (seen with 2.1.358) reads in the folder it starts in CLAUDE.md, and AGENTS.md only when there is no CLAUDE.md. Of the other folders
// of a project it reads neither. ChatGPT gets both from Kural.
const fs = require("fs"), path = require("path"), { within } = require("../claude/policy/paths"), { secretAt } = require("../claude/policy/plain");
const NAMES = ["AGENTS.md", "CLAUDE.md"], LONG = 32000;
function text(dir, name) { const f = path.join(dir, name); try { if (!within(f, [dir]) || secretAt(f, [dir]) || !fs.statSync(f).isFile() || fs.statSync(f).size > 1 << 20) return ""; return fs.readFileSync(f, "utf8").trim(); } catch { return ""; } }
/** Those of a folder that its own program reads: names. */
function reads(ai, dir, first) { if (ai !== "claude" || !first) return []; const c = text(dir, "CLAUDE.md"); return c ? ["CLAUDE.md", ...(/(^|\s)@(\.\/)?AGENTS\.md\b/m.test(c) ? ["AGENTS.md"] : [])] : ["AGENTS.md"]; }
/** dirs: folders whose authors he trusts, the one the AI starts in first -> [{f: "folder/CLAUDE.md", t}], none twice. */
function pass(ai, dirs) {
  const l = [], had = new Set(); dirs.forEach((d, i) => { for (const n of reads(ai, d, !i)) had.add(text(d, n)); });
  dirs.forEach((d, i) => { const by = reads(ai, d, !i); for (const n of NAMES) { const t = by.includes(n) ? "" : text(d, n); if (!t || had.has(t)) continue; had.add(t); l.push({ f: `${path.basename(d)}/${n}`, t: t.length > LONG ? `${t.slice(0, LONG)}\n(cut)` : t }); } });
  return l;
}
/** For the page: which of them a folder has. */
const has = (dir) => NAMES.filter((n) => text(dir, n));
module.exports = { pass, has, NAMES };
