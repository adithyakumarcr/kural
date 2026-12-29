// A folder with an index.html and nothing to run: served as it is, only to this computer.
const http = require("http"), fs = require("fs"), path = require("path");
const { real, inside, posix } = require("./paths"), { isSecret } = require("../core/secrets");

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".ico": "image/x-icon", ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf", ".wasm": "application/wasm", ".txt": "text/plain; charset=utf-8", ".mp4": "video/mp4" };

/** changed: a file the page had from here is another one now. Only those are looked at, whatever else lies in the folder. */
async function serveFolder(dir, log = () => {}, changed = () => {}, every = 600) {
  const root = real(dir), had = new Map(), sign = (file) => fs.promises.stat(file).then((s) => `${s.mtimeMs} ${s.size}`, () => "gone");
  const server = http.createServer((q, a) => {
    const end = (code, text = "") => { a.writeHead(code, { "content-type": "text/plain" }); a.end(text); log(`${code} ${q.url}`); };
    // only as 127.0.0.1 or localhost: a web page that points its own name at this port gets nothing
    if (!/^(127\.0\.0\.1|localhost):\d+$/.test(q.headers.host || "")) return end(403);
    if (q.method !== "GET" && q.method !== "HEAD") return end(405);
    let p; try { p = decodeURIComponent(q.url.split(/[?#]/)[0]); } catch { return end(400); }
    let file = path.join(root, path.normalize("/" + p));
    try { if (fs.statSync(file).isDirectory()) { if (!p.endsWith("/")) { a.writeHead(301, { location: encodeURI(p.replace(/^\/+/, "/") + "/") }); return a.end(); } file = path.join(file, "index.html"); } } catch { return end(404, "Not found"); }
    const rel = inside(root, real(file));
    if (rel === null || isSecret(posix(rel)) || isSecret(posix(path.relative(root, file))) || rel.split(path.sep).some((x) => x.startsWith("."))) return end(404, "Not found");
    const s = fs.createReadStream(file);
    s.on("open", () => { if (had.size < 500 && !had.has(file)) { had.set(file, ""); sign(file).then((v) => had.set(file, v)); } a.writeHead(200, { "content-type": TYPES[path.extname(file).toLowerCase()] || "application/octet-stream", "cache-control": "no-store", "x-content-type-options": "nosniff" }); if (q.method === "HEAD") { a.end(); s.destroy(); } else s.pipe(a); });
    s.on("error", () => end(404, "Not found"));
  });
  await new Promise((done, bad) => { server.once("error", bad); server.listen(0, "127.0.0.1", done); });
  let looks = false; const timer = setInterval(async () => { if (looks) return; looks = true; let n = 0; for (const [f, was] of [...had]) { const v = was && await sign(f); if (v && v !== "gone" && v !== was) { had.set(f, v); n++; } } looks = false; if (n) changed(); }, every); timer.unref();      // ("gone": a program that writes a file anew takes it away for a moment)
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => { clearInterval(timer); server.close(); server.closeAllConnections(); } };
}
module.exports = { serveFolder };
