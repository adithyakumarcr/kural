// Tester C8: a very light own colour made the focus ring white on white, in the page and in the editor.
import test from "node:test"; import assert from "node:assert/strict"; import * as page from "../src/colors.js"; import * as editor from "../../host/projects/colors.mjs";
const STEPS = [0, 51, 102, 153, 204, 255], hex = (l) => "#" + l.map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase(), BACK = [0, 1, 2, 3, 4].map((i) => "--surface-" + i);
test("with any own colour the ring and the text of the colour can be seen, in both themes, page and editor", () => {
  for (const m of ["light", "dark"]) for (const r of STEPS) for (const g of STEPS) for (const b of STEPS) for (const [where, x] of [["page", page], ["editor", editor]]) {
    const c = hex([r, g, b]), t = x.makeTokens(c, m); for (const [k, min] of [["--accent-focus", 2.98], ["--accent-text", 4.48]]) for (const s of BACK) assert.ok(page.contrast(t[k], t[s]) >= min, `${where} ${m} ${c}: ${k} ${t[k]} on ${t[s]}`);
  }
  assert.equal(page.makeTokens("peacock", "light")["--accent-focus"], "#09848F");
});
// Group B, row 36: nearly white in light, the main button and a tick had no shape any more
test("a button and a tick keep their shape with any own colour; a colour that can be seen stays as it was typed", () => {
  for (const m of ["light", "dark"]) for (const c of ["#FDFDFD", "#FFFFFF", "#F0F0F0", "#000000", "#0E1112", "#1D2122"]) for (const x of [page, editor]) {
    const t = x.makeTokens(c, m); for (const s of BACK) assert.ok(page.contrast(t["--accent-fill"], t[s]) >= 1.24, `${m} ${c}: ${t["--accent-fill"]} on ${t[s]}`);
    assert.ok(page.contrast(t["--accent-fill"], t["--accent-on-fill"]) >= 4.5);
  }
  for (const [c, m] of [["#E2001A", "light"], ["#FFFF00", "light"], ["#FFD500", "light"], ["#000080", "dark"], ["#FDFDFD", "dark"], ["#000000", "light"]]) assert.equal(page.makeTokens(c, m)["--accent-fill"], c);
});
