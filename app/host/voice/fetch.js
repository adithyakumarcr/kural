// Getting voice ready, once: a Python of its own, the helper's packages and the models, all in <data>/voice and nowhere else
// (from 1.x: lib/voice-mode/env.js and lib/voice/assets.js). Every file is checked against files.js before it is used; the packages
// against requirements.lock. They are compiled at once (--compile-bytecode): the helper may write nothing (helper.js) and would
// translate them at every start, 0.4 s. What is there stays: a second start fetches only what is missing, a half file goes on where it stopped.
// KURAL_VOICE_PYTHON and KURAL_VOICE_MODELS point at a ready environment (development, tests).
const fs = require("fs"), os = require("os"), path = require("path"), crypto = require("crypto"), { spawn } = require("../claude/kids"), { held, HELD } = require("../core/hold");
const { FILES, uvOf, PYTHON } = require("./files"), { download, isOffline, isCaught, TooBig } = require("./net"), { killTree } = require("../claude/killtree"), { again } = require("../core/files");

const LOCK = path.join(__dirname, "helper", "requirements.lock"), WIN = process.platform === "win32";
// Python and its packages: bytes fetched (added up), bytes on the disk while it installs, and what must stay free. Linux is measured; on a Mac the
// packages are 61 MB in the index, uv and Python come on top: added up, not measured yet
const SIZE = { darwin: [100e6, 300e6] }, LINUX = [178e6, 500e6], SPARE = 200e6;
const gb = (n) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.ceil(n / 1e6)} MB`);
const hash = (file) => new Promise((ok, no) => { const h = crypto.createHash("sha256"); fs.createReadStream(file).on("error", no).on("data", (d) => h.update(d)).on("end", () => ok(h.digest("hex"))); });
const sizeOf = (f) => { try { return fs.statSync(f).size; } catch { return -1; } };
/** Bytes of a folder: how far uv is, which says nothing itself. */
function weight(dir) { let n = 0; for (const todo = [dir]; todo.length;) { const d = todo.pop(); let l = []; try { l = fs.readdirSync(d, { withFileTypes: true }); } catch { continue; } for (const e of l) { const p = path.join(d, e.name); if (e.isDirectory()) todo.push(p); else if (e.isFile()) n += Math.max(0, sizeOf(p)); } } return n; }

module.exports = ({ dir, env = process.env, files = FILES, uv = uvOf(), log = () => {}, free = (d) => { try { const s = fs.statfsSync(d); return s.bavail * s.bsize; } catch { return Infinity; } }, exec, platform = process.platform, release = os.release(), patience = 20000 }) => {
  const [PACKAGES, UNPACKED] = SIZE[platform] || LINUX;
  const models = path.join(dir, "models"), venv = path.join(dir, "python-env"), py = WIN ? path.join(venv, "Scripts", "python.exe") : path.join(venv, "bin", "python"), mark = path.join(venv, ".kural"), stamp = path.join(models, ".checked");
  const lock = () => crypto.createHash("sha256").update(fs.readFileSync(LOCK)).digest("hex"), ready = () => env.KURAL_VOICE_PYTHON || "";
  const read = (f) => { try { return fs.readFileSync(f, "utf8"); } catch { return ""; } };
  const packed = () => read(mark) === lock() && fs.existsSync(py), at = (f) => path.join(models, f.file);
  /** The files whose hash was right once, with their size and date: hashing half a GB at every start would take seconds. */
  let seen = null; const known = () => (seen ||= (() => { try { return JSON.parse(read(stamp) || "{}"); } catch { return {}; } })()), sign = (f) => { try { const s = fs.statSync(at(f)); return `${s.size} ${Math.floor(s.mtimeMs)} ${f.sha256}`; } catch { return ""; } };
  const good = (f) => { const s = sign(f); return !!s && known()[f.file] === s; }, keep = (f) => { known()[f.file] = sign(f); fs.writeFileSync(stamp, JSON.stringify(seen), { mode: 0o600 }); };

  /** Everything is there. */
  const have = () => !!ready() || (packed() && files.every(good));
  const where = () => { const m = env.KURAL_VOICE_MODELS || models; return { python: ready() || py, whisper: path.join(m, "whisper"), smartTurn: path.join(m, "smart-turn", "smart-turn-v3.2-cpu.onnx"), supertonic: path.join(m, "supertonic") }; };

  function run(file, args, signal, more = {}) {
    if (exec) return exec(file, args, more);
    return new Promise((ok, no) => {
      const p = spawn(file, args, { ...more, stdio: ["ignore", "pipe", "pipe"] }); let out = ""; const add = (d) => { out = (out + d).slice(-4000); }, stop = () => killTree(p); p.stdout.on("data", add); p.stderr.on("data", add); signal?.addEventListener("abort", stop);
      p.on("error", no); p.on("close", (code) => { signal?.removeEventListener("abort", stop); if (signal?.aborted) no(signal.reason); else if (code) no(Object.assign(new Error(`${path.basename(file)} ${args[0]}: ${out.trim().split("\n").slice(-4).join(" ")}`), { out })); else ok(); });
    });
  }
  /** On a Mac uv calls install_name_tool for the Python it fetched. Without Apple's developer tools that is a program that only opens the window
   *  "install the command line tools". Kural starts this Python and never links to it, so one that does nothing is enough. */
  async function tools(e, signal) {
    if (platform !== "darwin") return e; try { await run("/usr/bin/xcode-select", ["-p"], signal); return e; } catch (err) { if (signal?.aborted) throw err; }
    const shim = path.join(dir, "tools"); fs.mkdirSync(shim, { recursive: true, mode: 0o700 }); fs.writeFileSync(path.join(shim, "install_name_tool"), "#!/bin/sh\nexit 0\n", { mode: 0o755 }); return { ...e, PATH: `${shim}:${e.PATH || "/usr/bin:/bin"}` };
  }
  const uvEnv = () => { const e = { ...env, UV_CACHE_DIR: path.join(dir, "cache"), UV_PYTHON_INSTALL_DIR: path.join(dir, "python"), UV_PYTHON_INSTALL_BIN: "0", UV_NO_CONFIG: "1", UV_PYTHON_DOWNLOADS: "automatic", UV_NO_PROGRESS: "1", UV_LINK_MODE: "hardlink" }; for (const k of ["VIRTUAL_ENV", "PYTHONPATH", "PYTHONHOME", "ELECTRON_RUN_AS_NODE"]) delete e[k]; return e; };

  /** It breaks off in the middle: on it goes by itself, for as long as it gets further. Never got a byte: tried twice, then said. */
  async function whole(f, part, { signal, on }) {
    for (let had = Math.max(0, sizeOf(part)), until = Infinity; ;) {
      try { return await download(f.url, part, { size: f.size, signal, onProgress: on }); } catch (e) {
        if (signal?.aborted || !isOffline(e)) throw e; const n = sizeOf(part); if (n > had) { had = n; until = Date.now() + patience; } else if (until === Infinity) until = 0; else if (Date.now() > until) throw e;
        await new Promise((r) => { const t = setTimeout(r, Math.min(1500, patience / 4)); signal?.addEventListener("abort", () => { clearTimeout(t); r(); }, { once: true }); });
      }
    }
  }
  /** One file, checked. A wrong one is deleted and fetched once more from the start. */
  async function one(f, to, { signal, on }) {
    for (let twice = false; ; twice = true) {
      fs.mkdirSync(path.dirname(to), { recursive: true, mode: 0o700 }); const part = `${to}.part`;
      try { await whole(f, part, { signal, on }); } catch (e) { if (e.code === "ENOSPC") fs.rmSync(part, { force: true }); /* nobody's disk stays full for this */ if (!(e instanceof TooBig)) throw e; fs.rmSync(part, { force: true }); }
      if ((!f.size || sizeOf(part) === f.size) && await hash(part).catch(() => "") === f.sha256) { again(() => fs.renameSync(part, to)); return; }
      fs.rmSync(part, { force: true }); if (twice) throw Object.assign(new Error(path.basename(to)), { code: "WRONG" });
    }
  }
  const base = uv?.size || 17e6, arrived = () => { const n = weight(path.join(dir, "cache")) + weight(path.join(dir, "python")); return n ? base + Math.min(PACKAGES - base, n * ((PACKAGES - base) / UNPACKED)) : fs.existsSync(path.join(dir, "uv")) ? base : 0; };
  async function python({ signal, on }) {
    const u = uv, box = path.join(dir, "uv"), bin = path.join(box, WIN ? "uv.exe" : "uv"), pack = path.join(dir, u.file), e = { env: await tools(uvEnv(), signal) };
    if (!fs.existsSync(bin)) { await one(u, pack, { signal, on }); const half = `${box}.new`; for (const d of [box, half]) fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(half, { recursive: true, mode: 0o700 }); await run(platform === "win32" ? path.join(process.env.SystemRoot || "C:\\Windows", "System32", "tar.exe") : "tar", /* (the tar of Git Bash knows no .zip) */ ["-xf", pack, "-C", half, ...(u.file.endsWith(".zip") ? [] : ["--strip-components=1"])], signal); again(() => fs.renameSync(half, box)); /* whole, or not there */ fs.rmSync(pack, { force: true }); }
    const watch = setInterval(() => on(arrived() || base), 500);
    try {
      await run(bin, ["python", "install", PYTHON], signal, e); fs.rmSync(venv, { recursive: true, force: true });
      await run(bin, ["venv", "--quiet", "--python", PYTHON, "--managed-python", venv], signal, e); await run(bin, ["pip", "install", "--quiet", "--compile-bytecode", "--python", py, "--require-hashes", "-r", LOCK], signal, e);
    } finally { clearInterval(watch); }
    const held = { recursive: true, force: true, maxRetries: 10, retryDelay: 100 };      // (Windows: uv.exe has only just ended)
    fs.writeFileSync(mark, lock()); fs.rmSync(path.join(dir, "cache"), held); fs.rmSync(box, held); fs.rmSync(path.join(dir, "tools"), { recursive: true, force: true });
  }
  /** Bytes still to fetch: half files and what uv has already count as here. */
  const missing = () => (have() ? 0 : (packed() ? 0 : PACKAGES - arrived()) + files.reduce((n, f) => n + (good(f) || sizeOf(at(f)) === f.size ? 0 : f.size - Math.min(f.size, Math.max(0, sizeOf(`${at(f)}.part`)))), 0));
  /** Fetches what is missing. onProgress(bytes, of all bytes). Throws an Error whose message is a sentence for him; .stopped when he cancelled. */
  async function get({ signal, onProgress = () => {} } = {}) {
    if (ready()) return; if (files === FILES && held()) throw new Error(HELD); if (!uv) throw new Error("Voice doesn’t run on this kind of computer yet.");
    if (platform === "darwin" && parseInt(release, 10) < 23) throw new Error("Voice needs macOS 14 or newer.");      // its packages exist for no older one: said before anything is fetched
    fs.mkdirSync(models, { recursive: true, mode: 0o700 }); const total = PACKAGES + files.reduce((n, f) => n + f.size, 0); let done = 0; const on = (n) => onProgress(done + n, total);
    try {
      // (a file that is there from before but was never written down: its hash decides)
      for (const f of files) if (!good(f) && sizeOf(at(f)) === f.size && await hash(at(f)) === f.sha256) keep(f);
      const left = files.filter((f) => !good(f)), need = left.reduce((n, f) => n + f.size - Math.max(0, sizeOf(`${at(f)}.part`)), 0) + (packed() ? 0 : UNPACKED) + SPARE, room = free(dir);
      if (room < need) throw Object.assign(new Error("room"), { code: "ENOSPC", need, room });
      if (!packed()) await python({ signal, on }); done += PACKAGES; on(0);
      for (const f of files) { if (!good(f)) { await one(f, at(f), { signal, on }); keep(f); } done += f.size; on(0); }
    } catch (e) {
      if (signal?.aborted) throw Object.assign(new Error("Stopped."), { stopped: true }); if (/no space left/i.test(e.message)) try { fs.rmSync(path.join(dir, "cache"), { recursive: true, force: true }); } catch { /* the next try does it */ } log(`voice files: ${e.stack || e}`);
      throw new Error(e.code === "ENOSPC" || /no space left/i.test(e.message) ? `There is not enough room on the disk.${e.need ? ` Voice needs ${gb(e.need)}, ${gb(e.room)} are free.` : ""}` : isCaught(e) ? "The download was refused: this network, or a program on this computer, stands between Kural and the server. Try again on another network."
        : isOffline(e) ? "Voice mode isn’t complete: the internet connection is gone. What is here stays, and Kural goes on from there."
        : e.code === "WRONG" ? `A file arrived damaged (${e.message}), so Kural deleted it. Try again later.` : e.status ? `The server with the voice files doesn’t answer (${e.status}). Try again later.` : `The voice files could not be fetched: ${String((e.message === "fetch failed" && e.cause?.message) || e.message).slice(0, 200)}`);
    }
  }
  return { have, missing, where, get, dir, total: PACKAGES + files.reduce((n, f) => n + f.size, 0), remove() { seen = null; fs.rmSync(dir, { recursive: true, force: true }); } };
};
