// A folder with an index.html and nothing to run: served as it is, only to this computer.
const http = require("http"), fs = require("fs"), path = require("path");
const { real, inside, posix } = require("./paths"), { isSecret } = require("../core/secrets");

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".ico": "image/x-icon", ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf", ".wasm": "application/wasm", ".txt": "text/plain; charset=utf-8", ".mp4": "video/mp4" };

async function serveFolder(dir, log = () => {}) {
  const root = real(dir);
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
    s.on("open", () => { a.writeHead(200, { "content-type": TYPES[path.extname(file).toLowerCase()] || "application/octet-stream", "cache-control": "no-store", "x-content-type-options": "nosniff" }); if (q.method === "HEAD") { a.end(); s.destroy(); } else s.pipe(a); });
    s.on("error", () => end(404, "Not found"));
  });
  await new Promise((done, bad) => { server.once("error", bad); server.listen(0, "127.0.0.1", done); });
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => { server.close(); server.closeAllConnections(); } };
}
module.exports = { serveFolder };
