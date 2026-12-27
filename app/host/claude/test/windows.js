// A small stand-in for Windows, for the policy: path is Windows' own, C:\ lies in a folder of the test. require it before what it tests.
const Module = require("module"), rfs = require("fs"), rpath = require("path"), ros = require("os"), W = rpath.win32, ROOT = rfs.realpathSync(rfs.mkdtempSync(rpath.join(ros.tmpdir(), "kural-win-")));
Object.defineProperty(process, "platform", { value: "win32" }); process.on("exit", () => rfs.rmSync(ROOT, { recursive: true, force: true }));
/** C:\a\b -> <root>/c/a/b, whatever the case of its names */
const to = (p) => { const m = typeof p === "string" && /^([a-z]):[\\/]*(.*)$/is.exec(p); if (!m) return typeof p === "string" ? p.replace(/\\/g, "/") : p; let at = `${ROOT}/${m[1].toLowerCase()}`; for (const s of m[2].split(/[\\/]/).filter(Boolean)) { let n = s; try { n = rfs.readdirSync(at).find((x) => x.toLowerCase() === s.toLowerCase()) || s; } catch { /* not there */ } at += `/${n}`; } return at; };
const back = (p) => (String(p).startsWith(`${ROOT}/c`) ? `C:\\${String(p).slice(ROOT.length + 3).replace(/\//g, "\\")}` : p);
const fs = Object.create(rfs); for (const k of Object.keys(rfs)) if (typeof rfs[k] === "function" && !/^[A-Z]/.test(k)) fs[k] = (p, ...a) => rfs[k](to(p), ...a); fs.realpathSync = Object.assign((p) => back(rfs.realpathSync(to(p))), { native: (p) => back(rfs.realpathSync(to(p))) }); fs.constants = rfs.constants;
const os = Object.create(ros); os.homedir = () => "C:\\Users\\Jo Bär"; os.tmpdir = () => "C:\\Temp"; for (const d of ["C:\\Users\\Jo Bär", "C:\\Temp"]) rfs.mkdirSync(to(d), { recursive: true });
const M = { fs, path: W, os }, was = Module._load; Module._load = function (n, ...r) { const k = String(n).replace(/^node:/, ""); return Object.hasOwn(M, k) ? M[k] : was.call(this, n, ...r); };
module.exports = { fs, os, path: W, to, ROOT };
