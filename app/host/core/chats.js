// The chats on disk: <data>/chats/<id>/events.jsonl, one event per line, written before a page hears of it. chat.mjs makes the chat
// from them. When the file is long it is written new as one "all" line. A crash loses at most the line that was being written.
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const { newChat, apply, metaOf, META } = require("../../protocol/chat.mjs"), files = require("./files");
const uid = (p) => `${p}-${Date.now().toString(36)}${crypto.randomBytes(5).toString("hex")}`, LONG = 4000, BIG = 5 << 20, HOLD = 250;

module.exports = (ctx) => {
  const dir = path.join(ctx.data, "chats"), bin = path.join(ctx.data, "deleted"), open = new Map(), S = ctx.S; let gen = 0 /* one more with every chat that comes or goes */; fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = (id) => path.join(dir, id, "events.jsonl"), okId = (id) => /^c-[a-z0-9]+$/.test(id), list = path.join(ctx.data, "chats.json");
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), time = (f) => { try { return fs.statSync(f).mtimeMs; } catch { return 0; } };
  // An older copy lies beside the list, for the day it can't be read. It keeps the time of what is in it, so a chat that is newer is read from its own file
  let stale = false, slow = null, copied = 0; const writeList = () => { if (Date.now() - copied > 36e5) try { const s = fs.statSync(list); fs.copyFileSync(list, `${list}.old`); fs.utimesSync(`${list}.old`, s.atime, s.mtime); copied = Date.now(); } catch { /* no older copy then */ } files.write(list, JSON.stringify(S.chats)); stale = false; clearTimeout(slow); slow = null; }, saveList = files.later(writeList, 300);
  /** What a chat does right now changes at every step and is of no use after a start: the list is not written for it. A minute later it is, or with the next thing that counts. */
  const PASSING = new Set(["sub", "at"]), passing = (a, b) => a?.status === "run" && b.status === "run" && Object.keys(b).every((k) => PASSING.has(k) || same(a[k], b[k])), saveSoon = () => { stale = true; slow ||= setTimeout(() => { slow = null; if (stale) saveList(); }, ctx.options?.slow || 6e4); slow.unref?.(); };
  /** A line in the middle that can't be read: the file is kept once as it is, for the short form would be written over it. */
  const bad = (id, at, len) => { const f = `${file(id)}.damaged`; if (!fs.existsSync(f)) try { ctx.log(`chat ${id}: ${len} bytes at ${at} can't be read, the file is kept as it is`); fs.copyFileSync(file(id), f); } catch (e) { ctx.log(`chat ${id}: ${e.message}`); } };
  /** Nothing of a chat can be read, or not what it is: its file is kept beside its place, and host.js tells him. */
  let old = null; const broken = [], known = (id) => S.chats[id] || old?.[id], lost = (id) => { const f = `${file(id)}.damaged`; ctx.log(`chat ${id}: its file can't be read, it is kept as it is`); try { files.again(() => fs.renameSync(file(id), fs.existsSync(f) ? `${f}-${Date.now()}` : f)); } catch (e) { ctx.log(`chat ${id}: ${e.message}`); } broken.push(known(id)?.title || ""); if (S.chats[id]) { delete S.chats[id]; gen++; saveList(); ctx.emit("chat.gone", { id }); } ctx.fire("chat:broken"); };
  // x = {chat, n, lines, wait: text events that are not on disk yet, h: open file}
  function load(id) {
    let x = open.get(id); if (x) { x.used = Date.now(); return x; } if (!okId(id)) return null; let b; try { b = fs.readFileSync(file(id)); } catch (e) { if (e.code === "ENOENT") return null; ctx.log(`chat ${id}: ${e.message}`); throw ctx.no("read", `This chat could not be read (${e.code || e.message}). It is still on the disk.`); }
    x = { chat: newChat({ id }), n: 0, lines: 0, more: 0, wait: [], h: null, t: null }; let whole = b.length > 0;      // the first line says what the chat is. The list knows that too: then what follows is still his
    for (let i = 0; i < b.length;) {                                                      // line by line: a file can be longer than a text may be
      let j = b.indexOf(10, i); if (j < 0) j = b.length; const len = j - i; let e = null; if (len) try { e = JSON.parse(b.toString("utf8", i, j)); } catch { if (!i) { whole = false; if (!known(id)) break; x.chat = newChat({ ...known(id), id }); } if (j < b.length) bad(id, i, j - i); /* cut off by a crash, or damaged */ } i = j + 1; if (!e) continue;
      x.lines++; if (e.k === "all") { x.chat = newChat(e.chat); x.n = e.n; x.more = 0; } else { apply(x.chat, e); x.n++; x.more += len; }
    }
    if (!whole && !x.lines) return lost(id), null; x.used = Date.now(); open.set(id, x); if (!whole) { broken.push(x.chat.title); try { short(id, x); } catch (e) { ctx.log(`chat ${id}: ${e.message}`); } ctx.fire("chat:broken"); } return x;
  }
  const put = (id, x, text) => { if (x.h === null) { fs.mkdirSync(path.dirname(file(id)), { recursive: true, mode: 0o700 }); x.h = fs.openSync(file(id), "a", 0o600); try { const { size } = fs.fstatSync(x.h); if (size) { const b = Buffer.alloc(1), r = fs.openSync(file(id), "r"); fs.readSync(r, b, 0, 1, size - 1); fs.closeSync(r); if (b[0] !== 10) fs.writeSync(x.h, "\n"); } } catch { /* a new file */ } } const was = fs.fstatSync(x.h).size; try { fs.writeFileSync(x.h, text); x.more += Buffer.byteLength(text); } catch (e) { try { fs.ftruncateSync(x.h, was); } catch { try { fs.closeSync(x.h); } catch { /* gone */ } x.h = null; /* half a line stays (Windows refuses this for a file that is only added to): opened again, the next one begins on a line of its own */ } throw e; } };
  /** Chats at work, their text waits for the disk. One or a few: a quarter of a second. Many at once (a hundred agents) take turns, together some thirty times a second, none longer than four seconds: his computer's disk is not theirs alone. */
  const busy = new Set(), hold = () => Math.min(4000, Math.max(HOLD, busy.size * 33));
  const flushOne = (id, x) => { clearTimeout(x.t); x.t = null; if (x.wait.length) { put(id, x, x.wait.map((e) => JSON.stringify(e) + "\n").join("")); x.lines += x.wait.length; x.wait = []; } };
  /** Later, by itself: a full disk must not end the host. It tries again until there is room. */
  const flushLater = (id, x, ms = 0) => { if (x.t) return; ms ||= hold(); x.t = setTimeout(() => { try { flushOne(id, x); } catch (e) { if (!ctx.disk.failed(e)) ctx.log(`chat ${id}: ${e.message}`); flushLater(id, x, 3000); } }, ms); };
  function short(id, x) { flushOne(id, x); if (x.h !== null) { fs.closeSync(x.h); x.h = null; } files.write(file(id), JSON.stringify({ k: "all", n: x.n, chat: x.chat }) + "\n"); x.lines = 1; x.more = 0; }
  /** A chat nobody used for half an hour leaves the memory. It comes back from the disk. */
  setInterval(() => { for (const [id, x] of open) if (x.chat.status === "idle" && !x.wait.length && !x.t && Date.now() - (x.used || 0) > 18e5) { { if (x.loose) try { short(id, x); /* the number of its events, as the pages know it */ } catch { continue; } if (x.h !== null) fs.closeSync(x.h); open.delete(id); } } }, 6e5).unref();
  /** Many chats at once (1.x comes over) go to the pages together, four times a second: a message for each kept the window busy for minutes. As they stand then, not as they were made. */
  let crowd = [], soon = null; const told = () => { clearTimeout(soon); soon = null; const l = crowd.map((id) => S.chats[id]).filter(Boolean); crowd = []; if (l.length) ctx.emit("chat.metas", { list: l }); };
  function meta(x, many) { const m = metaOf(x.chat); const was = S.chats[m.id]; if (same(m, was)) return; if (!was) gen++; S.chats[m.id] = m; passing(was, m) ? saveSoon() : saveList(); if (many) { crowd.push(m.id); soon ||= setTimeout(told, HOLD); } else ctx.emit("chat.meta", { id: m.id, set: m }); }
  /** What waits, too, when many chats write: what only says what goes on at this moment, and the finished words and steps of an agent (its program has them as well). A message, a question and how a chat stands never wait. */
  const brief = (e) => (e.k === "chat" ? Object.keys(e.set || {}).every((k) => PASSING.has(k)) : e.k === "rows" && e.set.every(([, f]) => Object.keys(f).every((k) => k === "now" || k === "tok"))),
    calm = (x, e) => brief(e) || (!!x.chat.parent && (e.k === "set" || (e.k === "add" && e.item.k !== "me" && e.item.k !== "ask")));
  /** One event: applied, on disk, then to the pages. Text, output of commands and the lines of a file that is being written wait a moment for the disk (hold). When the disk refuses, the event
   *  waits in memory and is written later: a chat must be able to end. sure: then it throws instead, and nothing happened (a message of his). */
  function ev(c, e, sure = false, many = false) {
    const id = typeof c === "string" ? c : c.id, x = load(id); if (!x) throw ctx.no("gone", "This chat is not there any more."); e = structuredClone(e);
    if (e.k === "live") { apply(x.chat, e); x.n++; x.loose = true; ctx.emit("chat.event", { id, n: x.n, e }); return x.chat; }      // what is being written this moment: only for the pages. The disk hears of the finished message
    if (e.k === "text" || e.k === "out" || (!sure && busy.size > 8 && calm(x, e)) || (e.k === "chat" && Object.keys(e.set).every((k) => k === "writing" || k === "tail"))) { x.wait.push(e); flushLater(id, x); } else { x.wait.push(e); try { flushOne(id, x); } catch (err) { const t = ctx.disk.failed(err); if (sure || !t) x.wait.pop(); if (x.wait.length) flushLater(id, x, 3000); if (sure || !t) throw t ? ctx.no("disk", t) : err; } }
    apply(x.chat, structuredClone(e)); x.n++; x.chat.status === "idle" ? busy.delete(id) : busy.add(id); ctx.emit("chat.event", { id, n: x.n, e }); ctx.fire("chat:event", id, e); if (e.k === "chat") meta(x, many); if (x.chat.status === "idle" ? x.lines > LONG || x.more > BIG : x.more > BIG * 6) try { short(id, x); } catch (err) { ctx.log(`chat ${id}: ${err.message}`); } return x.chat;
  }
  const get = (id) => load(id)?.chat || null, need = (id) => get(id) || (() => { throw ctx.no("gone", "This chat is not there any more."); })();
  function add(c, item, sure) { item = { id: uid("i"), at: Date.now(), ...item }; ev(c, { k: "add", item }, sure); return item.id; }
  /** many: one of a lot, see told(). */
  function create(o = {}, many = false) { const id = uid("c"), now = Date.now(), chat = newChat({ made: now, at: now, ...o, id }), x = { chat, n: 0, lines: 0, more: 0, wait: [], h: null, t: null }; x.used = now; open.set(id, x); short(id, x); meta(x, many); return chat; }
  function remove(id) {
    const x = load(id); if (!x) return;
    // What a full disk can refuse comes first: then the chat stays whole where it was, and he can try again
    fs.mkdirSync(bin, { recursive: true, mode: 0o700 }); try { flushOne(id, x); } catch (e) { if (!ctx.disk.failed(e)) throw e; } if (x.h !== null) { fs.closeSync(x.h); x.h = null; } fs.rmSync(path.join(bin, id), { recursive: true, force: true }); files.again(() => fs.renameSync(path.join(dir, id), path.join(bin, id)));
    clearTimeout(x.t); busy.delete(id); open.delete(id); delete S.chats[id]; gen++; saveList(); try { saveList.now(); } catch (e) { if (!ctx.disk.failed(e)) ctx.log(`chats: ${e.message}`); saveList(); }
    try { files.write(path.join(bin, id, GONE), String(Date.now())); } catch (e) { ctx.log(`deleted ${id}: ${e.message}`); /* it counts from the next start then */ } ctx.emit("chat.gone", { id });
  }
  /** A deleted chat goes from the disk 30 days later, with its pictures. The copies of its files go with the next look at all copies (changes/store.js). */
  /** A copy of a chat, made before Kural gave copies their own pictures, still shows them from here. */
  const shown = (id) => [dir, bin].some((d) => fs.readdirSync(d).some((c) => { if (c === id) return false; try { return new RegExp(`[\\\\/]ai[\\\\/]+${id}[\\\\/]`).test(fs.readFileSync(path.join(d, c, "events.jsonl"), "utf8")); } catch (e) { return !["ENOENT", "ENOTDIR"].includes(e.code); } }));
  const GONE = "deleted-at", DAYS = 30; function empty() {
    let l = []; try { l = fs.readdirSync(bin); } catch { return; } for (const id of l) if (okId(id) && !S.chats[id]) try { const f = path.join(bin, id, GONE); let at = 0; try { at = +fs.readFileSync(f, "utf8"); } catch (e) { if (e.code !== "ENOENT") throw e; } if (!(at > 0) || at > Date.now()) files.write(f, String(Date.now())); else if (Date.now() - at > DAYS * 864e5) { fs.rmSync(path.join(bin, id), { recursive: true, force: true }); const a = path.join(ctx.data, "ai", id); if (fs.existsSync(a) && !shown(id)) fs.rmSync(a, { recursive: true, force: true }); /* what ChatGPT and Gemini made for it */ } } catch (e) { ctx.log(`deleted ${id}: ${e.message}`); }
  }
  function restore(id) { if (!okId(id) || !fs.existsSync(path.join(bin, id))) throw ctx.no("gone", "This chat is not there any more."); files.again(() => fs.renameSync(path.join(bin, id), path.join(dir, id))); fs.rmSync(path.join(dir, id, GONE), { force: true }); meta(load(id)); }
  // the list is only a copy, written a moment later than the chats: a chat that is missing in it or newer than it (a crash) is read from its own file. Read only: a chat
  // that is written here is newer than the list again, and every start would read and write them all. It leaves the memory at once, he has not opened it
  { let when = 0; for (const f of [list, `${list}.old`]) if (!old) try { when = time(f); old = JSON.parse(files.again(() => fs.readFileSync(f, "utf8"))); } catch (e) { old = null; if (e.code !== "ENOENT") ctx.log(`${path.basename(f)}: ${e.message}. The chats are read from their own files`); } old ||= {};
    for (const id of fs.readdirSync(dir)) if (okId(id)) { if (old[id] && time(file(id)) <= when - 50) S.chats[id] = { ...META(), ...old[id] }; else { let x = null; try { x = load(id); } catch { if (old[id]) S.chats[id] = { ...META(), ...old[id] }; } if (x) { S.chats[id] = metaOf(x.chat); if (x.chat.status === "idle" && x.h === null && !x.wait.length) open.delete(id); } } } saveList(); }
  empty(); setInterval(empty, 216e5).unref();
  return { empty,
    get gen() { return gen; }, broken, get unwritten() { return [...open.values()].some((x) => x.wait.length > 0); }, uid, get, need, ev, add, create, told, remove, restore, all: () => Object.values(S.chats), set: (c, set, many) => ev(c, { k: "chat", set }, false, many),
    /** Kural closes. (Windows replaces no file that is still open.) */
    flush() { for (const [id, x] of open) try { flushOne(id, x); if (x.h !== null) { fs.closeSync(x.h); x.h = null; } } catch (e) { ctx.log(`chat ${id}: ${e.message}`); } if (stale) saveList(); try { saveList.now(); } catch (e) { ctx.log(`chats: ${e.message}`); /* the next start makes it again */ } },
    handlers: { "chat.open": ({ id }) => { need(id); const x = load(id); return { chat: x.chat, n: x.n }; } },   // the others are the engine's (claude/)
  };
};
