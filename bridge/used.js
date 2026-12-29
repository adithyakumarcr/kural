// What he used before, for the terminal's suggestions: the commands of this window, and those his shell itself keeps in its file (which is only
// read). They are only shown to him: of the shell's file nothing is ever sent, and a line that may hold a password isn't even shown.
const fs = require("fs"), os = require("os"), path = require("path"), { secretLine } = require("./status").secrets;

const TAIL = 256 * 1024;
/** Where a shell keeps them. */
function fileOf(shell, { env = process.env, home = os.homedir(), win = process.platform === "win32" } = {}) {
  if (/^(pwsh|powershell)/i.test(shell)) return win ? path.join(env.APPDATA || path.join(home, "AppData", "Roaming"), "Microsoft", "Windows", "PowerShell", "PSReadLine", "ConsoleHost_history.txt") : path.join(env.XDG_DATA_HOME || path.join(home, ".local", "share"), "powershell", "PSReadLine", "ConsoleHost_history.txt");
  if (shell === "fish") return path.join(env.XDG_DATA_HOME || path.join(home, ".local", "share"), "fish", "fish_history");
  if (shell === "zsh") return path.join(env.ZDOTDIR || home, ".zsh_history");
  return /^(bash|gitbash|sh)$/.test(shell) ? path.join(home, ".bash_history") : "";
}
/** The lines of such a file, the oldest first. */
function linesOf(shell, text) {
  let l = String(text).split(/\r?\n/);
  if (shell === "fish") l = l.filter((x) => x.startsWith("- cmd: ")).map((x) => x.slice(7));
  else if (shell === "zsh") l = l.map((x) => x.replace(/^: \d+:\d+;/, ""));
  return l.map((x) => x.trim()).filter((x) => x && !/^#\d+$/.test(x) && ok(x));
}
const ok = (l) => l.length <= 300 && !/[\x00-\x1f\x7f\ufffd]|\\$/.test(l) && !secretLine(l);

module.exports = () => {
  const mine = [], files = new Map();      // the newest last
  async function read(shell) {
    // a copy that is only tried out leaves his own file alone
    const f = process.env.KURAL_TEST_COPY ? process.env.KURAL_TEST_HISTORY || "" : fileOf(shell); if (!f) return [];
    let h; try { h = await fs.promises.open(f); const { size } = await h.stat(), n = Math.min(size, TAIL), b = Buffer.alloc(n); await h.read(b, 0, n, size - n); const t = b.toString("utf8"); return linesOf(shell, n < size ? t.slice(t.indexOf("\n") + 1) : t); } catch { return []; } finally { await h?.close().catch(() => {}); }
  }
  return {
    ran(line) { line = String(line || "").trim(); if (!line || !ok(line)) return; const i = mine.indexOf(line); if (i >= 0) mine.splice(i, 1); mine.push(line); if (mine.length > 500) mine.shift(); },
    /** The last ones that begin like this, the newest first. Never waits: the shell's file is there from the second question on. */
    like(typed, shell, most = 3) {
      if (!files.has(shell)) { files.set(shell, []); read(shell).then((l) => files.set(shell, l)); }
      const out = [], begin = typed.trimStart(); if (begin.length < 2) return out;
      for (const l of [mine, files.get(shell)]) for (let i = l.length - 1; i >= 0 && out.length < most; i--) if (l[i].length > begin.trimEnd().length && l[i].startsWith(begin) && !out.includes(l[i])) out.push(l[i]);
      return out;
    },
  };
};
Object.assign(module.exports, { fileOf, linesOf });
