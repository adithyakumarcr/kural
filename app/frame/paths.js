// How a path is written. VS Code writes a drive with a small letter (URI.fsPath: "c:\a"), Windows and Kural's host with a large one ("C:\a"),
// and small and large letters mean the same there. Whoever compares the two has to know that.
const path = require("path"), fs = require("fs");
module.exports = (platform = process.platform) => {
  const win = platform === "win32", P = win ? path.win32 : path.posix, drive = (f, how) => (win ? f.replace(/^[a-z]:/i, (d) => d[how]()) : f);
  const same = (a, b) => { const l = [a, b].map((f) => (win ? P.resolve(f).toLowerCase() : P.resolve(f))); return l[0] === l[1]; }, has = (l, f) => l.some((x) => same(x, f));
  return {
    same, has,
    /** Each one once. */
    once: (l) => l.filter((f, i) => !has(l.slice(0, i), f)),
    /** From VS Code, for the page and the host. */
    ours: (f) => drive(f, "toUpperCase"),
    /** Which of them are there. A drive that doesn't answer counts as there: whoever opens it says more about it. */
    split: async (l, ms = 1500) => { const no = await Promise.all(l.map((f) => Promise.race([fs.promises.stat(f).then(() => false, (e) => /^(ENOENT|ENOTDIR)$/.test(e.code)), new Promise((r) => setTimeout(r, ms, false))]))); return { there: l.filter((_, i) => !no[i]), missing: l.filter((_, i) => no[i]) }; },
    /** For what VS Code compares with its own. */
    theirs: (f) => drive(f, "toLowerCase"),
  };
};
