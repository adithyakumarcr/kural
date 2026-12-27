// Runs the tests of Kural 2: all, or the files and patterns named. Everything a test leaves lies in one folder that goes away with the run
// (not on a Mac: its temp folder's name is long already, and a socket's path may have 104 letters). A test that never ends is ended after three minutes, and a file that keeps something open after its last test at once.
import { spawnSync } from "node:child_process"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const here = import.meta.dirname, all = ["protocol/test/*.test.*js", "host/test/*.test.*js", "host/*/test/*.test.*js", "../bridge/test/*.test.*js", "ui/test/*.test.*js", "frame/test/*.test.js"];
const named = process.argv.slice(2), env = { ...process.env }, tmp = process.platform === "darwin" ? "" : fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()) /* Windows says it with a short name, RUNNER~1, and everything Kural says of a file is the long one */, "kt-"));
if (tmp) env.TMPDIR = env.TEMP = env.TMP = tmp;
/** Windows starts no script as a program, and the stand-ins for Claude, Codex, agy and ssh are scripts: files that need one can't run there. They are named, not passed over in silence. */
const scripted = (f, seen = new Set()) => { if (seen.has(f)) return false; seen.add(f); let t = ""; try { t = fs.readFileSync(f, "utf8"); } catch { return false; } return /fake-\w+\.js/.test(t) || [...t.matchAll(/["'](\.\.?\/[^"']*)["']/g)].some(([, r]) => /(^|\/)test\/|^\.\/[\w-]+(\.m?js)?$/.test(r) && ["", ".js", ".mjs"].some((e) => { const g = path.resolve(path.dirname(f), r + e); return /[\\/]test[\\/]/.test(g) && scripted(g, seen); })); };
let files = named.length ? named : all;
if (process.platform === "win32" && !named.length) { const l = all.flatMap((g) => fs.globSync(g, { cwd: here })), out = l.filter((f) => scripted(path.join(here, f))); files = l.filter((f) => !out.includes(f)); console.log(`Not on Windows, their stand-ins are scripts: ${out.length} of ${l.length} files\n  ${out.join("\n  ")}`); }
const many = Math.max(2, Math.min(8, Math.floor(os.availableParallelism() / 2)));
// on GitHub what failed also stands on the page of the run, not only in its log
const tap = process.env.GITHUB_ACTIONS ? path.join(os.tmpdir(), `kural-tap-${process.pid}.txt`) : "", twice = tap ? ["--test-reporter=spec", "--test-reporter-destination=stdout", "--test-reporter=tap", `--test-reporter-destination=${tap}`] : [];
const r = spawnSync(process.execPath, ["--test", ...twice, `--test-concurrency=${many}`, "--test-timeout=180000", "--test-force-exit", ...files], { cwd: named.length ? process.cwd() : here, stdio: "inherit", env });
if (tmp) try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* somebody still holds a file: the system empties its temp folder */ }
if (tmp && tap.startsWith(tmp)) { /* gone with it */ } else if (tap) {
  let t = ""; try { t = fs.readFileSync(tap, "utf8"); } catch { /* nothing was written */ }
  const bad = [...t.matchAll(/^( *)not ok \d+ - (.*)\n\1  ---\n([^]*?)\n\1  \.\.\./gm)].filter((m) => !/subtestsFailed/.test(m[3])).map((m) => `${m[2]}\n${m[3].replace(/^ +/gm, "").replace(/^(duration_ms|type|code|name|severity):.*\n?/gm, "").slice(0, 440)}`);
  for (let i = 0; i < bad.length && i < 80; i += 8) console.log(`::error title=${bad.length} tests failed::${bad.slice(i, i + 8).join("\n\n").replaceAll("%", "%25").replaceAll("\r", "").replaceAll("\n", "%0A")}`);
}
process.exit(r.status ?? 1);
