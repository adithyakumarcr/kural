// A Git server over https on 127.0.0.1 for a running copy:  node server.mjs <root with *.git> <port 45000-45999> <folder for the certificate>
// https://127.0.0.1:<port>/x.git · /slow/x.git: 300 KB a second · /private/x.git: wants a name and a password (401) · /denied/x.git: 403 · /hang/x.git: never answers · anything else: 404
// The copy needs  HOME=<a folder of yours>  with  git config --global http.sslCAInfo <folder>/crt.pem
import https from "node:https"; import fs from "node:fs"; import path from "node:path"; import { spawn, execFileSync } from "node:child_process";
const [root, port, dir] = process.argv.slice(2), key = path.join(dir, "key.pem"), crt = path.join(dir, "crt.pem");
if (!fs.existsSync(crt)) execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "30", "-subj", "/CN=127.0.0.1", "-addext", "subjectAltName=IP:127.0.0.1,DNS:localhost", "-keyout", key, "-out", crt], { stdio: "ignore" });
https.createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(crt) }, (q, r) => {
  const u = new URL(q.url, "https://x"); let p = u.pathname; const m = /^\/(slow|private|denied|hang)(\/.*)$/.exec(p), how = m?.[1]; if (m) p = m[2]; console.log(q.method, q.url, q.headers.authorization ? "(signed in)" : "");
  if (how === "hang") return; if (how === "private") { r.writeHead(401, { "www-authenticate": 'Basic realm="git"' }); return r.end("no"); } if (how === "denied") { r.writeHead(403); return r.end("no"); }
  if (!fs.existsSync(path.join(root, p.split("/")[1] || "-", "HEAD"))) { r.writeHead(404); return r.end("none"); }
  const c = spawn("/usr/lib/git-core/git-http-backend", [], { env: { PATH: process.env.PATH, GIT_PROJECT_ROOT: root, GIT_HTTP_EXPORT_ALL: "1", PATH_INFO: p, QUERY_STRING: u.search.slice(1), REQUEST_METHOD: q.method, CONTENT_TYPE: q.headers["content-type"] || "", HTTP_CONTENT_ENCODING: q.headers["content-encoding"] || "", GIT_PROTOCOL: q.headers["git-protocol"] || "" } }); q.pipe(c.stdin); c.stdin.on("error", () => {}); r.on("close", () => c.kill());
  let head = Buffer.alloc(0), on = false, last = Promise.resolve(); c.stdout.on("data", (d) => { last = last.then(() => part(d)); }); const part = async (d) => {
    if (!on) { head = Buffer.concat([head, d]); const i = head.indexOf("\r\n\r\n"); if (i < 0) return; const h = {}; let s = 200; for (const l of head.subarray(0, i).toString().split("\r\n")) { const j = l.indexOf(":"), k = l.slice(0, j), v = l.slice(j + 1).trim(); if (/^status$/i.test(k)) s = parseInt(v); else h[k] = v; } r.writeHead(s, h); on = true; d = head.subarray(i + 4); }
    if (how !== "slow") return void r.write(d); for (let i = 0; i < d.length; i += 30000) { r.write(d.subarray(i, i + 30000)); await new Promise((f) => setTimeout(f, 100)); }
  }; c.stdout.on("end", () => last.then(() => r.end()));
}).listen(+port, "127.0.0.1", () => console.log("git over https on", port));
