// Voice mode's own Python and models (no vscode inside). Nothing ships with Kural: the first time you start voice mode
// (after you agree, with the size shown) Kural downloads, into <globalStorage>/voice-mode/:
//   - uv (Astral, MIT/Apache-2.0), one pinned build per platform, checked by SHA-256;
//   - with it, a Python 3.12 of its own (uv's python-build-standalone, which uv checks against the hashes built into
//     this uv version) and the helper's packages from requirements.lock, installed with --require-hashes;
//   - the listening models (listen-files.js: Whisper and Smart Turn, pinned by SHA-256), and the voice (Supertonic, the
//     same files as Listen's voice, in Listen's folder: one copy for both).
// Nothing is installed system-wide and no system Python is needed (Ubuntu doesn't ship python3-venv). For development
// and tests, KURAL_VOICE_PYTHON (+ KURAL_VOICE_MODELS) point at a ready environment instead (scripts/voice-mode/dev-env.sh).
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { execFile } = require("child_process");
const { Assets } = require("../voice/assets");
const { ENGINES } = require("../listen/assets");

const UV_VERSION = "0.13.10";
const UV = {
  "linux-x64": { file: "uv-x86_64-unknown-linux-gnu.tar.gz", size: 17113138, sha256: "bf65ac1a0af10f92c522d91ac096c7c0a39657647b155577e7836c2cbbb4526c" },
  "linux-arm64": { file: "uv-aarch64-unknown-linux-gnu.tar.gz", sha256: "14590f644805a6234ffe071154340669e38137f38e60aa9629690119704107d2" },
  "darwin-arm64": { file: "uv-aarch64-apple-darwin.tar.gz", sha256: "e419bf07533bdbf48795fc793601c834dd79db57a8c49ce8e25cfe3a8639958d" },
  "win32-x64": { file: "uv-x86_64-pc-windows-msvc.zip", sha256: "297b3881fe1adfb922becc2c1613202abb41dc83ea5ff43d472aa087ca1f8683" },
};
const PYTHON = "3.12";
const HELPER = path.join(__dirname, "helper");
const LOCK = path.join(HELPER, "requirements.lock");
const PACKAGES_MB = 150;   // Python + the helper's packages, downloaded (measured: 12 s, 460 MB on disk, 17 Dec 2026)

const platformKey = (p = process.platform, a = process.arch) => `${p}-${a}`;
const mb = (bytes) => Math.round(bytes / 1048576);
const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");

function listenFiles(sttModel) {
  try { return require("./listen-files").filesFor(sttModel); } catch { return []; }
}

// One file's download pinned without a known size: Assets wants a size, so these are checked by hash only.
function run(file, args, opts) {
  return new Promise((resolve, reject) => execFile(file, args, { maxBuffer: 16 << 20, windowsHide: true, ...opts }, (e, stdout, stderr) => {
    if (e) { e.message = `${path.basename(file)} ${args[0]}: ${(stderr || e.message).toString().trim().split("\n").slice(-3).join(" ")}`; return reject(e); }
    resolve(String(stdout));
  }));
}

class VoiceEnv {
  // dir: <globalStorage>/voice-mode · listenDir: <globalStorage>/listen (the voice's files, shared with Listen) ·
  // (download, platform, exec: stand-ins in tests)
  constructor({ dir, listenDir, log = () => {}, env = process.env, platform = platformKey(), download, exec = run }) {
    Object.assign(this, { dir, listenDir, log, procEnv: env, platform, exec });
    this.download = download;
    this.uvDir = path.join(dir, "uv");
    this.venv = path.join(dir, "venv");
    this.models = path.join(dir, "models");
  }

  // A ready environment from outside (development, tests)?
  override() {
    const py = this.procEnv.KURAL_VOICE_PYTHON;
    return py ? { python: py, models: this.procEnv.KURAL_VOICE_MODELS || null } : null;
  }

  python() {
    const o = this.override();
    if (o) return o.python;
    return process.platform === "win32" ? path.join(this.venv, "Scripts", "python.exe") : path.join(this.venv, "bin", "python");
  }

  uvBinary() { return path.join(this.uvDir, process.platform === "win32" ? "uv.exe" : "uv"); }

  listenAssets(sttModel) { return new Assets(path.join(this.models, "listen"), { files: listenFiles(sttModel), label: "Voice mode", ...(this.download ? { download: this.download } : {}) }); }
  voiceAssets() { return new Assets(this.listenDir, { files: ENGINES.supertonic.model, label: "The voice", ...(this.download ? { download: this.download } : {}) }); }

  // Where everything is, for the helper's config.
  paths(sttModel) {
    const o = this.override();
    if (o && o.models) {
      return { python: o.python, whisper: path.join(o.models, "whisper"), smartTurn: path.join(o.models, "smart-turn", "smart-turn-v3.2-cpu.onnx"),
        supertonic: path.join(o.models, "supertonic"), dev: true };
    }
    const listen = this.listenAssets(sttModel).paths();
    return { python: this.python(), whisper: path.join(this.models, "listen"), whisperFiles: listen, smartTurn: listen.smartTurn || path.join(this.models, "listen", "smart-turn-v3.2-cpu.onnx"),
      supertonic: this.listenDir, dev: false };
  }

  lockHash() { return sha256(fs.readFileSync(LOCK)); }
  packagesReady() { try { return fs.readFileSync(path.join(this.venv, ".kural-lock"), "utf8").trim() === this.lockHash() && fs.existsSync(this.python()); } catch { return false; } }

  // → {ready, parts: [{what, mb}], totalMB}
  async status(sttModel) {
    if (this.override()) return { ready: true, parts: [], totalMB: 0 };
    const parts = [];
    if (!UV[this.platform]) return { ready: false, unsupported: true, parts, totalMB: 0 };
    if (!this.packagesReady()) parts.push({ what: "Python and the voice helper's packages", mb: PACKAGES_MB + mb(UV[this.platform].size || 17e6) });
    const listen = this.listenAssets(sttModel);
    if (!(await listen.ready())) parts.push({ what: "the speech recognition models", mb: mb(listenFiles(sttModel).reduce((n, f) => n + f.size, 0)) });
    const voice = this.voiceAssets();
    if (!(await voice.ready())) parts.push({ what: "the voice", mb: mb(ENGINES.supertonic.model.reduce((n, f) => n + f.size, 0)) });
    return { ready: !parts.length, parts, totalMB: parts.reduce((n, p) => n + p.mb, 0) };
  }

  // Downloads and installs what's missing. onProgress({phase, pct}) · signal: AbortSignal.
  async install(sttModel, { onProgress = () => {}, signal } = {}) {
    if (this.override()) return;
    const u = UV[this.platform];
    if (!u) throw new Error("Voice mode isn't available for this computer yet.");
    await fs.promises.mkdir(this.dir, { recursive: true, mode: 0o700 });
    if (!this.packagesReady()) {
      onProgress({ phase: "downloading", pct: 0, what: "uv" });
      const uvFiles = [{ name: "uv", file: u.file, url: `https://github.com/astral-sh/uv/releases/download/${UV_VERSION}/${u.file}`, size: u.size, sha256: u.sha256 }];
      if (!u.size) uvFiles[0].size = await this.sizeOf(uvFiles[0].url);
      const a = new Assets(path.join(this.dir, "download"), { files: uvFiles, label: "uv", ...(this.download ? { download: this.download } : {}) });
      await a.download({ signal, onProgress: (got, total) => onProgress({ phase: "downloading", pct: Math.floor(got * 10 / total), what: "uv" }) });
      await fs.promises.rm(this.uvDir, { recursive: true, force: true });
      await fs.promises.mkdir(this.uvDir, { recursive: true });
      await this.exec("tar", ["-xf", a.paths().uv, "-C", this.uvDir, ...(u.file.endsWith(".zip") ? [] : ["--strip-components=1"])]);
      const env = this.uvEnv();
      onProgress({ phase: "installing", pct: 15, what: "Python" });
      await this.exec(this.uvBinary(), ["python", "install", PYTHON], { env });
      await fs.promises.rm(this.venv, { recursive: true, force: true });
      await this.exec(this.uvBinary(), ["venv", "--quiet", "--python", PYTHON, "--managed-python", this.venv], { env });
      onProgress({ phase: "installing", pct: 30, what: "packages" });
      await this.exec(this.uvBinary(), ["pip", "install", "--quiet", "--python", this.python(), "--require-hashes", "-r", LOCK], { env });
      await fs.promises.writeFile(path.join(this.venv, ".kural-lock"), this.lockHash());
      await fs.promises.rm(path.join(this.dir, "cache"), { recursive: true, force: true });
      await fs.promises.rm(path.join(this.dir, "download"), { recursive: true, force: true });
    }
    onProgress({ phase: "downloading", pct: 45, what: "models" });
    // (The listening models sit in subfolders, faster-whisper-<model>/ and smart-turn/: Assets makes only its own folder.)
    for (const f of listenFiles(sttModel)) await fs.promises.mkdir(path.dirname(path.join(this.models, "listen", f.file)), { recursive: true, mode: 0o700 });
    await this.listenAssets(sttModel).download({ signal, onProgress: (got, total) => onProgress({ phase: "downloading", pct: 45 + Math.floor(got * 25 / total), what: "speech models" }) });
    await this.voiceAssets().download({ signal, onProgress: (got, total) => onProgress({ phase: "downloading", pct: 70 + Math.floor(got * 30 / total), what: "the voice" }) });
    onProgress({ phase: "ready", pct: 100 });
  }

  uvEnv() {
    const env = { ...this.procEnv, UV_CACHE_DIR: path.join(this.dir, "cache"), UV_PYTHON_INSTALL_DIR: path.join(this.dir, "python"), UV_NO_CONFIG: "1",
      UV_PYTHON_DOWNLOADS: "automatic", UV_NO_PROGRESS: "1" };
    delete env.VIRTUAL_ENV; delete env.PYTHONPATH; delete env.PYTHONHOME; delete env.ELECTRON_RUN_AS_NODE;
    return env;
  }

  async sizeOf(url) {
    const r = await fetch(url, { method: "HEAD", redirect: "follow" });
    const n = Number(r.headers.get("content-length"));
    if (!(n > 0)) throw new Error("Couldn't find the download's size.");
    return n;
  }

  // Everything voice mode downloaded (not Listen's voice: Listen may use it).
  async remove() { await fs.promises.rm(this.dir, { recursive: true, force: true }); }
}

module.exports = { VoiceEnv, UV, UV_VERSION, PYTHON, LOCK, platformKey };
