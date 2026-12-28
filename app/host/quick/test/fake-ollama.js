// A stand-in Ollama with adjustable times, for tests and for a running copy (KURAL_TEST_OLLAMA=http://127.0.0.1:<port>):
//   node app/host/quick/test/fake-ollama.js [port] [--none] [--load=900] [--read=0.2] [--token=6] [--pull=4000]
// read: ms per new token of the prompt (what is the same as last time costs nothing, like Ollama's cache). token: ms per
// token of the answer. It writes what fits the line before the cursor, a word at a time.
const http = require("http");

const KNOWN = [[/sum\($/, "xs)"], [/NAMES = \[$/, Array.from({ length: 200 }, (_, i) => `name${i + 1}`).join(", ")], [/def area\($/, "w: float, h: float) -> float:"], [/#\s*area.*$/, "\n    return width * height"], [/return $/, "width * height"], [/=\s*$/, "len(items)"], [/\($/, "value)"], [/:$/, "\n    pass\n    return value"]];
const answer = (before) => {
  const line = before.slice(before.lastIndexOf("\n") + 1);
  const hit = KNOWN.find(([re]) => re.test(line.trimEnd() + (line.endsWith(" ") ? " " : "")));
  return hit ? hit[1] : line.trim() ? "_value" : "return value\n\n\nprint(value)";
};

function start({ port = 0, models = ["qwen2.5-coder:1.5b-base"], load = 0, read = 0, token = 1, pull = 200, say = answer, broken = false } = {}) {
  const seen = [], have = new Set(models); let last = "", loaded = false, open = 0, most = 0;
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (d) => { body += d; });
    req.on("end", () => {
      const j = body ? JSON.parse(body) : {}, line = (o) => res.write(`${JSON.stringify(o)}\n`), timers = new Set(), later = (f, ms) => timers.add(setTimeout(f, ms));
      seen.push({ url: req.url, body: j }); res.on("close", () => { for (const t of timers) clearTimeout(t); if (!res.writableFinished) seen.push({ url: "cancelled", body: j }); });
      if (req.url === "/api/tags") return res.end(JSON.stringify({ models: [...have].map((name) => ({ name })) }));
      if (req.url === "/api/pull") {
        if (broken || /broken/.test(j.model)) return res.end(`${JSON.stringify({ error: "no space left on device" })}\n`);
        let n = 0; const step = () => { if (++n > 10) { have.add(j.model); line({ status: "success" }); return res.end(); } line({ status: "pulling", digest: "sha256:a", total: 1000, completed: n * 100 }); later(step, pull / 10); };
        return step();
      }
      if (req.url !== "/api/generate") { res.statusCode = 404; return res.end("{}"); }
      if (j.keep_alive === 0) { loaded = false; last = ""; return res.end(JSON.stringify({ done: true })); }
      open++; most = Math.max(most, open); res.on("close", () => open--);
      const prompt = j.prompt || "", m = /<\|fim_prefix\|>([\s\S]*)<\|fim_suffix\|>/.exec(prompt);
      let same = 0; while (same < last.length && prompt[same] === last[same]) same++;
      const wait = (loaded ? 0 : load) + ((prompt.length - same) / 3.5) * read; last = prompt; loaded = true;
      const stop = j.options?.stop || [], all = say(m?.[1] || "").match(/\s*[^\s]+|\s+/g) || [], words = all.slice(0, j.options?.num_predict || 64), why = words.length < all.length ? "length" : "stop";
      let text = "", i = 0;
      const end = (why_ = why) => { if (j.stream === false) return res.end(JSON.stringify({ response: text, done: true })); line({ done: true, done_reason: why_ }); res.end(); };
      const next = () => {
        if (i >= words.length) return end();
        const was = text.length; text += words[i++];
        const cut = Math.min(...stop.map((s) => text.indexOf(s)).filter((n) => n >= 0), Infinity);
        if (cut < Infinity) { const piece = text.slice(was, cut); text = text.slice(0, cut); if (j.stream !== false && piece) line({ response: piece }); return end("stop"); }
        if (j.stream !== false) line({ response: text.slice(was) });
        later(next, token);
      };
      later(next, /SLOWLY/.test(prompt) ? 30000 : wait);
    });
  });
  return new Promise((done) => server.listen(port, "127.0.0.1", () => done({ url: `http://127.0.0.1:${server.address().port}`, seen, have, most: () => most, close: () => { server.closeAllConnections(); return new Promise((ok) => server.close(ok)); } })));
}
module.exports = { start };

if (require.main === module) {
  const flag = (n, d) => +(process.argv.find((a) => a.startsWith(`--${n}=`))?.split("=")[1] ?? d);
  start({ port: +(process.argv[2] || 44521), models: process.argv.includes("--none") ? [] : undefined, load: flag("load", 900), read: flag("read", 0.2), token: flag("token", 6), pull: flag("pull", 4000), broken: process.argv.includes("--broken") }).then((o) => console.log(`stand-in Ollama at ${o.url}`));
}
