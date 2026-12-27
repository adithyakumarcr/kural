// frame/bar.js: the workbench's side runs in a real workbench only; here is the frame's side of it.
const test = require("node:test"), assert = require("node:assert"), EE = require("events"), bar = require("../bar.js");
const page = (looks) => { const wc = new EE(); wc.ran = []; wc.isDestroyed = () => false; wc.executeJavaScript = async (js) => { new Function(js); wc.ran.push(js); return js.includes(".next()") ? looks.shift() ?? new Promise(() => {}) : undefined; }; return wc; }, soon = () => new Promise((r) => setTimeout(r, 5));
test("tells every look, and a workbench that loads again gets the length of the row again", async () => {
  const wc = page(['{"h":22}', '{"h":24}']), told = [], b = bar(wc, (x) => told.push(x)); b.row(1300.004); wc.emit("dom-ready"); await soon();
  assert.deepEqual(told, [{ h: 22 }, { h: 24 }]); assert.ok(wc.ran.includes("window.__kuralBar?.row(1300)")); wc.ran.length = 0; wc.emit("dom-ready"); await soon(); assert.ok(wc.ran.includes("window.__kuralBar?.row(1300)"));
});
test("the same length isn't sent twice, a negative one is none", () => { const wc = page([]), b = bar(wc, () => {}); b.row(900); b.row(900); b.row(-5); assert.deepEqual(wc.ran, ["window.__kuralBar?.row(900)", "window.__kuralBar?.row(0)"]); });
test("an id is passed as a word, never as code", async () => { const wc = page([]), b = bar(wc, () => {}); await b.do("click", '");alert(1);("'); assert.equal(wc.ran[0], 'window.__kuralBar?.click("\\");alert(1);(\\"")'); });
test("the limits without the chat: sent once, sent again after a reload, a click on them is told", async () => {
  const wc = page(["words", '{"h":22}']), told = []; let n = 0; const b = bar(wc, (x) => told.push(x), () => n++), js = 'window.__kuralBar?.words("Week 40 %","a\\nb")'; b.words("Week 40 %", "a\nb"); b.words("Week 40 %", "a\nb"); assert.deepEqual(wc.ran, [js]);
  wc.ran.length = 0; wc.emit("dom-ready"); await soon(); assert.ok(wc.ran.includes(js)); assert.equal(n, 1); assert.deepEqual(told, [{ h: 22 }]);
});
