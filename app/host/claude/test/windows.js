// A small stand-in for Windows, for the policy: path is Windows' own, C:\ lies in a folder of the test. require it before what it tests.
const Module = require("module"), rfs = require("fs"), rpath = require("path"), ros = require("os"), W = rpath.win32, ROOT = rfs.realpathSync.native(rfs.mkdtempSync(rpath.join(ros.tmpdir(), "kural-win-")));
Object.defineProperty(process, "platform", { value: "win32" }); process.on("exit", () => rfs.rmSync(ROOT, { recursive: true, force: true }));
/** C:\a\b -> <root>/c/a/b, whatever the case of its names */
const to = (p) => { const m = typeof p === "string" && /^([a-z]):[\\/]*(.*)$/is.exec(p); if (!m) return typeof p === "string" ? p.replace(/\\/g, "/") : p; let at = `${ROOT}/${m[1].toLowerCase()}`; for (const s of m[2].split(/[\\/]/).filter(Boolean)) { let n = s; try { n = rfs.readdirSync(at).find((x) => x.toLowerCase() === s.toLowerCase()) || s; } catch { /* not there */ } at += `/${n}`; } return at; };
// (this runs on Windows itself, too: there the folder of the test has backslashes of its own)
const sl = (p) => String(p).replace(/\\/g, "/"), back = (p) => (sl(p).toLowerCase().startsWith(`${sl(ROOT)}/c`.toLowerCase()) ? `C:\\${sl(p).slice(ROOT.length + 3).replace(/\//g, "\\")}` : p);
const TWO = /^(rename|copyFile|cp|link)(Sync)?$/, fs = Object.create(rfs); for (const k of Object.keys(rfs)) if (typeof rfs[k] === "function" && !/^[A-Z]/.test(k)) fs[k] = (p, ...a) => rfs[k](to(p), ...(TWO.test(k) ? [to(a[0]), ...a.slice(1)] : a)); Object.defineProperty(fs, "promises", { value: Object.create(rfs.promises) }); for (const k of Object.keys(rfs.promises)) if (typeof rfs.promises[k] === "function") fs.promises[k] = (p, ...a) => rfs.promises[k](to(p), ...(TWO.test(k) ? [to(a[0]), ...a.slice(1)] : a));
// (realpathSync without .native keeps the letters as they were asked for)
fs.realpathSync = Object.assign((p) => { const r = back(rfs.realpathSync(to(p))), a = W.resolve(String(p)); return r.toLowerCase() === a.toLowerCase() ? a : r; }, { native: (p) => back(rfs.realpathSync(to(p))) }); fs.constants = rfs.constants;
const os = Object.create(ros); os.homedir = () => "C:\\Users\\Jo Bär"; os.tmpdir = () => "C:\\Temp"; for (const d of ["C:\\Users\\Jo Bär", "C:\\Temp"]) rfs.mkdirSync(to(d), { recursive: true });
const M = { fs, path: W, os }, was = Module._load; Module._load = function (n, ...r) { const k = String(n).replace(/^node:/, ""); return Object.hasOwn(M, k) ? M[k] : was.call(this, n, ...r); };
module.exports = { fs, os, path: W, to, ROOT };
