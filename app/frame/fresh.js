// VS Code keeps what it read of its built-in extensions, and takes it for right while its own version, commit and the folder's time are the same.
// Kural's change more often than VS Code: after an installation by hand it ran with the old description and asked, in red, to reload the window.
const fs = require("fs"), path = require("path");
/** At the start, before the first workbench: another build than last time -> what was kept goes, and is read once more. */
module.exports = ({ user, data, app }) => {
  const note = path.join(data, "build.txt"); let now = "", was = "";
  try { const s = fs.statSync(path.join(app, "../../product.json")); now = `${JSON.parse(fs.readFileSync(path.join(app, "package.json"), "utf8")).version} ${Math.round(s.mtimeMs)} ${s.size}`; } catch { return false; }
  try { was = fs.readFileSync(note, "utf8"); } catch { /* the first start */ } if (was === now) return false;
  const d = path.join(user, "CachedProfilesData"); let l = []; try { l = fs.readdirSync(d); } catch { /* nothing was kept */ }
  try { for (const p of l) fs.rmSync(path.join(d, p, "extensions.builtin.cache"), { force: true }); fs.writeFileSync(note, now); } catch { /* next time */ } return true;
};
