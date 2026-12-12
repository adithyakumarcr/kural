// A stand-in for Telegram's Bot API on 127.0.0.1, for Kural Remote's tests (and for trying Kural: start it with
// `node test/fake-telegram.js [port]` and Kural with KURAL_TELEGRAM_API=http://127.0.0.1:<port>). Only what Remote uses.
//   push(update)           a user's message or button press arrives (update_id added)
//   sent / calls           what the bot sent (sendMessage) / every call with its parameters
//   fail(method, code, description, { times, retryAfter })   the next call(s) of a method fail
//   setDate(ms)            Telegram's clock (the Date header) for the next answers
//   webhook                getWebhookInfo's url (someone else set one)
//   addFile(bytes, size?)  a file someone sent: → its file_id (getFile + /file/bot<token>/<path> give it back)
const http = require("http");

const TOKEN = "123456789:AAEexampleTOKENexampleTOKENexample12345";

class FakeTelegram {
  constructor({ token = TOKEN, bot = { id: 999000, is_bot: true, first_name: "Test Home Server", username: "test_home_bot", can_join_groups: true } } = {}) {
    Object.assign(this, { token, bot });
    this.updates = []; this.nextId = 1; this.nextMessage = 100;
    this.sent = []; this.calls = []; this.fails = []; this.waiters = []; this.webhook = ""; this.date = null; this.settings = {};
    this.files = new Map(); this.downloads = 0;
  }
  start(port = 0) {
    this.server = http.createServer((req, res) => this.handle(req, res));
    return new Promise((resolve) => this.server.listen(port, "127.0.0.1", () => { this.base = `http://127.0.0.1:${this.server.address().port}`; resolve(this.base); }));
  }
  stop() {
    for (const w of this.waiters) w.done([]);
    this.waiters = [];
    if (!this.server) return Promise.resolve();
    this.server.closeAllConnections();
    return new Promise((resolve) => this.server.close(() => resolve()));
  }
  setDate(ms) { this.date = ms; }
  now() { return this.date == null ? Date.now() : this.date; }
  fail(method, code, description = "failed", { times = 1, retryAfter } = {}) { this.fails.push({ method, code, description, times, retryAfter }); }
  push(update) {
    const u = { update_id: this.nextId++, ...update };
    this.updates.push(u);
    const ws = this.waiters; this.waiters = [];
    for (const w of ws) w.done(this.pending(w.offset));
    return u;
  }
  // A text message from a Telegram user (from: { id, … }), dated by Telegram's clock unless given.
  message(from, text, extra = {}) {
    return this.push({ message: { message_id: this.nextMessage++, date: Math.floor(this.now() / 1000), text, from: { is_bot: false, first_name: "Adithya", ...from }, chat: { id: from.id, type: "private" }, ...extra } });
  }
  addFile(bytes, size) {
    const id = `file${this.files.size + 1}`;
    this.files.set(id, { bytes: Buffer.from(bytes), path: `documents/${id}.bin`, size: size == null ? Buffer.from(bytes).length : size });
    return id;
  }
  // A photo (Telegram sends several sizes; the last is the biggest) or a document, with an optional caption.
  photo(from, fileId, extra = {}) {
    const f = this.files.get(fileId);
    return this.push({ message: { message_id: this.nextMessage++, date: Math.floor(this.now() / 1000), from: { is_bot: false, first_name: "Adithya", ...from }, chat: { id: from.id, type: "private" },
      photo: [{ file_id: "thumb", file_unique_id: "t", width: 90, height: 90, file_size: 100 }, { file_id: fileId, file_unique_id: "u" + fileId, width: 1280, height: 720, file_size: f ? f.size : 1 }], ...extra } });
  }
  document(from, fileId, fileName, mime, extra = {}) {
    const f = this.files.get(fileId);
    return this.push({ message: { message_id: this.nextMessage++, date: Math.floor(this.now() / 1000), from: { is_bot: false, first_name: "Adithya", ...from }, chat: { id: from.id, type: "private" },
      document: { file_id: fileId, file_unique_id: "u" + fileId, file_name: fileName, mime_type: mime, file_size: f ? f.size : 1 }, ...extra } });
  }
  // A press on one of the bot's buttons.
  press(from, data, messageId = 1) {
    return this.push({ callback_query: { id: `cb${this.nextId}`, data, from: { is_bot: false, ...from }, message: { message_id: messageId, chat: { id: from.id, type: "private" } } } });
  }
  pending(offset) {
    if (offset < 0) return this.updates.slice(offset);
    return this.updates.filter((u) => u.update_id >= offset);
  }
  methods(name) { return this.calls.filter((c) => c.method === name); }

  handle(req, res) {
    let raw = "";
    req.on("data", (c) => { raw += c; });
    req.on("end", () => {
      // A file's bytes: /file/bot<token>/<path>.
      const fm = /^\/file\/bot([^/]+)\/(.+)$/.exec(req.url || "");
      if (fm) {
        const f = [...this.files.values()].find((x) => x.path === fm[2]);
        this.downloads++;
        if (fm[1] !== this.token || !f) { res.writeHead(404); return res.end("Not Found"); }
        res.writeHead(200, { "content-type": "application/octet-stream" });
        return res.end(f.bytes);
      }
      const m = /^\/bot([^/]+)\/(\w+)$/.exec(req.url || "");
      const send = (status, body) => {
        if (res.writableEnded) return;
        res.writeHead(status, { "content-type": "application/json", date: new Date(this.now()).toUTCString() });
        res.end(JSON.stringify(body));
      };
      if (!m || m[1] !== this.token) return send(m ? 401 : 404, { ok: false, error_code: m ? 401 : 404, description: m ? "Unauthorized" : "Not Found" });
      let p = {};
      try { p = raw ? JSON.parse(raw) : {}; } catch { return send(400, { ok: false, error_code: 400, description: "Bad Request: can't parse JSON" }); }
      const method = m[2];
      this.calls.push({ method, params: p });
      const f = this.fails.find((x) => x.method === method && x.times > 0);
      if (f) {
        f.times--;
        return send(f.code, { ok: false, error_code: f.code, description: f.description, ...(f.retryAfter ? { parameters: { retry_after: f.retryAfter } } : {}) });
      }
      const ok = (result) => send(200, { ok: true, result });
      switch (method) {
        case "getMe": return ok(this.bot);
        case "getUpdates": {
          const offset = Number(p.offset || 0);
          if (offset > 0) this.updates = this.updates.filter((u) => u.update_id >= offset);   // (confirmed)
          const now = this.pending(offset);
          if (now.length || !p.timeout) return ok(now);
          const w = { offset, done: (list) => { clearTimeout(w.t); ok(list); } };
          w.t = setTimeout(() => { this.waiters = this.waiters.filter((x) => x !== w); ok([]); }, Number(p.timeout) * 1000);
          this.waiters.push(w);
          res.on("close", () => { clearTimeout(w.t); this.waiters = this.waiters.filter((x) => x !== w); });
          return;
        }
        case "sendMessage": {
          const message = { message_id: this.nextMessage++, date: Math.floor(this.now() / 1000), chat: { id: p.chat_id, type: "private" }, text: p.text };
          this.sent.push({ ...p, message_id: message.message_id });
          return ok(message);
        }
        case "getFile": {
          const f = this.files.get(p.file_id);
          if (!f) return send(400, { ok: false, error_code: 400, description: "Bad Request: invalid file_id" });
          if (f.size > 20 * 1024 * 1024) return send(400, { ok: false, error_code: 400, description: "Bad Request: file is too big" });
          return ok({ file_id: p.file_id, file_unique_id: "u" + p.file_id, file_size: f.size, file_path: f.path });
        }
        case "getWebhookInfo": return ok({ url: this.webhook, pending_update_count: this.updates.length });
        case "deleteWebhook": this.webhook = ""; if (p.drop_pending_updates) this.updates = []; return ok(true);
        case "setMySettings": Object.assign(this.settings, p); if ("can_join_groups" in p) this.bot = { ...this.bot, can_join_groups: !!p.can_join_groups }; return ok(true);
        case "editMessageText": case "editMessageReplyMarkup": case "deleteMessage": case "answerCallbackQuery":
        case "setMyName": case "setMyDescription": case "setMyShortDescription": case "setMyCommands":
          return ok(true);
        default: return send(404, { ok: false, error_code: 404, description: "Not Found: method not found" });
      }
    });
  }
}

module.exports = { FakeTelegram, TOKEN };

if (require.main === module) {
  const t = new FakeTelegram();
  t.start(Number(process.argv[2]) || 0).then((base) => console.log(`fake Telegram at ${base}, token ${t.token}`));
}
