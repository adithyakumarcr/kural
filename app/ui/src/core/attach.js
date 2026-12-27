// What a file from +, the clipboard or a drop becomes in the message. There is no size limit: a file on the disk goes by its
// path and the AI reads it there; small text goes along as words; a picture too large for the AI is made smaller for it. A file
// without a path (pasted) goes along whole, and the host keeps it as a file of the chat (host/claude/added.js).
export const TEXT = 200000, PICTURE = 3.6e6, SIDE = 2000;      // what the host sends as words; a picture's bytes and long side
const PICTURES = /^image\/(png|jpeg|gif|webp|bmp)$/;

export const fit = (w, h, side = SIDE) => { const k = Math.min(1, side / Math.max(w, h)); return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))]; };
const url = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });
/** The picture as the AI can take it, or null when it can't be drawn. */
async function smaller(f) {
  let b; try { b = await createImageBitmap(f); } catch { return null; }
  if (b.width <= SIDE && b.height <= SIDE && f.size <= PICTURE && f.type !== "image/bmp") return url(f);
  let [w, h] = fit(b.width, b.height), type = f.type === "image/png" ? "image/png" : "image/jpeg", q = 0.9;
  for (;;) {
    const c = new OffscreenCanvas(w, h), g = c.getContext("2d");
    if (type === "image/jpeg") { g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); }      // what was clear would be black
    g.drawImage(b, 0, 0, w, h); const out = await c.convertToBlob({ type, quality: q });
    if (out.size <= PICTURE || w < 200) return url(out);
    if (type === "image/png") type = "image/jpeg"; else if (q > 0.6) q -= 0.15; else [w, h] = [Math.round(w * 0.8), Math.round(h * 0.8)];
  }
}
/** path: where it lies on the disk, "" for a pasted one. secret: it may hold a password, so its words go along as before. */
export async function chipFor(f, { path = "", folder = false, secret = false } = {}, { picture = smaller, data = url } = {}) {
  const disk = path && !secret ? { path, disk: true } : {};
  if (folder) return path ? { k: "folder", t: f.name, path, disk: true } : null;
  if (PICTURES.test(f.type)) { const d = await picture(f); if (d) return { k: "image", t: f.name || "Screenshot", data: d, ...disk }; }
  if (f.size <= TEXT && !(await f.slice(0, 8000).text()).includes("\u0000")) { const t = await f.text(); if (!t.includes("\u0000")) return { k: "file", t: f.name, data: t }; }
  return path ? { k: "file", t: f.name, path, disk: true } : { k: "file", t: f.name, data: await data(f), keep: true };
}
