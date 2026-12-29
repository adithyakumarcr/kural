const test = require("node:test"), eq = require("node:assert/strict").equal, EE = require("events"), writes = require("../writes");
test("who writes in the page while the editor starts keeps the keyboard; who only asked for the editor doesn't", async () => {
  const wc = new EE(); let box = false; wc.executeJavaScript = async () => box; const busy = writes(wc), key = (key, o) => wc.emit("before-input-event", {}, { type: "keyDown", key, ...o }), now = () => performance.now();
  key("a"); await new Promise((r) => setTimeout(r, 5)); let at = now(); eq(await busy(at), false);                     // before he asked for it
  key("2", { control: true }); key("Shift"); key("Escape"); eq(await busy(at), false); key("h"); eq(await busy(at), true);
  await new Promise((r) => setTimeout(r, 5)); at = now(); wc.emit("input-event", {}, { type: "mouseDown" }); eq(await busy(at), false); box = true; eq(await busy(at), true);
  wc.executeJavaScript = async () => { throw new Error("it loads"); }; eq(await busy(at), false);
});
