// The @ list: Esc closes it for this @, not for the next one at the same place.
import test from "node:test"; import assert from "node:assert/strict"; import { page } from "./page.mjs";
window.kural = { frame: { on() {}, call: async () => ({}) } };
const { AtList, S, h, ref, nextTick, draw } = await page("core/AtList.vue");
test("after Esc it stays closed for that @; taken out and written again at the same place it opens, also behind another name", async () => {
  S.projects = [{ id: "p", name: "P", repos: [], folders: [] }]; S.projectId = "p"; S.chats = { c6: { id: "c6", project: "p", title: "Alarm list", at: 1, status: "idle", parent: "" } };
  const b = document.createElement("textarea"), list = ref(null), names = { list: ref([]) }, props = { box: () => b, names, c: { id: "c1", project: "p", draft: { chips: [] } } }, d = draw({ render: () => h(AtList, { ...props, ref: (x) => (list.value = x) }) }, {}); await nextTick();
  const type = async (t) => { b.value = t; b.selectionStart = b.selectionEnd = t.length; document.activeElement = b; list.value.look(); await nextTick(); await new Promise((r) => setTimeout(r, 20)); return /Alarm list/.test(d.el.textContent); };
  names.list.value = [{ from: 3, to: 8 }]; assert.equal(await type("at @a.py and @Al"), true); list.value.key({ key: "Escape", preventDefault() {}, stopPropagation() {} }); await nextTick(); assert.equal(await type("at @a.py and @Ala"), false); await type("at @a.py and "); assert.equal(await type("at @a.py and @Ala"), true); d.end();
});

test("an open menu of the box lies over the box of the pane beside it, which comes later in the page", async () => {
  const { readFileSync } = await import("node:fs"), src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8"), z = (t, re) => +(re.exec(t)?.[1] || 0), box = src("core/Composer.vue"), open = z(box, /\.box:has\(\.menu\)\{z-index:(\d+)\}/);
  assert.ok(open > z(box, /\.box\{[^}]*z-index:(\d+)/) && open > z(src("views/chat/Panes.vue"), /\.bar\{[^}]*z-index:(\d+)/)); for (const f of ["core/AtList.vue", "core/SlashList.vue", "kit/Menu.vue"]) assert.match(src(f), /class="menu /, f);
});
