// Kural Remote's gate (no vscode): what one Telegram update may do. A pure function: the update, Remote's state and
// the time in, one action out. test/remote-gate.test.js is the specification (as test/permissions.test.js is for
// permissions). Spec: docs/superpowers/specs/2026-12-12-kural-remote-design.md ("The gate").
//
// "You" = the paired numeric ID as sender AND as the chat, a private chat, not a bot. Never the username. Dropped
// whoever sends them: edited and forwarded messages, messages through another bot, anything but text, a photo or a
// document (voice, stickers, locations, contacts…). A request goes to the chat at once (no Start/Cancel: Adithya,
// 12 Dec 2026); a photo or document goes with its caption as the request.
const { fileOf, MAX_FILE } = require("./files");

const STALE_MS = 600000;          // a message older than 10 minutes (Telegram's clock) isn't acted on
const MAX_TEXT = 4000;
const PAIR_TRIES = 5;

const digits = (s) => String(s || "").replace(/[\s-]/g, "");
const isText = (m) => typeof m.text === "string";

// s: { phase: "off" | "setup" | "on", paired: { id } | null, pairing: { code, until, tries } | null, unlockedUntil,
//      busy, question: { pid } | null, buttons: Map<key, { until, used }> }
// opts: { now, serverNow }
function decide(update, s = {}, { now = Date.now(), serverNow = now } = {}) {
  const drop = (why) => ({ act: "drop", why });
  if (!update || typeof update !== "object") return drop("kind");
  if (s.phase === "off") return drop("off");
  const paired = s.paired && Number.isSafeInteger(s.paired.id) ? s.paired.id : null;

  // A button press.
  if (update.callback_query) {
    const cq = update.callback_query, from = cq.from || {}, chat = (cq.message && cq.message.chat) || {};
    const you = paired !== null && from.id === paired && chat.id === paired && chat.type === "private" && !from.is_bot;
    if (!you) return drop("stranger");
    if (s.phase !== "on") return drop("notOn");
    const callbackId = cq.id;
    if (!(s.unlockedUntil > now)) return { act: "say", kind: "locked", callbackId };
    const b = s.buttons && typeof cq.data === "string" ? s.buttons.get(cq.data) : null;
    if (!b || b.used || !(b.until > now)) return { act: "say", kind: "expired", callbackId };
    return { act: "press", key: cq.data, callbackId };
  }

  const m = update.message;
  if (!m || typeof m !== "object") return drop("kind");               // edited_message, channel posts, anything else
  if (m.edit_date) return drop("edited");
  if (m.forward_origin || m.forward_from || m.forward_from_chat || m.forward_date || m.forward_sender_name) return drop("forwarded");
  if (m.via_bot) return drop("viaBot");
  const file = fileOf(m);
  if (!isText(m) && !file) return drop("notText");                     // voice, stickers, locations, contacts…
  const from = m.from || {}, chat = m.chat || {};
  if (from.is_bot) return drop("bot");
  if (chat.type !== "private") return drop("notPrivate");
  if (from.id !== chat.id) return drop("notSame");
  const text = (isText(m) ? m.text : typeof m.caption === "string" ? m.caption : "").trim();

  // Pairing: open for 10 minutes and five tries, only a code noticed. Anyone may try (the computer still asks).
  const p = s.pairing;
  const pairCmd = /^\/(pair|start)(?:@\w+)?\s+([\d\s-]{6,20})$/i.exec(text);
  if (p && p.until > now && (p.tries || 0) < PAIR_TRIES && pairCmd && !file) {
    return digits(pairCmd[2]) === digits(p.code)
      ? { act: "pairAsk", from: { id: from.id, first_name: from.first_name, username: from.username } }
      : { act: "pairMiss" };
  }

  const you = paired !== null && from.id === paired;
  if (!you) return drop("stranger");
  if (s.phase !== "on") return drop("notOn");

  // (A photo's or document's caption is never a command: /lock and the rest are typed.)
  const cmd = file ? null : /^\/([a-z]+)(?:@\w+)?(?:\s+([\s\S]*))?$/i.exec(text);
  const name = cmd ? cmd[1].toLowerCase() : null, arg = cmd ? (cmd[2] || "").trim() : "";

  // /lock always works, also late: stopping must never be refused.
  if (name === "lock") return { act: "lock" };
  const date = Number(m.date) * 1000;
  if (!Number.isFinite(date) || serverNow - date > STALE_MS) return { act: "say", kind: "stale" };

  if (!file && (/^(hi|hello|hey|hallo|moin)[\s.!?]*$/i.test(text) || name === "status" || (name === "start" && !arg))) return { act: "status" };
  if (name === "stop") return { act: "stop" };
  if (name === "unlock") return arg ? { act: "unlock", code: arg, messageId: m.message_id } : { act: "say", kind: "locked" };

  if (!(s.unlockedUntil > now)) return { act: "say", kind: "locked" };

  if (file) {
    if (!file.kind) return { act: "say", kind: "fileType" };
    if (file.size > MAX_FILE) return { act: "say", kind: "tooBig" };
    if (text.length > MAX_TEXT) return { act: "say", kind: "tooLong" };
    return { act: "files", file, text, group: typeof m.media_group_id === "string" ? m.media_group_id : null };
  }
  if (name === "new") return { act: "new" };
  if (name === "model") return { act: "model" };
  if (name === "chats") return { act: "chats" };
  if (name === "undo") return { act: "undo" };
  if (name) return { act: "say", kind: "unknown" };
  if (!text) return drop("empty");
  if (text.length > MAX_TEXT) return { act: "say", kind: "tooLong" };
  if (s.question) return { act: "answer", text };
  return { act: "request", text };
}

module.exports = { decide, STALE_MS, MAX_TEXT, PAIR_TRIES };
