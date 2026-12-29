// The model on this computer for Tab completion, through Ollama (ollama.com): is it there, ask it, fetch it.
// Why: Claude over the internet needs half a second and more for a suggestion, a small model on the graphics card well
// under a tenth. Nothing is downloaded and nothing is started without his click (index.js).
const fs = require("fs"), path = require("path"), os = require("os"), { spawn, execFile } = require("child_process");
const F = require("./fim"), { held, HELD } = require("../core/hold");

const MODELS = [{ id: "qwen2.5-coder:1.5b-base", size: "1 GB" }, { id: "qwen2.5-coder:3b-base", size: "2 GB" }];
const KEEP_ALIVE = "10m";      // loaded while he writes; ten minutes after the last suggestion the memory is free again
const LATE = 120;              // ms: after this, the whole lines that are there are shown
const CALM = 260;              // ms: the same where he has put the cursor and types nothing: a whole function instead of its first line
const ROOM = 6144;             // MiB of free graphics memory from which the larger model is offered too

/** How a Mac opens the app that this program lies in (the app puts a link into /usr/local/bin), or null: not in one, or not at the usual address, which the app doesn't know of. */
const opener = (bin, u, platform = process.platform) => { if (platform !== "darwin" || u.host !== "127.0.0.1:11434") return null; try { bin = fs.realpathSync(bin); } catch { /* as it is */ } const m = /^(.*\/Ollama\.app)\//.exec(bin); return m ? ["/usr/bin/open", ["-g", "-j", "-a", m[1]]] : null; };
/** Apple's chips share the memory with the graphics: room for the larger model from 16 GB. */
const apple = (arch, bytes) => arch === "arm64" && bytes >= 16 * 2 ** 30;

/** o: {url, bin, vram} for tests; else Ollama's usual address and program. */
module.exports = (o = {}, log = () => {}) => {
  const base = () => (o.url || process.env.KURAL_TEST_OLLAMA || "http://127.0.0.1:11434").replace(/\/$/, "");
  const call = (p, body, signal) => fetch(base() + p, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal } : { signal });
  let current = null;      // the one request that may run: Ollama does them one after the other, so an old one only delays

  function program() {
    const set = o.bin ?? process.env.KURAL_TEST_OLLAMA_BIN;
    if (set !== undefined) return set;
    const name = process.platform === "win32" ? "ollama.exe" : "ollama";
    const dirs = [...String(process.env.PATH || "").split(path.delimiter), "/usr/local/bin", "/usr/bin", "/opt/homebrew/bin", "/Applications/Ollama.app/Contents/Resources", path.join(os.homedir(), "Applications/Ollama.app/Contents/Resources"), path.join(os.homedir(), "AppData/Local/Programs/Ollama")];
    return dirs.filter(Boolean).map((d) => path.join(d, name)).find((f) => fs.existsSync(f)) || "";
  }
  /** -> {state: ready|nomodel|stopped|missing, model} */
  async function look(want) {
    let names;
    try { const r = await call("/api/tags", null, AbortSignal.timeout(900)); if (!r.ok) throw new Error(String(r.status)); names = ((await r.json()).models || []).map((m) => m.name); }
    catch { return { state: program() ? "stopped" : "missing", model: "" }; }
    const fim = names.filter((n) => /^qwen2\.5-coder(:|$)/.test(n)).sort((a, b) => /base/.test(b) - /base/.test(a) || a.localeCompare(b));
    const model = fim.find((n) => n === want) || fim.find((n) => n === MODELS[0].id) || fim[0] || "";
    return { state: model ? "ready" : "nomodel", model };
  }
  function only() { current?.abort(); return (current = new AbortController()); }

  /** -> {text} ("" when nothing fits) | {error} | {cancelled: true}. ask: what fim.js prompt() takes; calm: he put the cursor there and waits. */
  async function complete(model, ask, signal) {
    let r = await one(model, ask, signal); const start = F.again(ask, r); if (start) r = await one(model, { ...ask, start }, signal);
    delete r.raw; return r;
  }
  async function one(model, ask, signal) {
    const ctl = only(), stop = () => ctl.abort(), t0 = Date.now();
    if (signal.aborted) return { cancelled: true };
    signal.addEventListener("abort", stop);
    const late = setTimeout(() => ctl.abort("slow"), 6000);
    let text = "", cut = false, done = null;
    try {
      const { block, open } = F.size(ask);
      const r = await call("/api/generate", { model, raw: true, stream: true, keep_alive: KEEP_ALIVE, prompt: F.prompt(ask), options: F.options(block, open) }, ctl.signal);
      if (!r.ok) return { error: (await r.text().catch(() => "")) || `Ollama answered ${r.status}` };
      let rest = ""; const dec = new TextDecoder();
      read: for await (const chunk of r.body) {
        const lines = (rest + dec.decode(chunk, { stream: true })).split("\n"); rest = lines.pop();
        for (const l of lines.filter(Boolean)) {
          const m = JSON.parse(l); if (m.error) return { error: m.error };
          text += m.response || "";
          if (m.done) { cut = m.done_reason === "length"; break read; }
          // what is there is the answer. The abort only tells Ollama to stop; it also breaks this loop with an error, and that must
          // not look as if somebody had taken the question back: every comment and every empty line stayed without an answer
          if (F.enough(text, ask, Date.now() - t0 >= (ask.calm ? CALM : LATE))) { [text, cut] = F.ended(text, ask); done = { text: F.tidy(text, ask, cut), raw: text }; ctl.abort(); return done; }
        }
      }
      return { text: F.tidy(text, ask, cut), raw: text };
    } catch (e) {
      if (done) return done;
      if (signal.aborted || (ctl.signal.aborted && ctl.signal.reason !== "slow")) return { cancelled: true };
      return { error: ctl.signal.reason === "slow" ? "no answer in time" : e.message };
    } finally { clearTimeout(late); signal.removeEventListener("abort", stop); if (current === ctl) current = null; }
  }
  /** One line of a terminal (line.js): it goes on writing from `prompt` up to the end of the line. -> {text} | {error} | {cancelled} */
  async function line(model, prompt, signal) {
    if (signal.aborted) return { cancelled: true };
    const ctl = only(), stop = () => ctl.abort(), late = setTimeout(() => ctl.abort("slow"), 6000); signal.addEventListener("abort", stop);
    try {
      const r = await call("/api/generate", { model, raw: true, stream: false, keep_alive: KEEP_ALIVE, prompt, options: { ...F.options(false), num_predict: 72 } }, ctl.signal);
      return r.ok ? { text: String((await r.json()).response || "") } : { error: `Ollama answered ${r.status}` };
    } catch (e) { return ctl.signal.aborted && ctl.signal.reason !== "slow" ? { cancelled: true } : { error: ctl.signal.reason === "slow" ? "no answer in time" : e.message }; }
    finally { clearTimeout(late); signal.removeEventListener("abort", stop); if (current === ctl) current = null; }
  }
  /** Loads the model and reads this file's beginning into it, before the first key. Never in the way of a suggestion. */
  async function warm(model, ask) {
    if (current) return;
    const ctl = only();
    try { await (await call("/api/generate", { model, raw: true, stream: false, keep_alive: KEEP_ALIVE, prompt: F.prompt(ask), options: { ...F.options(false), num_predict: 1 } }, ctl.signal)).text(); }
    catch { /* a suggestion came, or Ollama went */ }
    finally { if (current === ctl) current = null; }
  }
  const unload = (model) => { current?.abort(); return call("/api/generate", { model, keep_alive: 0 }, AbortSignal.timeout(3000)).then((r) => r.text()).catch(() => {}); };

  /** Downloads a model. more(percent). -> "" when done, else what went wrong; null when he stopped it. */
  async function pull(model, more, signal) {
    if (held(o.url || process.env.KURAL_TEST_OLLAMA)) return HELD;
    try {
      const r = await call("/api/pull", { model, stream: true }, signal);
      if (!r.ok) return plain(await r.text().catch(() => `${r.status}`));
      let rest = "", done = false; const dec = new TextDecoder(), parts = new Map();
      for await (const chunk of r.body) {
        const lines = (rest + dec.decode(chunk, { stream: true })).split("\n"); rest = lines.pop();
        for (const l of lines.filter(Boolean)) {
          const m = JSON.parse(l); if (m.error) return plain(m.error);
          if (m.status === "success") done = true;
          if (m.total) { parts.set(m.digest || m.status, [m.completed || 0, m.total]); const [got, all] = [...parts.values()].reduce((a, b) => [a[0] + b[0], a[1] + b[1]]); more(Math.floor((100 * got) / all)); }
        }
      }
      return done ? "" : "The download broke off.";
    } catch (e) { if (signal.aborted) return null; log(`tab: download: ${e.cause?.message || e.message}`); return plain(e.cause?.code || e.message); }
  }
  const plain = (t) => (/no space/i.test(t) ? "The disk is full." : /ENOTFOUND|ETIMEDOUT|dial tcp|lookup|network|registry/i.test(t) ? "ollama.com can’t be reached. Are you online?" : /ECONNRE|terminated|fetch failed/i.test(t) ? "Ollama stopped answering." : String(t).replace(/^\{"error":"|"\}\s*$/g, "").slice(0, 160));

  /** Starts an installed Ollama. It goes on when Kural ends, as if he had started it. */
  async function start() {
    const bin = program(); if (!bin || held(o.bin ?? process.env.KURAL_TEST_OLLAMA_BIN)) return false;
    const u = new URL(base()), app = opener(bin, u);      // a Mac's app: then its icon is in the menu bar, and he can quit it there
    try { (app ? spawn(app[0], app[1], { detached: true, stdio: "ignore" }) : spawn(bin, ["serve"], { detached: true, stdio: "ignore", windowsHide: true, env: { ...process.env, OLLAMA_HOST: u.host } })).on("error", (e) => log(`tab: ${e.message}`)).unref(); } catch (e) { log(`tab: ${e.message}`); return false; }
    for (let i = 0; i < 50; i++) { await new Promise((r) => setTimeout(r, 200)); if ((await look()).state !== "stopped") return true; }
    return false;
  }
  /** Is there room for the larger model on the graphics card? */
  function roomy() {
    const set = o.vram ?? process.env.KURAL_TEST_VRAM;
    if (set !== undefined) return Promise.resolve(Number(set) >= ROOM);
    if (process.platform === "darwin") return Promise.resolve(apple(process.arch, os.totalmem()));
    return new Promise((done) => execFile("nvidia-smi", ["--query-gpu=memory.free", "--format=csv,noheader,nounits"], { timeout: 3000, windowsHide: true }, (e, out) => done(!e && Math.max(...String(out).trim().split("\n").map(Number)) >= ROOM)));
  }
  return { look, complete, line, warm, unload, pull, start, roomy, stop: () => current?.abort() };
};
module.exports.MODELS = MODELS;
module.exports.WAYS = ["auto", "local", "claude", "off"];
Object.assign(module.exports, { opener, apple });
