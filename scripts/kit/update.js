// A GitHub of our own on 127.0.0.1 for trying updates by hand: node update.js <tree> <port> [version]. Faults, by a call: curl 127.0.0.1:<port+1>/<none|500|damaged|unsigned|slow|good>
const [, , tree, port, v = "2.0.0-alpha.7"] = process.argv, { github } = require(`${tree}/app/host/update/test/standin.js`), crypto = require("crypto"), http = require("http");
const name = `kural_${v}+1.140.06880_amd64.deb`, rel = () => ({ version: v, files: { [name]: crypto.randomBytes(4e6) } });
github({ port: +port, slow: 60, releases: [rel()] }).then((g) => { http.createServer((q, a) => { const m = q.url.slice(1); g.S.status = m === "500" ? 500 : 0; g.S.slow = m === "slow" ? 400 : 60; const r = rel();
  if (m === "damaged") r.swap = { [name]: crypto.randomBytes(4e6) }; if (m === "unsigned") r.nosig = true; g.S.releases = m === "none" ? [] : [r]; a.end(m + "\n"); }).listen(+port + 1, "127.0.0.1"); console.log(g.url); });
