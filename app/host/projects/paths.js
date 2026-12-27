// Paths of a project: "<repo id>/<path in the repo>" <-> a place on disk. Every user of a project's files goes through here,
// so nothing gets out of a repository by "..", an absolute part or a link.
const fs = require("fs"), path = require("path");

/** The real place of a path, links followed, also for a file that is not there yet and for a link that leads nowhere. */
function real(p, depth = 0) {
  let cur = path.resolve(p); const rest = [];
  for (let i = 0; i < 128; i++) {
    try { return path.join(fs.realpathSync.native(cur), ...[...rest].reverse()); } catch { /* not there yet, or a dangling link */ }
    if (depth < 16) {
      let to = null; try { if (fs.lstatSync(cur).isSymbolicLink()) to = fs.readlinkSync(cur); } catch { /* no entry */ }
      if (to !== null) return path.join(real(path.resolve(path.dirname(cur), to), depth + 1), ...[...rest].reverse());
    }
    const up = path.dirname(cur); if (up === cur) break; rest.push(path.basename(cur)); cur = up;
  }
  return path.resolve(p);
}
/** "" when `file` is `root` itself, the way inside it, or null when it is outside. Both already real. */
function inside(root, file) {
  const r = path.relative(root, file);
  return r === ".." || r.startsWith(".." + path.sep) || path.isAbsolute(r) ? null : r;
}
/** The same folder, written by two programs: on Windows the letters of a path count the same, small or large ("c:\\" is VS Code's way). */
const samePlace = (a, b, p = path) => typeof a === "string" && typeof b === "string" && p.isAbsolute(a) && p.isAbsolute(b) && p.relative(a, b) === "";
/** A Mac keeps a name the way it was typed, often with the dots of an "ü" apart; Git says it as one letter. Git's way counts. */
const nfc = (p, platform = process.platform) => (platform === "darwin" ? p.normalize("NFC") : p), posix = (p) => nfc(p.split(path.sep).join("/"));
module.exports = { real, inside, posix, nfc, samePlace };
