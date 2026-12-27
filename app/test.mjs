// Runs the tests of Kural 2: all, or the files and patterns named. Everything a test leaves lies in one folder that goes away with the run
// (not on a Mac: its temp folder's name is long already, and a socket's path may have 104 letters). A test that never ends is ended after three minutes, and a file that keeps something open after its last test at once.
import { spawnSync } from "node:child_process"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const here = import.meta.dirname, all = ["protocol/test/*.test.*js", "host/test/*.test.*js", "host/*/test/*.test.*js", "../bridge/test/*.test.*js", "ui/test/*.test.*js", "frame/test/*.test.js"];
const named = process.argv.slice(2), env = { ...process.env }, tmp = process.platform === "darwin" ? "" : fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "kt-"));
if (tmp) env.TMPDIR = env.TEMP = env.TMP = tmp;
/** Windows starts no script as a program, and the stand-ins for Claude, Codex, agy and ssh are scripts: files that need one can't run there. They are named, not passed over in silence. */
const scripted = (f, seen = new Set()) => { if (seen.has(f)) return false; seen.add(f); let t = ""; try { t = fs.readFileSync(f, "utf8"); } catch { return false; } return /fake-\w+\.js/.test(t) || [...t.matchAll(/["'](\.\.?\/[^"']*)["']/g)].some(([, r]) => /(^|\/)test\/|^\.\/[\w-]+(\.m?js)?$/.test(r) && ["", ".js", ".mjs"].some((e) => { const g = path.resolve(path.dirname(f), r + e); return /[\\/]test[\\/]/.test(g) && scripted(g, seen); })); };
let files = named.length ? named : all;
if (process.platform === "win32" && !named.length) { const l = all.flatMap((g) => fs.globSync(g, { cwd: here })), out = l.filter((f) => scripted(path.join(here, f))); files = l.filter((f) => !out.includes(f)); console.log(`Not on Windows, their stand-ins are scripts: ${out.length} of ${l.length} files\n  ${out.join("\n  ")}`); }
const many = Math.max(2, Math.min(8, Math.floor(os.availableParallelism() / 2)));
const r = spawnSync(process.execPath, ["--test", `--test-concurrency=${many}`, "--test-timeout=180000", "--test-force-exit", ...files], { cwd: named.length ? process.cwd() : here, stdio: "inherit", env });
if (tmp) try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* somebody still holds a file: the system empties its temp folder */ }
process.exit(r.status ?? 1);
