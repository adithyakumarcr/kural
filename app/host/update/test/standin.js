// A GitHub of our own for the updater's tests: one repository's releases on 127.0.0.1, signed with a key made for this run.
// As a program (for looking at it in a running copy; nothing is ever installed there):
//   node app/host/update/test/standin.js 8973 9.9.9-beta.1     then start the copy with KURAL_TEST_UPDATE=http://127.0.0.1:8973
const http = require("http"), crypto = require("crypto");
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");

/** releases: [{version, files: {name: bytes}, prerelease?, draft?, sums?: text instead of the right one, key?: signs instead of ours, nosig?}]. Returns {url, asked, key, set, close}. */
async function github({ port = 0, releases = [], slow = 0 } = {}) {
  const pair = crypto.generateKeyPairSync("ed25519"), key = pair.publicKey.export({ type: "spki", format: "pem" }), asked = [], S = { releases, slow, status: 0 }; let url = "";
  const filesOf = (r) => { const sums = r.sums ?? Object.entries(r.files).map(([n, b]) => `${sha(b)}  ${n}\n`).join(""), sig = crypto.sign(null, Buffer.from(sums), r.key || pair.privateKey).toString("base64"); return { ...r.files, ...r.swap, SHA256SUMS: Buffer.from(sums), ...(r.nosig ? {} : { "SHA256SUMS.sig": Buffer.from(sig) }) }; };
  const srv = http.createServer(async (q, a) => {
    asked.push({ url: q.url, headers: q.headers }); if (S.status) { a.writeHead(S.status); return a.end(); } if (q.url === "/key") return a.end(key);
    if (q.url.startsWith("/releases?")) return a.end(JSON.stringify(S.releases.map((r) => ({ tag_name: `v${r.version}`, prerelease: r.prerelease ?? r.version.includes("-"), draft: !!r.draft, html_url: `${url}/tag/v${r.version}`, assets: Object.entries(filesOf(r)).map(([name, b]) => ({ name, size: b.length, browser_download_url: `${r.from || url}/download/v${r.version}/${encodeURIComponent(name)}` })) }))));
    const [, , tag, name] = q.url.split("/"), r = S.releases.find((x) => `v${x.version}` === tag), b = r && filesOf(r)[decodeURIComponent(name)]; if (!b) { a.writeHead(404); return a.end(); }
    a.writeHead(200, { "content-length": b.length }); for (let i = 0; i < b.length; i += 65536) { a.write(b.subarray(i, i + 65536)); if (S.slow) await new Promise((r) => setTimeout(r, S.slow)); } a.end();
  });
  await new Promise((r) => srv.listen(port, "127.0.0.1", r)); url = `http://127.0.0.1:${srv.address().port}`;
  return { url, asked, key, S, close: () => { srv.closeAllConnections(); srv.close(); }, options: { api: `${url}/releases?per_page=30`, site: `${url}/download/`, keys: [key] } };
}
/** For a running copy: it looks, fetches, checks, closes and stays closed. What takes its place is a script that only writes into the log. */
const options = (url) => ({ api: `${url}/releases?per_page=30`, site: `${url}/download/`, get keys() { return [require("child_process").execFileSync("curl", ["-s", `${url}/key`], { encoding: "utf8" })]; }, first: 3000,
  place: { installed: true, can: true, inside: "/nonexistent/kural/", start: "/bin/true" }, pkexec: "/usr/bin/env", helper: require("path").join(__dirname, "pretend.sh") });
module.exports = { github, options, sha };
if (require.main === module) { const v = process.argv[3] || "9.9.9-beta.1"; github({ port: +process.argv[2] || 8973, slow: 60, releases: [{ version: v, files: { [`kural_${v}+1.140.06880_amd64.deb`]: crypto.randomBytes(4e6), [`Kural-${v}-macos-arm64.zip`]: Buffer.from("zip") } }] }).then((g) => console.log(`${g.url}: Kural ${v}`)); }
