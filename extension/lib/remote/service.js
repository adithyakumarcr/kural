// Kural Remote's service (no vscode): reads the bot's messages, lets the gate decide, acts, and tells the phone what
// happened, only through messages.say(). The chat's side comes in as `host` (lib/remote/index.js builds it):
//   ready() → bool   project() → { name, branch }   status() → { state, since, tool }
//   send(text, files?) → { ok } | { error }   (files: [{ name, data: Buffer }])   fresh()   stop()
//   answer(pid, textOrIndex) → bool
//   models() → { current, list: [{ id, label }] }   setModel(id) → { ok, label } | { error }
//   chats() → { current: { id, title } | null, list: [{ id, title, mode }] }   useChat(id) → { ok, title, mode } | { error }
//   lastChanges() → { index, count } | { busy: true } | null   undo(index) → { ok, count } | { error }
// Kural's own UI calls the setup methods (setToken, openPairing, answerPairing, enroll, confirmEnroll, consent) and
// pause / resume / lockNow / unpair / remove. view() is what a page may see: never the token or the unlock secret.
// Spec: docs/superpowers/specs/2026-12-12-kural-remote-design.md.

const crypto = require("crypto");
const path = require("path");
const gate = require("./gate");
const messages = require("./messages");
const filter = require("./filter");
const totp = require("./totp");
const { Corrupt } = require("./store");
const { Telegram, validToken } = require("./telegram");
const { sniff, safeName, MAX_FILE, MAX_FILES } = require("./files");

const HOUR = 3600000;
const UNLOCK_MS = 48 * HOUR;
const PAIR_MS = 10 * 60000;
const BUTTON_MS = 10 * 60000;
const QUESTION_MS = 24 * HOUR;
const CODE_TRIES = 5;
const NEEDS_YOU_MS = 10 * 60000;
const RATE = { n: 20, ms: 10 * 60000 };
const CONFLICT_MS = 60000;
const BEAT_MS = 10000;
const ALBUM_MS = 1500;          // photos sent together arrive one by one: wait this long after the last for the rest
const LIST_MAX = { model: 12, chats: 8 };

const COMMANDS = [
  { command: "status", description: "What Kural is doing" },
  { command: "model", description: "Pick the chat's model" },
  { command: "chats", description: "Pick which chat you talk to" },
  { command: "new", description: "The next request starts a new chat" },
  { command: "undo", description: "Undo the last answer's changes" },
  { command: "stop", description: "Stop the running request" },
  { command: "unlock", description: "Unlock requests with your 6-digit code" },
  { command: "lock", description: "Turn Kural Remote off until you're at the computer" },
];
// Everything a bot can be switched to that Remote doesn't need, off (Bot API 10.5's setMySettings). callback_query_mode
// "default": a button press comes with its message (the gate checks its chat).
const LOCKDOWN = { can_join_groups: false, can_read_all_group_messages: false, supports_inline_queries: false, can_connect_to_business: false,
  can_manage_bots: false, supports_guest_queries: false, supports_join_request_queries: false, can_communicate_with_bots: false, callback_query_mode: "default" };
const DESCRIPTION = "Kural Remote for one computer. Only the account paired with it at that computer can use it.";

const key = () => crypto.randomBytes(16).toString("hex");
const safe = (fn, fallback) => { try { const v = fn(); return v == null ? fallback : v; } catch { return fallback; } };

class RemoteService {
  constructor({ store, host, makeTelegram, now = Date.now, log = () => {}, pid = process.pid, beatMs = BEAT_MS }) {
    Object.assign(this, { store, host, now, log, pid });
    this.makeTelegram = makeTelegram || ((token) => new Telegram({ token, log }));
    this.buttons = new Map(); this.question = null; this.pairing = null; this.pendingPair = null; this.pendingSecret = null;
    this.listeners = new Set(); this.warnings = new Set(); this.problem = null; this.sentAt = []; this.needsYouAt = 0;
    this.phoneStopped = false; this.conflictSince = 0; this.strangers = 0; this.serving = false;
    this.ctl = null; this.loop = null; this.timers = new Set(); this.beatMs = beatMs; this.albums = new Map();
    this.load();
  }

  // ---------- state ----------
  load() {
    this.config = {}; this.state = {}; this.corrupt = false; this.tg = null;
    try { ({ config: this.config, state: this.state } = this.store.load()); }
    catch (e) { if (!(e instanceof Corrupt)) throw e; this.corrupt = true; this.problem = "corrupt"; this.log(e.message); }
    this.fp = this.store.fingerprint();
    if (this.config.token) {
      try { this.tg = this.makeTelegram(this.config.token); } catch { this.problem = "token"; }
    }
  }
  saveConfig(patch) { this.config = this.store.saveConfig(patch); this.fp = this.store.fingerprint(); }
  saveState(patch) { this.state = this.store.saveState(patch); }
  ready() { return !!(this.tg && this.config.paired && this.config.enrolled && this.config.secret && this.config.consent); }
  isOn() { return !!this.config.on && this.ready() && !this.corrupt; }
  onChange(fn) { this.listeners.add(fn); return { dispose: () => this.listeners.delete(fn) }; }
  onWarn(fn) { this.warnings.add(fn); return { dispose: () => this.warnings.delete(fn) }; }
  emit() { for (const fn of this.listeners) try { fn(this.view()); } catch { /* the page's own problem */ } }
  warn(text) { this.log(`Kural Remote: ${text}`); for (const fn of this.warnings) try { fn(text); } catch { /* ignore */ } }
  setProblem(p) { this.problem = p; this.emit(); }
  audit(entry) { this.store.audit(entry); }
  later(fn, ms) { const t = setTimeout(() => { this.timers.delete(t); fn(); }, ms); if (t.unref) t.unref(); this.timers.add(t); return t; }

  // What Kural's pages may show. Never the token or the secret.
  view() {
    const c = this.config, s = this.state;
    return {
      setUp: !!c.token, corrupt: this.corrupt, problem: this.problem,
      bot: c.bot ? { name: c.bot.name, username: c.bot.username } : null,
      tokenEnd: c.token ? String(c.token).slice(-4) : null,
      groupsOff: !!c.groupsOff,
      pairing: this.pairing ? { code: `${this.pairing.code.slice(0, 4)}-${this.pairing.code.slice(4)}`, link: this.pairLink(), until: this.pairing.until } : null,
      pendingPair: this.pendingPair ? { id: this.pendingPair.id, name: filter.name(this.pendingPair.first_name) || "someone", username: filter.name(this.pendingPair.username) } : null,
      paired: c.paired ? { name: c.paired.name, username: c.paired.username || null } : null,
      enrolled: !!c.enrolled, enrolling: !!this.pendingSecret, consent: !!c.consent,
      on: this.isOn(), paused: s.pausedWhy || null, unlockedUntil: s.unlockedUntil > this.now() ? s.unlockedUntil : 0,
      awake: !!c.awake, folder: c.folder ? path.basename(c.folder) : null, serving: this.serving, strangers: this.strangers,
    };
  }
  pairLink() { const u = this.config.bot && this.config.bot.username; return u && this.pairing ? `https://t.me/${u}?start=${this.pairing.code}` : null; }

  // ---------- polling ----------
  // Poll when there's something to read: a pairing that's open, or Remote switched on. Only one window does.
  async start({ folder } = {}) {
    this.folder = folder || this.folder || null;
    if (!this.beat) { this.beat = setInterval(() => this.heartbeat(), this.beatMs); if (this.beat.unref) this.beat.unref(); }
    await this.refresh();
  }
  async refresh() {
    const want = !this.corrupt && !!this.tg && (!!this.pairing || this.isOn());
    if (want && !this.ctl) await this.startLoop();
    else if (!want && this.ctl) await this.stopLoop(true);
    this.emit();
  }
  async startLoop() {
    if (!this.store.claim({ pid: this.pid, folder: this.folder || "" })) { this.setProblem("elsewhere"); return false; }
    this.serving = true;
    if (this.problem === "elsewhere") this.problem = null;
    const ctl = this.ctl = new AbortController();
    if (this.isOn()) {
      // Someone set a webhook: that's not Kural, and they have the token.
      try {
        const info = await this.tg.call("getWebhookInfo", {}, { signal: ctl.signal });
        if (info && info.url) { await this.trouble("conflict"); return false; }
      } catch (e) { if (e.code === 401) { await this.trouble("token"); return false; } }
      if (ctl.signal.aborted) return false;
      // (The bot's command list, again: a bot set up by an older Kural doesn't list the newer commands.)
      await this.quiet("setMyCommands", { commands: COMMANDS });
      await this.afterRestart();
    }
    this.loop = this.tg.poll({ offset: this.state.offset || 0, signal: ctl.signal,
      onBatch: (list, serverNow) => this.batch(list, serverNow, ctl), onError: (e) => this.pollError(e) })
      .catch((e) => this.log(`Kural Remote: polling stopped: ${e && e.message}`))
      .finally(() => { if (this.ctl === ctl) { this.ctl = null; this.loop = null; this.release(); this.emit(); } });
    return true;
  }
  // (wait: false from inside the loop itself, which would wait for itself.)
  async stopLoop(wait = true) {
    const ctl = this.ctl, loop = this.loop;
    this.ctl = null; this.loop = null;
    if (ctl) ctl.abort();
    this.release();
    if (wait && loop) await loop.catch(() => {});
  }
  release() { if (this.serving) { this.store.release(this.pid); this.serving = false; } }
  heartbeat() {
    if (!this.serving) return;
    if (!this.store.beat(this.pid)) { this.stopLoop(false); this.setProblem("elsewhere"); }
  }
  async pollError(e) {
    if (e.code === 401 || e.code === 404) { await this.trouble("token"); return false; }
    if (e.code === 409) {
      // (A short one after a window reload is normal: the old request is still open at Telegram for a moment.)
      if (!this.conflictSince) this.conflictSince = this.now();
      if (this.now() - this.conflictSince > CONFLICT_MS) { await this.trouble("conflict"); return false; }
      return true;
    }
    return true;
  }
  async trouble(why) {
    const words = { token: "Telegram refused the bot's token. Make a new one in BotFather and set Remote up again.",
      conflict: "Someone else is using this bot's token (another program reads its messages). Make a new token in BotFather (/revoke) and set Remote up again." };
    if (why === "conflict") await this.send("turnedOff", { why });
    this.pause(why);
    this.setProblem(why);
    this.warn(words[why] || "Kural Remote stopped.");
  }

  async batch(list, serverNow, ctl) {
    this.conflictSince = 0;
    for (const u of list) {
      if (ctl.signal.aborted || this.ctl !== ctl) return;
      try { await this.handle(u, serverNow); }
      catch (e) { this.log(`Kural Remote: an update failed: ${e && e.message}`); }
    }
  }

  // One update: its number is saved FIRST (a crash afterwards can't run it twice), then the fingerprint is checked
  // (who may use Remote changed outside Kural: stop), then the gate decides.
  async handle(u, serverNow) {
    if (!u || !Number.isSafeInteger(u.update_id) || u.update_id < (this.state.offset || 0)) return;
    this.saveState({ offset: u.update_id + 1 });
    if (this.config.paired && this.store.fingerprint() !== this.fp) {
      this.pause("tampered");
      this.setProblem("tampered");
      this.warn("Kural Remote's settings were changed outside Kural (who is paired, or the unlock secret). Remote is off; set it up again if that wasn't you.");
      return;
    }
    const st = safe(() => this.host.status(), { state: "idle" });
    const a = gate.decide(u, { phase: this.isOn() ? "on" : this.ctl ? "setup" : "off", paired: this.config.paired || null, pairing: this.pairing,
      unlockedUntil: this.state.unlockedUntil || 0, busy: st.state !== "idle", question: this.question, buttons: this.buttons }, { now: this.now(), serverNow });
    await this.act(a, st);
  }

  async act(a, st) {
    switch (a.act) {
      case "drop":
        if (a.why === "stranger") this.strangers++;
        // (Who and what isn't kept: only that something was dropped, and why.)
        this.audit({ dir: "in", kind: "dropped", why: a.why });
        return;
      case "pairMiss":
        this.pairing.tries = (this.pairing.tries || 0) + 1;
        this.audit({ dir: "in", kind: "pairMiss" });
        // (refresh after this update, not inside it: stopping the loop from inside would wait for itself)
        if (this.pairing.tries >= gate.PAIR_TRIES) { this.pairing = null; this.setProblem("pairingClosed"); this.later(() => this.refresh(), 0); }
        return;
      case "pairAsk":
        this.pairing = null;
        this.pendingPair = a.from;
        this.audit({ dir: "in", kind: "pairAsk" });
        this.emit();
        return;
      case "lock": this.audit({ dir: "in", kind: "lock" }); return this.lock(st);
      case "unlock": this.audit({ dir: "in", kind: "unlock" }); return this.unlock(a);
      case "status": this.audit({ dir: "in", kind: "status" }); await this.send("hello", this.helloData(st)); return;
      case "stop":
        this.audit({ dir: "in", kind: "stop" });
        if (st.state === "idle") { await this.send("nothingRunning"); return; }
        this.phoneStopped = true;
        safe(() => this.host.stop());
        await this.send("stopped");
        return;
      case "new": this.audit({ dir: "in", kind: "new" }); safe(() => this.host.fresh()); await this.send("newChat"); return;
      case "request": this.audit({ dir: "in", kind: "request", text: String(a.text).slice(0, 200) }); return this.request(a.text, st);
      case "files": return this.onFiles(a);
      case "model": this.audit({ dir: "in", kind: "model" }); return this.offerModels();
      case "chats": this.audit({ dir: "in", kind: "chats" }); return this.offerChats();
      case "undo": this.audit({ dir: "in", kind: "undo" }); return this.offerUndo();
      case "answer": return this.answerText(a);
      case "press": return this.press(a);
      case "say":
        if (a.callbackId) await this.quiet("answerCallbackQuery", { callback_query_id: a.callbackId });
        this.audit({ dir: "in", kind: a.kind });
        await this.send(a.kind);
        return;
      default: return;
    }
  }

  helloData(st) {
    const p = safe(() => this.host.project(), {}) || {};
    const left = (this.state.unlockedUntil || 0) - this.now();
    return { project: p.name, branch: p.branch, status: st, unlockedHours: left > 0 ? Math.ceil(left / HOUR) : 0 };
  }

  async lock(st) {
    if (st && st.state !== "idle") { this.phoneStopped = true; safe(() => this.host.stop()); }
    await this.send("turnedOff", { why: "lock" });
    this.pause("lock");
  }

  async unlock(a) {
    const chat = this.config.paired.id;
    // (Your code message goes away at once, right or wrong.)
    if (a.messageId) await this.quiet("deleteMessage", { chat_id: chat, message_id: a.messageId });
    const step = totp.verify(this.config.secret, a.code, { ms: this.now(), lastStep: this.state.lastStep || 0 });
    if (step) {
      this.saveState({ unlockedUntil: this.now() + UNLOCK_MS, lastStep: step, badCodes: 0 });
      await this.send("unlocked", { hours: UNLOCK_MS / HOUR });
      this.emit();
      return;
    }
    const bad = (this.state.badCodes || 0) + 1;
    this.saveState({ badCodes: bad });
    if (bad >= CODE_TRIES) {
      await this.send("turnedOff", { why: "codes" });
      this.pause("codes");
      this.warn("Kural Remote turned itself off after five wrong unlock codes. Turn it on again in Kural Settings if that was you.");
    } else await this.send("badCode", { left: CODE_TRIES - bad });
  }

  // ---------- requests ----------
  // A request goes to the phone's chat at once (no Start/Cancel: Adithya, 12 Dec 2026); while the chat works it's added
  // to the running answer, like Enter at the computer.
  async request(text, st, files = []) {
    if (!safe(() => this.host.ready(), false)) { await this.send("notReady", { why: "setup" }); return; }
    const busy = !!st && st.state !== "idle";
    const r = (await Promise.resolve(safe(() => this.host.send(text, files), { error: "other" }))) || { error: "other" };
    if (!r.ok) { await this.send("notReady", { why: r.error }); return; }
    if (busy) { await this.send("added", { files: files.length }); return; }
    this.saveState({ running: { at: this.now() } });
    await this.send("started", { files: files.length });
  }

  // A photo or document. Photos sent together (an album) come as separate messages with one media_group_id and the
  // caption on one of them: they're collected for a moment and go as one request.
  async onFiles(a) {
    this.audit({ dir: "in", kind: "file" });
    if (!a.group) return this.deliver([a.file], a.text);
    let g = this.albums.get(a.group);
    if (!g) { g = { files: [], text: "", timer: null }; this.albums.set(a.group, g); }
    if (g.files.length < MAX_FILES) g.files.push(a.file);
    if (a.text && !g.text) g.text = a.text;
    if (g.timer) { clearTimeout(g.timer); this.timers.delete(g.timer); }
    g.timer = this.later(() => {
      this.albums.delete(a.group);
      this.deliver(g.files, g.text).catch((e) => this.log(`Kural Remote: files failed: ${e && e.message}`));
    }, ALBUM_MS);
  }
  // Download each file, check its bytes are what it claims, then send them with the text as one request.
  async deliver(files, text) {
    if (!this.isOn() || !this.tg) return;
    const got = [], left = { type: 0, big: 0, broken: 0 };
    for (const [i, f] of files.entries()) {
      if (!f.kind) { left.type++; continue; }
      if (f.size > MAX_FILE) { left.big++; continue; }
      let buf;
      try { buf = await this.tg.download(f.fileId, { max: MAX_FILE }); }
      catch (e) { if (/too big/.test(e.description || "")) left.big++; else left.broken++; continue; }
      if (!sniff(buf, f.kind)) { left.type++; continue; }
      got.push({ name: safeName(f.name, f.kind, buf, i + 1), data: buf });
    }
    for (const why of ["type", "big", "broken"]) if (left[why]) await this.send("leftOut", { left: left[why], why });
    if (!got.length || !this.isOn()) return;
    this.audit({ dir: "in", kind: "request", files: got.length, text: String(text || "").slice(0, 200) });
    await this.request(text, safe(() => this.host.status(), { state: "idle" }), got);
  }

  // A list of choices as buttons: one group, one key each, 10 minutes.
  addChoices(kind, items, extra = {}) {
    this.prune();
    const group = key(), until = this.now() + BUTTON_MS;
    const keys = items.map((it) => { const k = key(); this.buttons.set(k, { kind, ...it, ...extra, until, used: false, group }); return k; });
    return { keys, group };
  }
  markMessage(keys, sent) { for (const k of keys) { const b = this.buttons.get(k); if (b) b.messageId = sent && sent.id; } }

  async offerModels() {
    const m = safe(() => this.host.models(), null);
    const list = m && Array.isArray(m.list) ? m.list.slice(0, LIST_MAX.model) : [];
    if (!list.length) { await this.send("noModels"); return; }
    const { keys } = this.addChoices("model", list.map((x) => ({ value: x.id, label: x.label })));
    this.markMessage(keys, await this.send("model", { current: m.current, options: list.map((x) => x.label), keys }));
  }
  async offerChats() {
    const c = safe(() => this.host.chats(), null);
    const list = c && Array.isArray(c.list) ? c.list.filter((x) => !c.current || x.id !== c.current.id).slice(0, LIST_MAX.chats) : [];
    if (!list.length) { await this.send("noChats"); return; }
    const { keys } = this.addChoices("chat", list.map((x) => ({ value: x.id, label: x.title })));
    this.markMessage(keys, await this.send("chats", { current: c.current && c.current.title, options: list.map((x) => x.title), keys }));
  }
  async offerUndo() {
    const c = safe(() => this.host.lastChanges(), null);
    if (!c) { await this.send("nothingToUndo"); return; }
    if (c.busy) { await this.send("undoBusy"); return; }
    const { keys } = this.addChoices("undo", [{ index: c.index }, { keep: true }]);
    this.markMessage(keys, await this.send("undoAsk", { changes: c.count, keys: { yes: keys[0], no: keys[1] } }));
  }

  async press(a) {
    const b = this.buttons.get(a.key);
    await this.quiet("answerCallbackQuery", { callback_query_id: a.callbackId });
    if (!b) return;
    await this.closeGroup(b.group);
    this.audit({ dir: "in", kind: `press:${b.kind}` });
    if (b.kind === "option") {
      const q = this.question;
      if (!q || q.pid !== b.pid) { await this.send("answeredAtComputer"); return; }
      this.question = null;
      const ok = await Promise.resolve(safe(() => this.host.answer(b.pid, b.index), false));
      await this.send(ok ? "answerSent" : "answeredAtComputer");
      return;
    }
    if (b.kind === "model") {
      const r = (await Promise.resolve(safe(() => this.host.setModel(b.value), { error: "other" }))) || { error: "other" };
      await this.send(r.ok ? "modelSet" : "noModels", { current: r.label || b.label });
      return;
    }
    if (b.kind === "chat") {
      const r = (await Promise.resolve(safe(() => this.host.useChat(b.value), { error: "other" }))) || { error: "other" };
      await this.send(r.ok ? "chatSet" : "noChats", { current: r.title || b.label, mode: r.mode });
      return;
    }
    if (b.kind === "undo") {
      if (b.keep) { await this.send("kept"); return; }
      const r = (await Promise.resolve(safe(() => this.host.undo(b.index), { error: "other" })).catch(() => ({ error: "other" }))) || { error: "other" };
      await this.send(r.ok ? "undone" : r.error === "busy" ? "undoBusy" : "undoFailed", { changes: r.count });
    }
  }

  async answerText(a) {
    const q = this.question;
    if (!q || !q.relay) { await this.send("questionInKural"); return; }
    this.question = null;
    if (q.group) await this.closeGroup(q.group);
    this.audit({ dir: "in", kind: "answer" });
    const ok = await Promise.resolve(safe(() => this.host.answer(q.pid, a.text), false));
    await this.send(ok ? "answerSent" : "answeredAtComputer");
  }

  // Every button of a message used, and its keyboard taken off.
  async closeGroup(group) {
    let messageId = null;
    for (const b of this.buttons.values()) if (b.group === group) { b.used = true; messageId = messageId || b.messageId; }
    if (messageId) await this.quiet("editMessageReplyMarkup", { chat_id: this.config.paired.id, message_id: messageId, reply_markup: { inline_keyboard: [] } });
  }
  prune() { const now = this.now(); for (const [k, b] of this.buttons) if (b.until < now || b.used) this.buttons.delete(k); }

  // ---------- the chat's events ----------
  // kind: done | question | permission | plan | login | error | stopped | answered. Only for the phone's chat (the chat
  // checks), only while Remote is on.
  async event(kind, info = {}) {
    if (!this.isOn()) return;
    try {
      switch (kind) {
        case "done":
          this.saveState({ running: null }); this.phoneStopped = false; this.question = null;
          await this.send("done", { ms: info.ms, changes: info.changes, commands: info.commands, line: filter.line(info.text) });
          return;
        case "question": return this.relayQuestion(info);
        case "permission": case "plan": case "login":
          if (this.now() - this.needsYouAt < NEEDS_YOU_MS) return;
          this.needsYouAt = this.now();
          await this.send("needsYou", { what: kind });
          return;
        case "error": {
          this.saveState({ running: null });
          const e = String(info.error || "");
          await this.send("error", { category: /login|logged/i.test(e) ? "login" : /limit|usage|quota|rate/i.test(e) ? "limit" : "other" });
          return;
        }
        case "stopped":
          this.saveState({ running: null });
          if (this.phoneStopped) { this.phoneStopped = false; return; }
          await this.send("stoppedAtComputer");
          return;
        case "answered": {
          const q = this.question;
          if (!q || q.pid !== info.pid) return;
          this.question = null;
          if (q.group) for (const b of this.buttons.values()) if (b.group === q.group) b.used = true;
          if (q.messageId) await this.quiet("editMessageText", { chat_id: this.config.paired.id, message_id: q.messageId,
            text: messages.say("answeredAtComputer").text, reply_markup: { inline_keyboard: [] }, link_preview_options: { is_disabled: true } });
          return;
        }
        default: return;
      }
    } catch (e) { this.log(`Kural Remote: event ${kind} failed: ${e && e.message}`); }
  }

  // One single-choice question with up to six options goes to the phone with a button each; anything else is
  // "a question is waiting in Kural".
  async relayQuestion(info) {
    this.prune();
    const qs = Array.isArray(info.questions) ? info.questions : [];
    const q = qs[0];
    const options = q && Array.isArray(q.options) ? q.options.map((o) => typeof o === "string" ? o : o && o.label) : [];
    const fits = qs.length === 1 && q && !q.multiSelect && options.length >= 1 && options.length <= 6 && options.every((o) => typeof o === "string");
    if (!fits) { this.question = { pid: info.pid, relay: false }; await this.send("questionInKural"); return; }
    const group = key(), keys = options.map(() => key()), until = this.now() + QUESTION_MS;
    keys.forEach((k, i) => this.buttons.set(k, { kind: "option", pid: info.pid, index: i, label: options[i], until, used: false, group }));
    const sent = await this.send("question", { question: q.question, options, keys });
    const relay = !!sent && sent.kind === "question";
    if (!relay) for (const k of keys) this.buttons.delete(k);
    else for (const k of keys) this.buttons.get(k).messageId = sent.id;
    this.question = { pid: info.pid, relay, group: relay ? group : null, messageId: sent && sent.id };
  }

  async afterRestart() {
    if (!this.state.running) return;
    const st = safe(() => this.host.status(), { state: "idle" });
    if (st.state !== "idle") return;
    this.saveState({ running: null });
    await this.send("restarted");
  }

  // ---------- sending ----------
  // → { id, kind } | null. Plain text, no link previews, can't be forwarded; silent unless the kind makes a sound.
  async send(kind, data = {}) {
    if (!this.tg || !this.config.paired) return null;
    const now = this.now();
    this.sentAt = this.sentAt.filter((t) => now - t < RATE.ms);
    if (this.sentAt.length >= RATE.n) { this.audit({ dir: "out", kind, why: "rate" }); this.log("Kural Remote: too many messages; one dropped"); return null; }
    this.sentAt.push(now);
    const m = messages.say(kind, { bot: this.config.bot && this.config.bot.name, ...data });
    const params = { chat_id: this.config.paired.id, text: m.text, link_preview_options: { is_disabled: true }, protect_content: true, disable_notification: !m.sound };
    if (m.buttons) params.reply_markup = { inline_keyboard: m.buttons.map((row) => row.map((b) => ({ text: b.label, callback_data: b.key }))) };
    try {
      const r = await this.tg.call("sendMessage", params);
      this.audit({ dir: "out", kind: m.kind, text: m.text, ...(m.why ? { replaced: m.why } : {}) });
      return { id: r && r.message_id, kind: m.kind };
    } catch (e) {
      this.audit({ dir: "out", kind: m.kind, error: e.code || "network" });
      this.log(`Kural Remote: couldn't send (${e.message})`);
      return null;
    }
  }
  // A call whose failure doesn't matter (deleting your code message, taking buttons off).
  async quiet(method, params) {
    if (!this.tg) return;
    try { await this.tg.call(method, params); } catch (e) { this.log(`Kural Remote: ${e.message}`); }
  }

  // ---------- at the computer ----------
  pause(why = "paused") {
    this.saveConfig({ on: false });
    this.saveState({ pausedWhy: why, unlockedUntil: 0 });
    this.buttons.clear(); this.question = null; this.pairing = null; this.pendingPair = null;
    this.stopLoop(false);
    this.emit();
  }
  // On again: anything sent while it was off is skipped, never run.
  async resume() {
    if (this.corrupt) return { error: "Remote's settings file isn't readable. Remove Remote and set it up again." };
    if (!this.ready()) return { error: "Finish the setup first." };
    await this.stopLoop(true);
    try {
      const last = await this.tg.call("getUpdates", { offset: -1, timeout: 0 });
      if (Array.isArray(last) && last.length) {
        const next = last[last.length - 1].update_id + 1;
        await this.tg.call("getUpdates", { offset: next, timeout: 0 });
        this.saveState({ offset: next });
      }
    } catch (e) {
      if (e.code === 401) { this.setProblem("token"); return { error: "Telegram refused the bot's token." }; }
      if (e.code === 409) { this.setProblem("conflict"); return { error: "Another program reads this bot's messages right now. Close it, or make a new token." }; }
      return { error: "Couldn't reach Telegram. Try again." };
    }
    this.saveConfig({ on: true });
    this.saveState({ pausedWhy: null, badCodes: 0 });
    this.problem = null; this.conflictSince = 0;
    await this.refresh();
    return { ok: true };
  }
  lockNow() { this.saveState({ unlockedUntil: 0 }); this.emit(); }

  async setToken(token, name) {
    const t = String(token || "").trim();
    if (!validToken(t)) return { error: "That doesn't look like a bot token: it's the long line BotFather sends, with a colon in it." };
    let tg;
    try { tg = this.makeTelegram(t); } catch { return { error: "That doesn't look like a bot token." }; }
    let me;
    try { me = await tg.call("getMe"); }
    catch (e) { return { error: e.code === 401 || e.code === 404 ? "Telegram didn't accept this token." : "Couldn't reach Telegram. Check the connection and try again." }; }
    if (!me || !me.is_bot || !Number.isSafeInteger(me.id)) return { error: "Telegram didn't accept this token." };
    await this.stopLoop(true);
    const botName = filter.name(name) || filter.name(me.first_name) || "Kural Remote";
    await this.quietWith(tg, "setMyName", { name: botName });
    await this.quietWith(tg, "setMyDescription", { description: DESCRIPTION });
    await this.quietWith(tg, "setMyShortDescription", { short_description: "Kural Remote for one computer." });
    await this.quietWith(tg, "setMyCommands", { commands: COMMANDS });
    await this.quietWith(tg, "deleteWebhook", { drop_pending_updates: true });
    let groupsOff = await this.quietWith(tg, "setMySettings", LOCKDOWN);
    if (!groupsOff) { try { const again = await tg.call("getMe"); groupsOff = !!again && again.can_join_groups === false; } catch { groupsOff = false; } }
    this.tg = tg;
    this.pairing = null; this.pendingPair = null; this.pendingSecret = null; this.question = null; this.buttons.clear();
    // (A new bot starts over: pairing, the unlock code and the consent belong to the old one.)
    this.saveConfig({ token: t, bot: { id: me.id, username: /^[A-Za-z0-9_]{5,32}$/.test(me.username || "") ? me.username : null, name: botName },
      groupsOff: !!groupsOff, paired: null, secret: null, enrolled: false, consent: false, on: false });
    this.saveState({ offset: 0, unlockedUntil: 0, lastStep: 0, badCodes: 0, running: null, pausedWhy: null });
    this.problem = null; this.corrupt = false;
    this.emit();
    return { ok: true };
  }
  async quietWith(tg, method, params) { try { await tg.call(method, params); return true; } catch (e) { this.log(`Kural Remote: ${e.message}`); return false; } }

  async openPairing() {
    if (!this.tg || !this.config.bot) return { error: "Add the bot's token first." };
    const code = String(crypto.randomInt(0, 1e8)).padStart(8, "0");
    this.pairing = { code, until: this.now() + PAIR_MS, tries: 0 };
    this.pendingPair = null;
    if (this.problem === "pairingClosed") this.problem = null;
    this.later(() => { if (this.pairing && this.pairing.code === code) { this.pairing = null; this.refresh(); } }, PAIR_MS + 1000);
    await this.refresh();
    return this.view().pairing;
  }
  async answerPairing(yes) {
    const from = this.pendingPair;
    this.pendingPair = null;
    if (!from) return false;
    if (!yes) { this.audit({ dir: "in", kind: "pairRefused" }); await this.refresh(); return false; }
    this.saveConfig({ paired: { id: from.id, name: filter.name(from.first_name) || "you", username: filter.name(from.username) || null } });
    this.saveState({ unlockedUntil: 0, badCodes: 0 });
    this.audit({ dir: "in", kind: "paired" });
    // (Pairing a new phone when everything else is set: it's on again, as before.)
    if (this.config.consent && this.config.enrolled) { await this.send("paired"); await this.resume(); }
    else { await this.send("paired"); await this.refresh(); }
    return true;
  }
  enroll() {
    this.pendingSecret = totp.newSecret();
    this.emit();
    const account = (this.config.bot && this.config.bot.name) || "Remote";
    return { secret: this.pendingSecret, uri: totp.uri({ secret: this.pendingSecret, account }) };
  }
  confirmEnroll(code) {
    if (!this.pendingSecret) return false;
    const step = totp.verify(this.pendingSecret, code, { ms: this.now() });
    if (!step) return false;
    this.saveConfig({ secret: this.pendingSecret, enrolled: true });
    this.saveState({ lastStep: step, unlockedUntil: 0, badCodes: 0 });
    this.pendingSecret = null;
    this.emit();
    return true;
  }
  async consent() {
    if (!(this.tg && this.config.paired && this.config.enrolled)) return { error: "Finish the steps before this one first." };
    this.saveConfig({ consent: true, folder: this.folder || this.config.folder || null });
    const r = await this.resume();
    if (r.ok) await this.send("connected");
    return r;
  }
  async unpair() {
    this.pause("unpaired");
    this.saveConfig({ paired: null });
    this.emit();
  }
  setAwake(on) { this.saveConfig({ awake: !!on }); this.emit(); }
  async remove() {
    await this.stopLoop(true);
    this.store.remove();
    this.load();
    this.buttons.clear(); this.question = null; this.pairing = null; this.pendingPair = null; this.pendingSecret = null; this.problem = null;
    this.emit();
  }

  async dispose() {
    if (this.beat) clearInterval(this.beat);
    this.beat = null;
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
    await this.stopLoop(true);
  }
}

module.exports = { RemoteService, COMMANDS, LOCKDOWN, UNLOCK_MS, PAIR_MS, BUTTON_MS, CODE_TRIES, RATE, CONFLICT_MS };
