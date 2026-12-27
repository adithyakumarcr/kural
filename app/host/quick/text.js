// Text in the project's files for the search box: VS Code's own ripgrep, hits as they come, at most MAX of them. What git
// ignores stays out, and so does every file that may hold a password (core/secrets.js). Links are not followed.
const cp = require("child_process"), path = require("path");
const { isSecret } = require("../core/secrets");

const MAX = 30, PER_FILE = 3, SHOWN = 160, MS = 5000;

/** One line of rg --json -> {line, col, len, text, at}: col in the line, at in the part that is shown. */
function hit(d) {
  const whole = String(d.lines.text ?? "").replace(/\r?\n$/, ""), m = d.submatches[0], bytes = Buffer.from(whole);
  const col = bytes.subarray(0, m.start).toString().length, len = bytes.subarray(m.start, m.end).toString().length;
  const lead = whole.length - whole.trimStart().length, from = col - lead > SHOWN / 2 ? col - 40 : lead, text = whole.slice(from, from + SHOWN);
  return { line: d.line_number, col, len, text: (from > lead ? "…" : "") + text, at: col - from + (from > lead ? 1 : 0) };
}

/** o: {rg, repos: [{id, dir}], q, signal, more(hits)} -> all hits [{path: "repo/…", line, col, len, text, at}] */
function search(o) {
  const q = String(o.q || "").trim(); if (q.length < 2 || !o.repos.length || o.signal?.aborted) return Promise.resolve([]);
  return new Promise((done) => {
    const all = []; let batch = [], rest = "", later = null, over = false;
    const flush = () => { clearTimeout(later); later = null; if (batch.length && !o.signal?.aborted) o.more?.(batch); batch = []; };
    const p = cp.spawn(o.rg || process.env.KURAL_RG || "rg", ["--json", "--fixed-strings", "--smart-case", "--hidden", "--no-config", "--no-messages", "--max-count", String(PER_FILE), "--max-filesize", "1M", "--glob", "!.git", "--glob", "!node_modules", "-e", q, "--", ...o.repos.map((r) => r.dir)], { stdio: ["ignore", "pipe", "ignore"], windowsHide: true });
    const end = () => { if (over) return; over = true; clearTimeout(timer); o.signal?.removeEventListener("abort", end); p.kill(); flush(); done(all); };
    const timer = setTimeout(end, MS); o.signal?.addEventListener("abort", end);
    p.stdout.setEncoding("utf8");
    p.stdout.on("data", (s) => {
      const lines = (rest + s).split("\n"); rest = lines.pop(); if (rest.length > 4e6) rest = "";
      for (const l of lines) {
        if (over || all.length >= MAX) break;
        let m; try { m = JSON.parse(l); } catch { continue; }
        const d = m.data, file = d?.path?.text; if (m.type !== "match" || !file || !d.lines.text || !d.submatches.length) continue;
        const repo = o.repos.find((r) => file.startsWith(r.dir + path.sep)); if (!repo) continue;
        const sub = file.slice(repo.dir.length + 1).split(path.sep).join("/"); if (isSecret(sub)) continue;
        const h = { path: `${repo.id}/${sub}`, ...hit(d) }; all.push(h); batch.push(h);
      }
      if (all.length >= MAX) return end();
      if (batch.length) later ||= setTimeout(flush, 20);
    });
    p.on("error", end); p.on("close", end);
  });
}
module.exports = { search, hit, MAX };
