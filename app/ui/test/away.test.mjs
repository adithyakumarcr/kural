// The line above a chat's box when a folder of its project isn't there.
import test from "node:test"; import assert from "node:assert/strict"; import { page } from "./page.mjs";
const { Line, S, nextTick, draw } = await page("core/Line.vue");

test("one folder of several is away: its name and Find it...; back again: no line", async () => {
  Object.assign(S, { ready: true, linked: true, projectId: "p", projects: [{ id: "p", name: "Cell", repos: [{ id: "api", trust: "yes" }, { id: "panel", name: "Panel", trust: "yes", missing: true }] }] });
  const { el } = draw(Line, { c: { id: "c", project: "p" } }); await nextTick(); assert.match(el.textContent, /Panel isn’t where it was\..*Find it\.\.\./);
  S.projects = [{ ...S.projects[0], repos: S.projects[0].repos.map((r) => ({ ...r, missing: false })) }]; await nextTick(); assert.doesNotMatch(el.textContent, /where it was/);
});
