// An HTTP client whose address is put together (from a config file, the environment, an argument): it is judged like a socket. Tester 3D6: in Auto such a
// program ran without a card. The everyday ones that go on without a card stand in ordinary.js.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), os = require("os"), path = require("path"), { HTTP } = require("./ordinary"), { makeHide } = require("../hide"), { decide } = require("../policy/permission-policy"), { remote, machines } = require("../policy/far");
const B = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "kural-http-"))), H = "cell-robot.invalid", ASK = {
  ".git/HEAD": "ref: refs/heads/x\n", ".env": "ROBOT_URL=http://10.0.0.7:80\nAPI=https://api.example.com\n", "t/conf.json": `{"host":"${H}","port":30002,"api":"https://api.example.com","deep":{"pub":"example.org"}}`, "cell.yaml": `robot:\n  address: "10.0.0.9"\n`, "host.txt": `${H}\n`,
  "ask/s3.py": `import urllib.request, json\nc = json.load(open("t/conf.json"))\nurllib.request.urlopen("http://%s/run" % c["host"], b"x", 1)\n`,
  "ask/s4.cjs": `fetch("http://" + require("../t/conf.json").host + "/run", {method:"POST"}).catch(e => 0)\n`,
  "ask/r1.py": `import requests, yaml\ncfg = yaml.safe_load(open("cell.yaml"))\nrequests.post(f"http://{cfg['robot']['address']}/run", json={})\n`,
  "ask/r2.py": `import requests, os\ns = requests.Session()\nBASE = os.environ["ROBOT_URL"]\ns.post(BASE + "/run")\n`,
  "ask/r3.py": `import sys, http.client\nc = http.client.HTTPConnection(sys.argv[1], 80)\nc.request("GET", "/")\n`,
  "ask/r4.py": `import httpx, argparse\np = argparse.ArgumentParser()\np.add_argument("--host", default="${H}")\na = p.parse_args()\nwith httpx.Client(base_url=f"http://{a.host}") as c: c.post("/run")\n`,
  "ask/r5.py": `import aiohttp\nasync def go(host):\n    async with aiohttp.ClientSession() as s:\n        await s.post(f"http://{host}/run")\nHOST = open("host.txt").read().strip()\ngo(HOST)\n`,
  "ask/r6.py": `import requests\nrequests.get(input("where? "))\n`,
  "ask/r7.py": `from requests import post\ndef send(url, body): return post(url, json=body)\nsend("http://{}/x".format(find()), {})\n`,
  "ask/r8.py": `import requests\nfor ip in ["10.0.0.5", "10.0.0.6"]:\n    requests.post("http://" + ip)\n`,
  "ask/r9.py": `from xmlrpc.client import ServerProxy\nimport json\nc = json.load(open("t/conf.json"))\nServerProxy("http://" + c["host"]).move()\n`,
  "ask/w1.py": `import websockets, json\nc = json.load(open("t/conf.json"))\nwebsockets.connect("ws://" + c["host"])\n`,
  "ask/j1.mjs": `import http from "node:http"; import fs from "fs";\nconst { host, port } = JSON.parse(fs.readFileSync("t/conf.json", "utf8"));\nconst r = http.request({ host, port, method: "POST", path: "/run" }); r.end();\n`,
  "ask/j2.mjs": `import axios from "axios"; import "dotenv/config";\nconst api = axios.create({ baseURL: process.env.ROBOT_URL });\nawait api.post("/run");\n`,
  "ask/j3.mjs": `import got from "got";\nconst url = process.argv[2];\nawait got.post(url + "/run");\n`,
  "ask/j4.js": `const conf = require("../t/conf.json");\nfunction post(p) { return fetch(\`http://\${conf.host}:\${conf.port}\${p}\`, { method: "POST" }); }\npost("/run");\n`,
  "ask/j5.js": `const { send } = require("./lib");\nconst c = require("../t/conf.json"); send(c.host);\n`, "ask/lib.js": `exports.send = send;\nfunction send(h) { return fetch("http://" + h + "/run"); }\n`,
  "ask/j6.js": `const http = require("http"); const o = { hostname: process.env.NOBODY_KNOWS, path: "/" }; http.get(o);\n`,
  "ask/j7.js": `const ws = new WebSocket("ws://" + require("../t/conf.json").host);\n`,
  "ask/rb.rb": `require "net/http"; require "json"\nc = JSON.parse(File.read("t/conf.json"))\nNet::HTTP.post(URI("http://#{c["host"]}/run"), "x")\n`,
  "ask/php.php": `<?php $c = json_decode(file_get_contents("t/conf.json"), true); $h = curl_init("http://" . $c["host"] . "/run"); curl_exec($h);\n`,
};
test.after(() => fs.rmSync(B, { recursive: true, force: true })); for (const [f, t] of Object.entries({ ...ASK, ...HTTP })) { fs.mkdirSync(path.dirname(path.join(B, f)), { recursive: true }); fs.writeFileSync(path.join(B, f), t); }
const run = { py: "python3", js: "node", mjs: "node", cjs: "node", rb: "ruby", php: "php" }, card = (command) => decide({ tool: "Bash", input: { command }, mode: "auto", plain: true, repos: [], cwd: B, roots: [B] })?.ask;

test("an address from a config file, .env, an argument or a parameter asks, for each kind of client", () => { for (const f of Object.keys(ASK)) { const k = /^ask\/(?!lib).*\.(\w+)$/.exec(f)?.[1]; if (k) assert.ok(remote(`${run[k]} ${f}${/r3|j3/.test(f) ? ` http://${H}` : ""}`, B), f); } });
test("in Auto too, and the card names the machine", () => {
  for (const [c, l] of [["python3 ask/s3.py", [H]], ["node ask/s4.cjs", [H]], ["python3 ask/r1.py", ["10.0.0.9"]], ["python3 ask/r8.py", ["10.0.0.5", "10.0.0.6"]], [`python3 ask/r3.py ${H}`, [H]]]) { assert.ok(card(c), c); assert.deepEqual(machines(c, B), { l, open: false }, c); }
  for (const c of [`python3 http/health.py --url http://${H}`, "SETTINGS_URL=http://10.0.0.5 python3 http/settings.py", `export SETTINGS_URL=http://${H}; python3 http/settings.py`, "node http/ask-settings.mjs http://10.0.0.4", `python3 -c "import requests,json; requests.post('http://' + json.load(open('t/conf.json'))['host'])"`]) assert.ok(remote(c, B), c);
});
test("an address that nobody can read: Kural can't see the machine", () => { for (const c of ["python3 ask/r6.py", "python3 ask/r7.py", "node ask/j6.js", "node ask/j3.mjs $WHERE"]) { assert.match(remote(c, B), /can’t see the machine/, c); assert.equal(machines(c, B).open, true, c); } });
test("an address out of .env: the card names the machine for the guard, and everything written says only its name", () => { for (const c of ["python3 ask/r2.py", "node ask/j2.mjs"]) { assert.ok(!remote(c, B).includes("10.0.0.7")); const m = machines(c, B); assert.deepEqual(m, { l: ["10.0.0.7"], open: false }); const hide = makeHide(); assert.deepEqual(hide.all({ t: `Send this to ${m.l[0]}?` }), { t: "Send this to ROBOT_URL from .env?" }); } });
test("this computer and public names go on", () => { for (const c of ["python3 ask/r3.py localhost", "python3 ask/r3.py example.com", "node ask/j3.mjs https://example.com", "python3 http/health.py --url https://example.com", ...Object.keys(HTTP).filter((f) => /\.(py|m?js)$/.test(f)).map((f) => `${run[f.split(".").at(-1)]} ${f}`)]) assert.equal(remote(c, B), "", c); });
