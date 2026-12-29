// The preview: which address it loads, and what a reload in between does to it.
const test = require("node:test"), assert = require("node:assert/strict"), { EventEmitter } = require("events");
const rect = { x: 0, y: 0, w: 600, h: 600 }, tick = () => new Promise((r) => setImmediate(r));

/** A page whose loads end only when the test says so. */
function make() {
  const did = []; let at = "", way = null;
  const wc = Object.assign(new EventEmitter(), { getURL: () => at, getTitle: () => "", isLoading: () => !!way, setWindowOpenHandler() {}, setZoomLevel() {}, disableDeviceEmulation() {}, navigationHistory: {}, close() {}, isDestroyed: () => false,
    loadURL: (u) => { did.push(u); way?.bad(new Error("ERR_ABORTED")); return new Promise((ok, bad) => { way = { u, ok, bad }; }); }, reloadIgnoringCache: () => { did.push(`again ${at}`); way?.bad(new Error("ERR_ABORTED")); way = null; } });
  const ses = { setPermissionRequestHandler() {}, setPermissionCheckHandler() {}, removeAllListeners() {}, on() {} }, frame = { add() {}, place() {}, show() {}, hide() {}, remove() {}, zoom: 1 };
  const p = require("../preview")({ WebContentsView: class { constructor() { this.webContents = wc; } setBackgroundColor() {} }, session: { fromPartition: () => ses } }, frame, { emit() {}, keys() {}, openUrl() {} });
  return { p, did, arrive: async () => { const w = way; way = null; at = w.u; w.ok(); await tick(); } };
}

test("a reload while another app's page is on its way loads that one, never the old one again", async () => {
  const { p, did, arrive } = make(); assert.equal((await p.show({ url: "http://localhost:1/", rect })).fresh, true); await arrive(); assert.equal((await p.show({ url: "http://localhost:1/", rect })).fresh, false, "it is there already");
  p.do("reload"); assert.equal(did.at(-1), "again http://localhost:1/"); await p.show({ url: "http://localhost:2/", rect }); p.do("reload"); assert.equal(did.at(-1), "http://localhost:2/"); await arrive();
  p.do("reload"); assert.equal(did.at(-1), "again http://localhost:2/", "and once it is there, it as it is now");
});
