// The tones of the surfaces: the page and Code agree, and text can be read on every one of them.
import test from "node:test"; import assert from "node:assert/strict"; import * as page from "../src/colors.js"; import * as editor from "../../host/projects/colors.mjs";
import { lookMessage, workbenchColors } from "../../host/projects/look.mjs";
const BACK = [0, 1, 2, 3, 4].map((i) => "--surface-" + i), TEXT = ["--text-primary", "--text-secondary", "--text-muted", "--accent-text"];
const ACC = [...page.ACCENTS.map((a) => a.id), "#FFFFF0", 40, 300];

test("page and Code have the same colours, and every tone keeps text readable", () => {
  assert.deepEqual(page.TONES, editor.TONES);
  for (const m of ["dark", "light"]) for (const { id } of page.TONES) for (const a of ACC) {
    const t = page.makeTokens(a, m, id); assert.deepEqual(t, editor.makeTokens(a, m, id));
    if (id) for (const k of TEXT) for (const s of BACK) assert.ok(page.contrast(t[k], t[s]) >= 4.48, `${m} ${id} ${a}: ${k} ${t[k]} on ${s} ${t[s]}`);
  }
  assert.deepEqual(page.projectTints("dark"), editor.projectTints("dark"));
});

test("no tone is as it was; a tone changes the surfaces; black is black in dark only", () => {
  assert.deepEqual(page.makeTokens("peacock", "dark", ""), page.makeTokens("peacock", "dark"));
  assert.equal(page.makeTokens("peacock", "dark")["--surface-1"], "#0E1112");
  for (const { id, dark, light } of page.TONES.slice(1)) for (const [m, has] of [["dark", dark], ["light", light]]) assert.equal(page.makeTokens("peacock", m, id)["--surface-1"] !== page.makeTokens("peacock", m)["--surface-1"], !!has, `${id} ${m}`);
  assert.equal(page.makeTokens("peacock", "dark", "black")["--surface-1"], "#000000");
});

test("the message to Code carries tone and theme, not the project's colour (that is in its workspace file)", () => {
  const look = { mode: "dark", accent: "peacock", hue: null, size: 13 };
  assert.deepEqual(lookMessage(look).colors.dark, {});
  const m = lookMessage({ ...look, tone: "midnight" });
  assert.equal(m.colors.dark["editor.background"], workbenchColors("peacock", "dark", "midnight")["editor.background"]);
  assert.equal(m.tint, undefined);
});

