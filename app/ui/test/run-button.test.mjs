// Run beside a command in an answer, and the close button of the search box.
import test from "node:test"; import assert from "node:assert/strict"; import { page } from "./page.mjs";
const { Rich, QuickBox, S, draw, nextTick } = await page("views/chat/Rich.vue", "core/QuickBox.vue"), F = "```", names = (d) => d.el.all("button").map((b) => b.textContent.trim() || b.getAttribute("aria-label"));
test("a command has Run and Copy; other code only Copy; one that is still written has no Run", () => {
  S.projectId = "p"; assert.deepEqual(names(draw(Rich, { t: `${F}\ngit switch x\ngit stash pop\n${F}` })), ["Run", "Copy"]); assert.deepEqual(names(draw(Rich, { t: `${F}python\nprint(1)\n${F}` })), ["Copy"]); assert.deepEqual(names(draw(Rich, { t: `${F}bash\nnpm test\n${F}`, live: true })), ["Copy"]);
  S.projectId = ""; assert.deepEqual(names(draw(Rich, { t: `${F}bash\nnpm test\n${F}` })), ["Copy"]); S.projectId = "p";
});
test("the search box closes with its button", async () => { S.quick = {}; const d = draw(QuickBox, {}); await nextTick(); const b = d.el.all("button").find((x) => x.getAttribute("aria-label") === "Close"); assert.ok(b); b.click(); assert.equal(S.quick, null); });
