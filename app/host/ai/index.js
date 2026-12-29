// The AIs beside Claude: ChatGPT (codex.js) and Gemini (agy.js), each the user's own program with their own account. Adding (OpenAI's and Google's
// installers), signing in and out, how much is used, and one task at a time for a chat (in-chat.js). table.js says who can do what.
// A program is asked when he opens Settings > AI, when Claude wants its help, and ChatGPT's once at the start: its models stand in the chats' menu.
//   state.ais[id]: {state: look | missing | old | out | ok | bad, who, plan, version, t, limits: {session, week: {used, resets}}, full: null | {until, pictures}, models: [{id, name, s, efforts, usual}] for chats (ChatGPT), more: further ones, job}
//   job: null | {what: add | update | in | out, t, cmd, lines, url, code: it waits for a code, terminal: he signs in there, bad: it went wrong}
const fs = require("fs"), os = require("os"), path = require("path"), kids = require("../claude/kids"), { installer, fault } = require("../core/installer"), { held, HELD } = require("../core/hold"), files = require("../core/files"), { within } = require("../claude/policy/paths");
const { fresh } = require("../claude/account"), { TABLE, OTHERS, can } = require("./table"), { find, askShell, envOf, strip, older, killTree, Trouble, WIN } = require("./run"), { settled } = require("../core/path"), WORK = { codex: require("./codex"), agy: require("./agy") };
const PIC = /\.(png|jpe?g|webp|gif)$/i, MOST = 40 << 20, NONE = () => ({ state: "look", who: "", plan: "", version: "", t: "", limits: {}, full: null, job: null, models: [], more: [] });
/** Only real pictures, by their first bytes. */
const kindOf = (b) => (b.length < 12 ? "" : b.readUInt32BE(0) === 0x89504e47 ? "png" : b[0] === 0xff && b[1] === 0xd8 ? "jpg" : b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP" ? "webp" : ""), MIME = { png: "image/png", jpg: "image/jpeg", webp: "image/webp" };

module.exports = (ctx) => {
  const opt = { ...(ctx.options.ai || {}) }, E = process.env; for (const id of OTHERS) opt[id] = { bin: E[`KURAL_TEST_${id.toUpperCase()}`] || "", install: E[`KURAL_TEST_${id.toUpperCase()}_INSTALL`] || "", env: E.KURAL_TEST_AI_HOME ? { HOME: E.KURAL_TEST_AI_HOME } : {}, ...opt[id] };
  const bin = (id) => find(TABLE[id].program, opt[id].bin), env = (id) => envOf(opt[id].env), bridge = require("./bridge")(ctx), looks = {}, seen = {}, anew = new Set(), jobs = {}, runs = new Set(), root = path.join(ctx.data, "ai"); let off = false, ages = null;
  ctx.S.ais = Object.fromEntries(OTHERS.map((id) => [id, NONE()]));
  const get = (id) => ctx.S.ais[id], put = (id, set) => { if (off) return; const n = { ...get(id), ...set }; if (JSON.stringify(n) !== JSON.stringify(get(id))) ctx.set("ais", { ...ctx.S.ais, [id]: n }); }, need = (id) => { if (!OTHERS.includes(id)) throw ctx.no("wrong", "There is no such AI."); return id; };

  // ---------- how it stands
  const look = (id) => (looks[id] ||= (async () => {
    await settled(); if (!bin(id)) { if (!opt[id].bin) await askShell(TABLE[id].program); if (!bin(id)) return put(id, { ...NONE(), state: "missing", job: get(id).job }); }
    const r = await WORK[id].check(bin(id), env(id)); if (r.version && older(r.version, WORK[id].OLDEST)) Object.assign(r, { state: "old", t: `${TABLE[id].program} ${r.version} is too old. Kural needs ${WORK[id].OLDEST} or newer.` }); const was = get(id), same = was.who === (r.who ?? was.who); put(id, { t: "", ...r, ...(get(id).job?.bad && (r.state === "ok" || (r.state === "out" && get(id).job.what === "add")) ? { job: null } : {}), full: r.state === "ok" ? fullOf(r.limits, !anew.delete(id) && same ? was.full : null) : null }); seen[id] = Date.now();
  })().catch((e) => { ctx.log(`ai ${id}: ${e.stack}`); put(id, { state: "bad", t: e.t || e.message }); }).finally(() => { looks[id] = null; }));
  /** Used up? The program's own numbers (a minute after a refusal they count more than it), or a refusal that is not over yet (of one without a time: half an hour). */
  function fullOf(l = {}, was) { const now = Date.now(), all = [l.month, l.week, l.session].filter(Boolean), f = all.filter((w) => w?.used >= 100 && (!w.resets || w.resets > now)); if (f.length) return { until: Math.max(...f.map((w) => w.resets || 0)), at: was?.at || now }; if (was && !was.pictures && all.length && now - was.at > 60000 && all.every((w) => w.used < 95)) return null; /* its own numbers say it is free again */ return was?.refused && (was.until ? was.until > now : now - was.at < 18e5) ? was : null; }
  /** For a card: what it is right now. {state, full} */
  async function ready(id, kind) { if (!looks[id] && !get(id).job && get(id).state === "ok" && Date.now() - (seen[id] || 0) < 60000) { put(id, { full: fullOf(get(id).limits, get(id).full) }); } else if (!get(id).job) await look(id); const s = get(id); return { state: s.state, plan: s.plan, full: s.full && (kind === "picture" || !s.full.pictures) ? s.full : null }; }

  // ---------- adding, signing in and out: one job at a time for each. It returns at once, state.ais says how it goes
  function job(id, what, f) {
    need(id); if (jobs[id]) return jobs[id].done; const ctl = new AbortController(), j = (jobs[id] = { ctl, set: (s) => put(id, { job: { ...get(id).job, ...s } }) }); put(id, { job: { what, t: "", cmd: "", lines: [], url: "", code: false, terminal: false, bad: false } });
    return (j.done = f(j, ctl.signal).then(() => put(id, { job: null }), (e) => { if (!e.t && !ctl.signal.aborted) ctx.log(`ai ${id}: ${e.stack}`); put(id, { job: e.kind === "stop" || ctl.signal.aborted ? null : { ...get(id).job, bad: true, url: "", code: false, terminal: false, t: e.t || e.message } }); }).finally(() => { delete jobs[id]; }));
  }
  async function install(id, j, signal, update) {
    if (held(opt[id].install)) throw new Trouble("other", HELD); const I = WORK[id].INSTALL, N = TABLE[id].name, own = opt[id].install, self = update && id === "agy", cmd = own || (self ? "agy update" : WIN ? I.win : I.unix) /* what he could type himself */, t0 = Date.now(), lines = []; const say = () => j.set({ t: `${update ? "Updating" : "Installing"} ${N}, ${Math.round((Date.now() - t0) / 1000)} s`, cmd, lines: lines.slice(-6) }); say();
    const e = { ...env(id), ...I.env }; if (self) delete e.AGY_CLI_DISABLE_AUTO_UPDATE; const o = { cwd: os.tmpdir(), env: e, stdio: ["ignore", "pipe", "pipe"] };
    const p = own ? (WIN ? kids.spawn("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", cmd], o) : kids.spawn("bash", ["-c", cmd], o)) : self ? kids.spawn(bin(id), ["update"], o) : installer(I, e);
    const t = setInterval(say, 1000), stop = () => kids.end(p), long = setTimeout(stop, 9e5); signal.addEventListener("abort", stop); let raw = ""; for (const s of [p.stdout, p.stderr]) s.on("data", (d) => { raw = (raw + strip(d)).slice(-8000); lines.splice(0, lines.length, ...raw.split(/[\r\n]+/).map((l) => l.trim().slice(0, 160)).filter(Boolean)); });
    const code = await new Promise((r) => { p.on("error", (e) => { lines.push(e.message); r(1); }); p.on("close", r); }); clearInterval(t); clearTimeout(long); signal.removeEventListener("abort", stop); if (signal.aborted) throw new Trouble("stop", "Stopped."); j.set({ lines: lines.slice(-6) }); if (!opt[id].bin) await askShell(TABLE[id].program);
    if (code || !bin(id)) throw new Trouble("other", fault(raw) || (/resolve host|timed? ?out|network|connect/i.test(raw) ? `No internet, so ${N} was not ${update ? "updated" : "installed"}.` : `${N} could not be ${update ? "updated" : "installed"}. You can run this command in a terminal yourself, then look again.`));
  }
  /** His own account, in a test copy: left alone. */
  const own = (id) => { if (held(opt[id].bin, find(TABLE[id].program))) throw new Trouble("other", HELD); };
  async function enter(id, j, signal) {
    own(id); let sent = false; j.set({ what: "in", t: "Opening the sign-in page", cmd: "", lines: [] }); await WORK[id].signIn(bin(id), env(id), { signal, url: (u) => j.set({ url: u, t: "Sign in in your browser." }), type: (f) => (j.type = (c) => { sent = true; f(c); }), code: (c) => j.set(c === "terminal" ? { terminal: true, t: `Open a terminal, run ${TABLE[id].program} and sign in there. Kural notices.` } : { code: c, t: !c ? "Looking at the code" : sent ? "That code didn’t work. Copy it from Google once more." : "Google shows you a code. Paste it here." }) });
    await look(id); if (get(id).state !== "ok") throw new Trouble("other", get(id).t || "The sign-in didn’t work.");
  }
  /** What is missing for it to work: the program, a newer one, his account. */
  const add = (id) => job(id, "add", async (j, signal) => { await look(id); signal.throwIfAborted(); const s = get(id).state; if (s === "missing" || s === "old") { await install(id, j, signal, s === "old"); await look(id); signal.throwIfAborted(); } if (get(id).state === "ok") return; if (get(id).state !== "out") throw new Trouble("other", get(id).t || `${TABLE[id].name} doesn’t start.`); await enter(id, j, signal); });
  const signOut = (id) => job(id, "out", async (j) => { own(id); j.set({ t: `Signing out of ${TABLE[id].name}` }); for (const r of runs) if (r.id === id) r.ctl.abort(); await ctx.areas.claude?.leave?.(id); try { await WORK[id].signOut(bin(id), env(id)); } finally { await look(id); } });
  /** From a card in a chat: the same, and it waits for the end. {state, t} */
  async function setUp(id, signal) { const stop = () => jobs[id]?.ctl.abort(); signal.addEventListener("abort", stop); try { await add(id); } finally { signal.removeEventListener("abort", stop); } const s = get(id); return { state: s.state, t: s.job?.bad ? s.job.t.replace("this command", () => `\`${s.job.cmd}\``) : "" }; }

  // ---------- one task
  const dir = (chat) => path.join(root, chat);
  /** o: {chat, kind, task, files: [whole paths], clean: takes values of secret files out of a text, signal} -> {text, pics: [paths]} */
  async function ask(id, { chat, kind, task, files: l = [], clean = (t) => t, signal }) {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), "kural-ask-")), work = path.join(base, "work"), ctl = new AbortController(), r = { id, ctl }, give = [], long = setTimeout(() => ctl.abort(), 12e5); runs.add(r); fs.mkdirSync(work, { mode: 0o700 });
    try {
      for (const f of l) { let name = path.basename(f).replace(/[^\w. -]/g, "_").replace(/^\.+/, "") || "file"; while (give.some((x) => x.name === name)) name = `${give.length}-${name}`; const b = fs.readFileSync(f), picture = PIC.test(f); if (!picture && (b.length > 200000 || b.subarray(0, 8000).includes(0))) throw new Trouble("other", `${path.basename(f)} is no picture and no short text, so it can’t be sent.`); const text = picture ? "" : clean(b.toString("utf8")), to = path.join(work, name); fs.writeFileSync(to, picture ? b : text, { mode: 0o600 }); give.push({ name, path: to, picture, text }); }
      const a = await WORK[id].ask(bin(id), env(id), { dir: work, task, kind, files: give, signal: AbortSignal.any([signal, ctl.signal]), limits: (x) => { const n = { ...get(id).limits, ...x }; put(id, { limits: n, full: fullOf(n, get(id).full) }); } }), pics = [];
      for (const p of a.pics.slice(0, 8)) { let b = null; try { b = p.data ? Buffer.from(p.data, "base64") : fs.statSync(p.path).size <= MOST ? fs.readFileSync(p.path) : null; } catch { /* gone */ } const ext = b && b.length <= MOST ? kindOf(b) : ""; if (!ext) continue; const d = dir(chat); fs.mkdirSync(d, { recursive: true, mode: 0o700 }); let n = 1; const f = () => path.join(d, `${TABLE[id].name.toLowerCase()}-${n}.${ext}`); while (fs.readdirSync(d).some((x) => x.startsWith(`${TABLE[id].name.toLowerCase()}-${n}.`))) n++; fs.writeFileSync(f(), b, { mode: 0o600, flag: "wx" }); pics.push(f()); }
      if (get(id).full?.refused) put(id, { full: null }); return { text: a.text, pics };
    } catch (e) {
      if (e.kind === "limit") { const w = get(id).limits, until = e.until || [w.month, w.week, w.session].find((x) => x?.used >= 100)?.resets || 0; e.until = until; put(id, { full: { until, at: Date.now(), refused: true, ...(kind === "picture" && /picture/.test(e.t) ? { pictures: true } : {}) } }); } if (e.kind === "login") put(id, { state: "out", who: "", plan: "", limits: {}, models: [], more: [] }); if (ctl.signal.aborted && !signal.aborted && e.kind === "stop") throw new Trouble("other", get(id).state === "out" ? `You signed out of ${TABLE[id].name}.` : `${TABLE[id].name} took longer than 20 minutes.`); throw e;
    } finally { clearTimeout(long); runs.delete(r); seen[id] = 0; setTimeout(() => fs.rm(base, { recursive: true, force: true }, () => {}), 600); }
  }
  /** What a chat that runs on this AI (../chatgpt) hears: how much is used, a refusal, that he is signed out. null: it works again. */
  const heard = { limits(id, l) { const n = { ...get(id).limits, ...l }; put(id, { limits: n, full: fullOf(n, get(id).full) }); }, /** He says: look again. What it refused earlier doesn't count any more, its numbers do. */ again(id) { anew.add(id); return look(id); }, works(id) { if (get(id).full?.refused) put(id, { full: null }); }, out(id) { put(id, { state: "out", who: "", plan: "", limits: {}, models: [], more: [] }); },
    refused(id) { const w = get(id).limits, until = [w.month, w.week, w.session].find((x) => x?.used >= 100)?.resets || 0; put(id, { full: { until, at: Date.now(), refused: true } }); } };

  /** A picture of an item in a chat, only from Kural's own folder. */
  function picture({ id, item, n }) { const i = ctx.chats.need(id).items.find((x) => x.id === item), f = i?.k === "ai" ? i.pics?.[n] : ""; if (!f || !within(f, [root]) || !fs.existsSync(f)) throw ctx.no("gone", "This picture is not there any more."); return f; }

  const C = () => ctx.areas.claude, handlers = {
    "ai.check": async () => { await Promise.all(OTHERS.filter((id) => !jobs[id]).map(look)); return {}; },
    "ai.add": ({ ai }) => { add(need(ai)); return {}; },
    "ai.signIn": ({ ai }) => { if (ai === "claude") { C().account.signIn(); return {}; } add(need(ai)); return {}; },
    "ai.signOut": async ({ ai }) => { if (ai === "claude") { await C().signOut(); return {}; } signOut(need(ai)); return {}; },
    "ai.cancel": ({ ai }) => { need(ai); if (jobs[ai]) jobs[ai].ctl.abort(); else put(ai, { job: null }); return {}; },
    "ai.code": ({ ai, code }) => { const j = jobs[need(ai)]; if (!j?.type || !code.trim() || /[\r\n\x00-\x1f]/.test(code.trim())) throw ctx.no("gone", "This code can’t be used any more."); j.type(code); return {}; },
    "ai.stop": ({ id, item }) => { C().chat(id).helps.stop(item); return {}; },
    "ai.picture": (a) => { const f = picture(a), b = fs.readFileSync(f); return { url: `data:${MIME[kindOf(b)] || "image/png"};base64,${b.toString("base64")}`, name: path.basename(f) }; },
    "ai.save": ({ folder, ...a }) => { const f = picture(a), { name, ext } = path.parse(f); let n = 0, to; do to = path.join(folder, `${name}${n ? ` (${n})` : ""}${ext}`); while (fs.existsSync(to) && ++n); try { fs.copyFileSync(f, to, fs.constants.COPYFILE_EXCL); } catch (e) { throw ctx.no("write", `It could not be saved there (${e.code || e.message}).`); } return { path: to }; },
  };
  return { handlers, ready, setUp, ask, dir, open: bridge.open, heard, look, program: (id) => ({ bin: bin(id), env: env(id) }),
    /** ChatGPT's models stand in the menu of the chats, so it is asked once at the start, if it is there. */
    start() { if (!opt.quiet) look("codex").finally(() => { seen.codex = 0; }); ages = setInterval(() => { for (const id of OTHERS) if (get(id).limits) put(id, { limits: fresh(get(id).limits) }); }, 15000); ages.unref?.(); }, stop() { off = true; clearInterval(ages); for (const j of Object.values(jobs)) j.ctl.abort(); for (const r of runs) r.ctl.abort(); bridge.stop(); } };
};
