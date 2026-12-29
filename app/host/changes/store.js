// The content of files: kept as blobs in <data>/blobs by their hash (0600), so nothing a chat replaced is ever gone, and written
// back so that nobody's work is lost: only when the file still is what was read, and whole or not at all.
//
// A "snap" is what stood at a place: null (nothing), {h, m, z} (content, mode, size), + b (binary), + l (a link, its target is
// the content), or {x: 1, z, sig} = not kept: over 10 MB, a folder, a device. That one can be listed but never undone.
const fs = require("fs"), path = require("path"), crypto = require("crypto"), { execFile } = require("child_process"), { merge } = require("./merge"), { again, againSoon } = require("../core/files");
const BIG = 10 << 20, fsp = fs.promises;

module.exports = (data, git = async () => "git") => {
  const dir = path.join(data, "blobs"), tmp = path.join(data, "tmp"), seen = new Map(), known = new Map(); fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); fs.mkdirSync(tmp, { recursive: true, mode: 0o700 });
  const blob = (h) => path.join(dir, h.slice(0, 2), h);
  /** Content into the store. safe: on the disk before it returns, also when the power goes. */
  function put(buf, safe) {
    const h = crypto.createHash("sha256").update(buf).digest("hex"), f = blob(h); try { const now = new Date(); fs.utimesSync(f, now, now); if (fs.statSync(f).size === buf.length) return h; } catch { /* a new one */ }
    const t = path.join(tmp, crypto.randomBytes(8).toString("hex")); try { fs.mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 }); const fd = fs.openSync(t, "wx", 0o600); try { fs.writeFileSync(fd, buf); if (safe) fs.fsyncSync(fd); } finally { fs.closeSync(fd); } again(() => fs.renameSync(t, f)); } catch (e) { fs.rmSync(t, { force: true }); throw Object.assign(e, { copy: true }); } return h;      // writeSync may write a part on a full disk and say nothing
  }
  /** A copy that is not whole is no copy: better an error than half a file in the place of his. */
  const get = (s) => { if (!s?.h) return Buffer.alloc(0); let b = null; try { b = fs.readFileSync(blob(s.h)); } catch (e) { if (e.code !== "ENOENT") throw e; } if (!b || (s.z !== undefined && b.length !== s.z)) throw Object.assign(new Error("Kural’s copy of this file is damaged. Nothing was written."), { why: "copy" }); return b; }; let room = 0; const short = new Map() /* small texts stay in memory: one look at 900 files asks for each a dozen times, and a text never changes under its hash */,
    text = (s) => { if (!s?.h || !(s.z <= 16384)) return get(s).toString("latin1"); let t = short.get(s.h); if (t === undefined || t.length !== s.z) { short.set(s.h, (t = get(s).toString("latin1"))); room += t.length; while (short.size > 12000 || room > 40e6) { const [h, o] = short.entries().next().value; short.delete(h); room -= o.length; } } return t; };
  const sigOf = (st) => `${st.ino}:${st.size}:${st.mtimeNs}:${st.ctimeNs}`, isBin = (b) => b.subarray(0, 8000).includes(0);
  const make = (buf, m, more = {}) => ({ h: put(buf), m, z: buf.length, ...(isBin(buf) ? { b: 1 } : {}), ...more }), ofText = (t, m = 0o644) => make(Buffer.from(t, "latin1"), m);
  /** What stands at a place now. light: only size and times (there are too many files to keep them all). held: on Windows a file that somebody has open for himself is waited for. */
  async function snap(file, { safe = false, light = false, held = safe } = {}) {
    let st; try { st = await fsp.lstat(file, { bigint: true }); } catch (e) { if (e.code === "ENOENT" || e.code === "ENOTDIR") return null; throw e; }
    const m = Number(st.mode & 0o777n), z = Number(st.size), sig = sigOf(st); if (st.isSymbolicLink()) { const buf = Buffer.from(await fsp.readlink(file)); return { h: put(buf), m: 0o777, z: buf.length, l: 1 }; }
    if (!st.isFile() || z > BIG || light) return { x: 1, m, z, sig, ...(st.isFile() ? {} : { d: 1 }) };
    const old = seen.get(file); if (old?.sig === sig && fs.statSync(blob(old.s.h), { throwIfNoEntry: false })?.size === old.s.z) return old.s; const read = () => fsp.readFile(file), buf = await (held ? againSoon(read) : read()), s = { h: put(buf, safe), m, z: buf.length, ...(isBin(buf) ? { b: 1 } : {}) };
    // a file that was written this very moment can change again within the same tick of the clock: not remembered
    if (Date.now() - Number(st.mtimeMs) > 50 && buf.length === z) { seen.set(file, { sig, s }); if (seen.size > 20000) seen.delete(seen.keys().next().value); } return s;
  }
  /** Windows has no x bit: what stands on the disk says nothing about it, only Git does. */
  const noX = () => process.platform === "win32", run = (s) => !!(s.m & 0o100), same = (a, b) => a === b || (!!a && !!b && (a.x || b.x ? !!a.x && a.sig === b.sig : a.h === b.h && !a.l === !b.l && (!!a.l || noX() || run(a) === run(b))));

  /**
   * Puts `to` where `from` stands. false when something else stands there by now: nothing is written then.
   * near: a folder on the same disk for the new file until it is whole (the repository's .git), so no watcher sees half of it.
   */
  async function write(file, from, to, near) {
    if (to?.x || from?.x) return false; const here = async () => same(await snap(file), from); if (!(await here())) return false; if (same(from, to)) return true;
    if (!to) return againSoon(async () => { if (!(await here())) return false; await fsp.unlink(file); return true; }); await fsp.mkdir(path.dirname(file), { recursive: true });
    const mode = from && !from.l ? (from.m & ~0o111) | (run(to) ? 0o100 | ((from.m >> 2) & 0o011) : 0) : to.m, st = from && !from.l ? await fsp.stat(file) : null;
    if (!to.l && st && (st.nlink > 1 || (process.getuid && st.uid !== process.getuid()))) { const buf = get(to), old = get(from); try { await fsp.writeFile(file, buf); } catch (e) { await fsp.writeFile(file, old).catch(() => {}); throw e; } await fsp.chmod(file, mode).catch(() => {}); return true; }   // a new file in its place would break the hard link, or change the owner
    for (const d of [near, path.dirname(file)].filter(Boolean)) {
      const t = path.join(d, `.kural-${crypto.randomBytes(6).toString("hex")}`);
      try { if (to.l) await fsp.symlink(get(to).toString(), t); else { await fsp.writeFile(t, get(to), { flag: "wx", mode: 0o600 }); await fsp.chmod(t, mode); } if (await againSoon(async () => { if (!(await here())) return false; await fsp.rename(t, file); return true; })) return true; await fsp.unlink(t); return false; }
      catch (e) { await fsp.unlink(t).catch(() => {}); if (e.code !== "EXDEV" && d !== near) throw e; }
    }
    return false;
  }

  const gitMerge = async (b, o, t) => { const g = await git(); return !g ? null : new Promise((done) => execFile(g, ["merge-file", "-p", "-q", blob(o.h), blob(b.h), blob(t.h)], { cwd: data, encoding: "latin1", maxBuffer: 64 << 20, timeout: 20000 }, (e, out) => done(e ? null : out))); };
  /**
   * base -> ours and base -> theirs for whole files. {to: snap, clash: 0 | n}. Undo: base = with the change, ours = now, theirs = before.
   * how: merge.js. gone "clash": ours has no such file although base had one: that is a question (a commit), not an answer (an undo).
   */
  async function three(b, o, t, { how = "ours", hint = null, gone = "keep" } = {}) {
    if (same(o, b)) return { to: t, clash: 0 }; if (same(t, b) || same(o, t)) return { to: o, clash: 0 }; const no = { to: how === "theirs" ? t : o, clash: 1 };
    if ([b, o, t].some((s) => s?.x)) return { to: o, clash: 1 }; if (!o) return gone === "clash" ? no : { to: null, clash: 0 }; if ([b, o, t].some((s) => s?.b || s?.l)) return b && t && b.h === t.h && !o.l && !t.l ? { to: { ...o, m: t.m }, clash: 0 } : no;
    const key = [b?.h, o.h, t?.h, o.m, t?.m, b?.m, how, hint?.h].join(), old = known.get(key); if (old) return old; const x = text(b), y = text(o), z = text(t); let r = merge(x, y, z, { how, hint: hint ? text(hint) : null });
    if (r.clash && b && t) { const g = await gitMerge(b, o, t); if (g !== null) r = { text: g, clash: 0 }; }
    if (!b) r.clash ||= 1;                        // a file that is new, and there is one: always a question. One that goes away stays with the lines somebody else added
    const m = b && t && run(b) !== run(t) && run(o) === run(b) ? t.m : o.m, res = { to: r.text === "" && !t ? null : ofText(r.text, m), clash: r.clash }; known.set(key, res); if (known.size > 10000) known.delete(known.keys().next().value); return res;
  }

  /** Blobs nobody speaks of any more and that are older than two days. Once a day, at the start. */
  function clean(used) {
    const mark = path.join(dir, "cleaned"), old = Date.now() - 2 * 864e5; try { if (Date.now() - fs.statSync(mark).mtimeMs < 864e5) return; } catch { /* never yet */ } const u = used(); if (!u) return;
    for (const d of fs.readdirSync(dir)) if (/^[0-9a-f]{2}$/.test(d)) for (const h of fs.readdirSync(path.join(dir, d))) { const f = path.join(dir, d, h); if (!u.has(h) && fs.statSync(f).mtimeMs < old) fs.unlinkSync(f); } for (const t of fs.readdirSync(tmp)) if (fs.statSync(path.join(tmp, t)).mtimeMs < old) fs.rmSync(path.join(tmp, t), { recursive: true, force: true }); fs.writeFileSync(mark, "");
  }
  return { put, get, text, snap, same, write, three, make, ofText, blob, clean, tmp, run, noX };
};
