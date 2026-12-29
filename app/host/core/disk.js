// Kural can't write to its folder: the disk is full, or it can only be read. That must stop nobody for ever. What the chats say is kept in
// memory and written later (chats.js), a line above the box says so (state.faults, "disk"), and an answer that could not go on without the
// disk waits: ctx.fire("disk:free") says when there is room again.
const fs = require("fs"), os = require("os"), path = require("path");
const FULL = /^(ENOSPC|EDQUOT)$/, OTHER = /^(EACCES|EPERM|EIO|EMFILE|ENFILE)$/, ROOM = 2 << 20;
/** An error of the disk in plain words, "" for any other. Also from the words of a program that ran into it. data: Kural's folder; a file of his
 *  that can't be read is no trouble of Kural's. */
function words(e, data = "") {
  const c = e?.code || /\b(ENOSPC|EDQUOT|EROFS)\b/.exec(String(e?.message || e || ""))?.[1] || "", t = String(e?.message || e || "");
  if (FULL.test(c) || /no space left on device|disk quota exceeded|the disk is full/i.test(t)) return "The disk is full. Make some room, then Kural goes on by itself.";
  if (c === "EROFS" || /read-only file system/i.test(t)) return "The disk can only be read now. When Kural can write again, it goes on by itself.";
  return OTHER.test(c) && (e.path ? !!data && String(e.path).startsWith(data) : /^(write|fsync)$/.test(e.syscall)) ? `Kural can’t write to its folder${data ? ` ${data.replace(os.homedir(), "~")}` : ""} (${c}). When it can again, it goes on by itself.` : "";
}
module.exports = (ctx, { every = 3000 } = {}) => {
  let on = false, last = 0, timer = null; const file = path.join(ctx.data, "room.tmp"), show = (t) => ctx.set("faults", [...(t ? [{ id: "disk", tone: "bad", t }] : []), ...ctx.S.faults.filter((f) => f.id !== "disk")]);
  const room = () => { try { fs.writeFileSync(file, Buffer.alloc(ROOM), { mode: 0o600 }); return true; } catch { return false; } finally { try { fs.rmSync(file, { force: true }); } catch { /* it can only be read */ } } };
  // free: it was not refused for a while, and a file of some size fits
  const look = () => { if (Date.now() - last < every || !room()) return; on = false; clearInterval(timer); show(""); ctx.log("disk: there is room again"); ctx.fire("disk:free"); };
  return {
    get full() { return on; },
    /** Something could not be written. Returns the plain words when it was the disk, else "". */
    failed(e) { const t = words(e, ctx.data); if (!t) return ""; last = Date.now(); if (!on) { on = true; ctx.log(`disk: ${e?.code || ""} ${e?.message || e}`); show(t); timer = setInterval(look, every); timer.unref?.(); } return t; },
    stop() { clearInterval(timer); },
  };
};
module.exports.words = words;
