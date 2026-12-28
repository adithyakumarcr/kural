// The microphone's permission, and Esc in the editor and the preview.
const test = require("node:test"), assert = require("node:assert/strict"), make = require("../mic");
const page = {}, other = {}, sound = { isMainFrame: true, requestingUrl: "kural://app/", mediaTypes: ["audio"] };
function setup(on = true) { const m = make({ page, origin: "kural://app", emit: () => {} }); m.set(on); return { m }; }
test("only Kural's own page, only sound, only while voice mode is there", () => {
  const { m } = setup(); assert.ok(m.asks(page, sound)); for (const [w, d] of [[other, sound], [page, { ...sound, mediaTypes: ["audio", "video"] }], [page, { ...sound, mediaTypes: ["video"] }], [page, { ...sound, mediaTypes: [] }], [page, { ...sound, requestingUrl: "https://kural.example/" }], [page, { ...sound, requestingUrl: "kural://apps/" }], [page, { ...sound, isMainFrame: false }], [page, undefined]]) assert.ok(!m.asks(w, d));
  const c = { isMainFrame: true, mediaType: "audio" }; assert.ok(m.has(page, "kural://app/", c)); assert.ok(!m.has(page, "kural://app/", { ...c, mediaType: "video" })); assert.ok(!m.has(other, "kural://app/", c)); assert.ok(!m.has(page, "https://a.b/", c)); m.set(false); assert.ok(!m.asks(page, sound) && !m.has(page, "kural://app/", c));
});
test("Esc in the editor and the preview is the page's in a conversation, else theirs", () => {
  const l = [], m = make({ page, origin: "kural://app", emit: (n, a) => l.push(a.name) }), k = (o) => { let s = false; const r = m.key({ preventDefault: () => (s = true) }, { type: "keyDown", key: "Escape", code: "Escape", ...o }); assert.equal(r, s); return s; };
  m.set(true); assert.ok(!k()); m.set(true, true); assert.ok(k()); assert.ok(k({ isAutoRepeat: true })); assert.deepEqual(l, ["esc"]); for (const o of [{ control: true }, { shift: true }, { type: "keyUp" }, { key: "k", code: "KeyK", alt: true }]) assert.ok(!k(o)); m.set(false, true); assert.ok(!k());
});
