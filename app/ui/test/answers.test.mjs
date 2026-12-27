// The colours of an answer (views/chat/Rich.vue) can be read in every accent, tone and mode.
import test from "node:test"; import assert from "node:assert";
import { ACCENTS, TONES, makeTokens, contrast } from "../src/colors.js";
const mix = (top, a, bottom) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(top.slice(i, i + 2), 16) * a + parseInt(bottom.slice(i, i + 2), 16) * (1 - a)).toString(16).padStart(2, "0")).join("");
test("numbers, code, list markers and table heads have 4.5:1 on the chat's ground and on a table's rows", () => {
  const bad = [];
  for (const mode of ["dark", "light"]) for (const tone of TONES) for (const accent of [...ACCENTS.map((a) => a.id), 0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330]) {
    const t = makeTokens(accent, mode, tone.id), v = (k) => t["--" + k];
    const see = (ink, ground, where) => { const c = contrast(ink, ground); if (c < 4.5) bad.push(`${mode} ${tone.id || "neutral"} ${accent} ${where} ${c.toFixed(2)}`); };
    for (const s of ["surface-1", "surface-2", "surface-3"]) for (const [g, ground] of [["", v(s)], ["zebra", mix(v("accent-focus"), 0.06, v(s))]]) for (const k of ["syntax-string", "syntax-number", "syntax-keyword", "accent-text", "text-primary"]) see(v(k), ground, `${k} on ${s} ${g}`);
    see(v("accent-text"), v("accent-soft"), "table head");
  }
  assert.deepEqual(bad, []);
});
