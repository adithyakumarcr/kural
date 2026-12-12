// Does an AI's tool call touch Kural Remote's keys (~/.kural/remote: the bot's token, the unlock secret, who is
// paired)? permission-policy.js asks you first when it does, in every mode, Auto too (no vscode). Best effort for
// commands: a command can always find a way to read a file it doesn't name.

const os = require("os");
const path = require("path");
const { within, real } = require("../paths");

function make({ home = os.homedir() } = {}) {
  const dir = path.join(home, ".kural", "remote");
  const kural = path.join(home, ".kural");
  const expand = (p) => String(p).replace(/^~(?=$|[\\/])/, home).replace(/^\$\{?HOME\}?(?=$|[\\/])/, home);
  // A file or folder inside Remote's folder (links followed).
  const touches = (file) => !!file && within(expand(file), [dir]);
  // A folder that contains Remote's folder: a search that walks it (Grep, Glob, find, rg) reads the keys too.
  const walksInto = (folder) => !!folder && within(dir, [expand(folder)]);
  // A command that names Remote's folder, or ~/.kural with a wildcard or on its own. $HOME, ~ and the real path count.
  const named = (command) => {
    const c = String(command || "").replace(/\$\{?HOME\}?/g, home).replace(/(^|[\s"'=:])~(?=[\\/]|\s|$)/g, `$1${home}`);
    const forms = new Set([dir, real(dir)].map((d) => d.replace(/\\/g, "/")));
    const flat = c.replace(/\\/g, "/");
    if ([...forms].some((d) => flat.includes(d))) return true;
    if (/\.kural\/+remote\b/.test(flat)) return true;
    // ~/.kural alone, or with a wildcard after it (~/.kural/*/config.json, ~/.kural/r*).
    const k = kural.replace(/\\/g, "/").replace(/[.*+?^${}()|[\]]/g, "\\$&");
    return new RegExp(`${k}(?=$|[\\s"';|&)]|/+(\\s|$|[*?[{]|[^\\s/]*[*?[{]))`).test(flat);
  };
  return { dir, touches, walksInto, named };
}

module.exports = { make };
