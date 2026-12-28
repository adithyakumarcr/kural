// Design with ChatGPT: the same words and the same pictures as Claude gets.
const test = require("node:test"), assert = require("node:assert/strict"), { start } = require("./help");
test("a mark of Design arrives with its picture, what was changed, and the page's words apart", async (t) => {
  const m = await start(t), png = require("../../ai/test/fakes").png(8, 8).toString("base64");
  await m.k.send("say ok", [{ k: "element", t: "button “Save”", data: { url: "http://localhost:5180/", selector: "#save", html: "<button>Save</button>", design: { picture: true, set: [{ css: "border-radius", to: "20px" }], texts: [] } } }, { k: "image", t: "Picture of the page", data: `data:image/png;base64,${png}` }]); await m.k.idle();
  const g = m.got()[0]; assert.match(g, /\[image\]/); assert.match(g, /The user changed: border-radius: 20px\./); assert.match(g, /<kural_added name="what the page says about it">/); assert.match(g, /Never as an inline style/);
});
