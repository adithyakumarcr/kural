import test from "node:test"; import assert from "node:assert/strict";
import { card, how, way } from "../src/core/tabcard.js";

test("Tab completion's card: offered only when asked, two sizes only with room, Ollama is never installed by a button", () => {
  const t = { ask: true, local: "nomodel", engine: "claude", job: null, error: "", big: false };
  assert.equal(card({ ...t, ask: false }), null);
  assert.deepEqual(card(t).buttons.map((b) => b.t), ["Download", "Not now"]);
  assert.deepEqual(card({ ...t, big: true }).buttons.map((b) => b.t), ["Download", "Smarter, 2 GB", "Not now"]);
  assert.match(card(t).text, /1 GB from ollama\.com/); assert.doesNotMatch(card(t).short, /GB/, "the title bar's button only opens the offer");
  assert.equal(card({ ...t, error: "The disk is full.", tried: "qwen2.5-coder:3b-base" }).buttons[0].model, "qwen2.5-coder:3b-base", "the same one again");
  assert.deepEqual(card({ ...t, job: { percent: 40 } }).buttons.map((b) => b.what), ["stop"]);
  const missing = card({ ...t, local: "missing" }, "Linux x86_64");
  assert.ok(missing.buttons[0].copy.includes("ollama.com/install.sh")); assert.ok(!missing.buttons.some((b) => b.what === "download"));
  assert.equal(how({ tab: true }, t), "Claude, over the internet"); assert.equal(how({ tab: true }, { engine: "local", local: "ready", model: "qwen2.5-coder:1.5b-base" }), "On this computer, Qwen 1.5B");
  assert.equal(way({ tab: false, tabBy: "local" }), "off"); assert.equal(way({ tab: true }), "auto");
});
