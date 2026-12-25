<script setup>
// Search, as in VS Code: the box with its three switches, Replace, files to include and exclude, and the results as a tree. Nothing found: Kural can look by meaning, in the chat. Owner: code-side
import { ref, reactive, computed, watch, nextTick, onMounted } from "vue";
import { S, files, code, chat, changed, base } from "../../core/store.js";
import * as A from "../../core/actions.js"; import { setText, openFile, toast, tick } from "../../core/actions.js";
import { Co, Act } from "./ci.js"; import FileIcon from "./FileIcon.js";
import { dirOf, locked, kb, sideFloats } from "./util.js";
const emit = defineEmits(["menu", "keep", "opened"]), c = code.value, f = c.find, q = ref(null), rp = ref(null), ls = ref(null), MAX = 1000, res = ref([]), total = ref(0), more = ref(false), bad = ref(""), gone = reactive({}), shut = reactive({}), at = ref("");
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), regex = () => new RegExp(f.ww ? `\\b(?:${f.re ? f.q : esc(f.q)})\\b` : f.re ? f.q : esc(f.q), f.cs ? "g" : "gi");
// *.ts, src/**/include, ./cell-api and plain names of folders, with commas between them
const glob = (s) => s.split(",").map((x) => x.trim()).filter(Boolean).map((x) => { const top = x.startsWith("./"), p = x.replace(/^\.?\//, "").replace(/\/+$/, "").replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*\*\/?/g, "\u0001").replace(/\*/g, "[^/]*").replace(/\?/g, "[^/]").replace(/\u0001/g, "(?:.*/)?"); return new RegExp(`${top ? "^" : "(?:^|/)"}${p}(?:/.*)?$`, "i"); });
function search() {
  res.value = []; total.value = 0; more.value = false; bad.value = ""; if (!f.q) return; let re; try { re = regex(); } catch (e) { bad.value = "Invalid regular expression: " + e.message.split(": ").slice(-1)[0]; return; }
  const out = [], inc = f.det ? glob(f.inc) : [], exc = f.det ? glob(f.exc) : []; let n = 0;
  for (const [p, o] of Object.entries(files.value).sort(([a], [b]) => a.localeCompare(b))) {
    if (gone[p] || (inc.length && !inc.some((r) => r.test(p))) || exc.some((r) => r.test(p)) || (f.det && f.opened && !c.open.includes(p))) continue; re.lastIndex = 0; if (!re.test(o.text)) continue; const items = [], ls = o.text.split(/\r?\n/);
    for (let i = 0; i < ls.length && n < MAX; i++) { re.lastIndex = 0; let m; while ((m = re.exec(ls[i])) && n < MAX) { if (!m[0]) { re.lastIndex++; continue; } const id = `${p}:${i + 1}:${m.index}`; if (gone[id]) continue; n++; const s = ls[i], a = m.index, b = a + m[0].length, w = s.match(/^\s*/)[0].length, cut = a - w > 26 ? a - 26 : Math.min(w, a); items.push({ id, line: i + 1, a, len: m[0].length, pre: (cut > w ? "…" : "") + s.slice(cut, a), hit: m[0], post: s.slice(b, b + 120) }); } }
    if (items.length) out.push({ p, items }); if (n >= MAX) { more.value = true; break; }
  }
  res.value = out; total.value = n; if (n) tick("find");
}
let t; const later = () => { clearTimeout(t); t = setTimeout(search, 120); }, reset = () => { for (const k in gone) delete gone[k]; later(); };
watch(() => [f.q, f.cs, f.ww, f.re, f.inc, f.exc, f.det, f.opened], reset); watch(() => [Object.keys(files.value).length, changed.value.length, files.value[c.active]?.text], later); onMounted(() => { search(); nextTick(() => q.value?.select()); });
const by = (x) => { if (!f.re) return f.rep; try { return x.hit.replace(new RegExp(regex().source, f.cs ? "" : "i"), f.rep); } catch { return f.rep; } }, swap = computed(() => f.more && !!f.rep), n0 = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const folders = computed(() => { const m = new Map(); for (const r of res.value) { const d = dirOf(r.p); m.has(d) ? m.get(d).push(r) : m.set(d, [r]); } return [...m]; }), tree = computed(() => (f.tree ? folders.value : [["", res.value]]));
const flat = computed(() => res.value.flatMap((r) => (shut[r.p] ? [] : r.items.map((x) => [r.p, x]))));
// stay: the cursor stays where it is, in the search box or on the row. Else it goes into the file, on the words that were found
function show(p, x, stay) { at.value = x.id; openFile(p, x.line); if (S.mark) Object.assign(S.mark, { col: x.a + 1, end: x.a + x.len + 1, quiet: !!stay }); if (!stay) emit("opened", true); }
const floats = () => sideFloats.value, pickHit = (p, x) => show(p, x, !floats());
function step(d) { const l = flat.value; if (!l.length) return; const i = l.findIndex(([, x]) => x.id === at.value); show(...l[(i + d + l.length) % l.length], true); nextTick(() => ls.value?.querySelector(".hit.sel")?.scrollIntoView({ block: "nearest" })); }
function replace(list) {   // list: [[path, [items]]]
  const l = list.filter(([p]) => !locked(p)), old = {}, n = l.reduce((a, [, xs]) => a + xs.length, 0); if (!n) return toast("These files are context only.");
  for (const [p, xs] of l) { const t = files.value[p].text, ls = t.split("\n"); for (const x of [...xs].reverse()) ls[x.line - 1] = ls[x.line - 1].slice(0, x.a) + by(x) + ls[x.line - 1].slice(x.a + x.len); old[p] = t; setText(p, ls.join("\n")); }
  const k = l.length, box = files.value; toast(`Replaced ${n0(n, "occurrence")} across ${n0(k, "file")}${f.rep ? ` with '${f.rep}'` : ""}.`, () => { for (const p in old) if (box[p]) box[p].text = old[p]; }); search();
}
const sure = ref(false), yes = ref(null), wish = () => { sure.value = true; nextTick(() => yes.value?.focus()); }, no = () => { sure.value = false; rp.value?.focus(); }; watch(() => [f.q, f.rep, total.value], () => (sure.value = false));
const every = () => { sure.value = false; replace(res.value.map((r) => [r.p, r.items])); nextTick(() => rp.value?.focus()); }, drop = (k) => { gone[k] = true; search(); }, clear = () => { f.q = ""; f.rep = ""; f.inc = ""; f.exc = ""; res.value = []; q.value?.focus(); };
const OPT = [["cs", "Match Case", "C"], ["ww", "Match Whole Word", "W"], ["re", "Use Regular Expression", "R"]], fold = computed(() => res.value.length && res.value.every((r) => shut[r.p]));
const says = computed(() => (bad.value ? bad.value : total.value ? `${n0(total.value, "result")} in ${n0(res.value.length, "file")}` : "No results" + (f.det && f.inc ? ` in '${f.inc}'` : "") + (f.det && f.exc ? ` excluding '${f.exc}'` : "") + "."));
// the words go into the chat box as a question. He sends it himself
function ask() { const c = chat.value; if (!c.draft.text.trim()) c.draft.text = `Where is ${f.q.trim()}?`; S.line.focus = Math.random(); }
defineExpose({ focus: () => q.value?.select(), set: (w) => { if (w) f.q = w; }, within: (p) => { f.det = true; f.inc = "./" + p; nextTick(() => q.value?.select()); } });
</script>
<template>
  <div class="ttl" data-vs><h2>Search</h2><span class="acs"><Act n="refresh" t="Refresh" :disabled="!f.q" @click="reset" /><Act n="clearAll" t="Clear Search Results" :disabled="!f.q" @click="clear" /><Act :n="f.tree ? 'listFlat' : 'listTree'" :t="f.tree ? 'View as List' : 'View as Tree'" :disabled="!res.length" @click="f.tree = !f.tree" /><Act :n="fold ? 'expandAll' : 'collapseAll'" :t="fold ? 'Expand All' : 'Collapse All'" :disabled="!res.length" @click="((v) => res.forEach((r) => (shut[r.p] = v)))(!fold)" /></span></div>
  <div class="wd" data-vs><button class="tgr" title="Toggle Replace" aria-label="Toggle Replace" :aria-expanded="f.more" @click="f.more = !f.more"><Co :n="f.more ? 'down' : 'right'" /></button>
    <div class="fld sq"><input ref="q" v-model="f.q" placeholder="Search" aria-label="Search: Type Search Term and press Enter to search" spellcheck="false" @keydown.enter.prevent="step($event.shiftKey ? -1 : 1)" @keydown.down.prevent="step(1)" @keydown.up.prevent="step(-1)" @keydown.alt="((o) => o && ($event.preventDefault(), (f[o[0]] = !f[o[0]])))(OPT.find((o) => $event.code === 'Key' + o[2]))" />
      <button v-for="[k, t, l] in OPT" :key="k" class="opt1" :class="{ on: f[k] }" :title="`${t} (${kb((S.os === 'mac' ? 'alt mod ' : 'alt ') + l)})`" :aria-label="t" :aria-pressed="f[k]" @click="f[k] = !f[k]"><Co :n="k" /></button></div>
    <div v-if="f.more" class="rpl"><div class="fld"><input ref="rp" v-model="f.rep" placeholder="Replace" aria-label="Replace: Type replace term and press Enter to preview" spellcheck="false" @keydown.enter.prevent="step($event.shiftKey ? -1 : 1)" /></div><Act n="replaceAll" t="Replace All" :disabled="!total" @click="wish" /></div>
    <div v-if="sure && f.more" class="rsk" role="alertdialog" aria-label="Replace All" @keydown.esc.stop.prevent="no"><p>Replace {{ n0(total, "occurrence") }} across {{ n0(res.length, "file") }}{{ f.rep ? ` with '${f.rep}'` : "" }}?</p><button ref="yes" class="btn" @click="every">Replace</button><button class="btn q" @click="no">Cancel</button></div>
    <button class="det" title="Toggle Search Details" aria-label="Toggle Search Details" :aria-expanded="f.det" @click="f.det = !f.det"><Co n="more" /></button>
    <div v-if="f.det" class="dts"><label><h4>files to include</h4><span class="fld"><input v-model="f.inc" placeholder="e.g. *.ts, src/**/include" aria-label="files to include" spellcheck="false" /><button class="opt1" :class="{ on: f.opened }" title="Search only in Open Editors" aria-label="Search only in Open Editors" :aria-pressed="f.opened" @click="f.opened = !f.opened"><Co n="book" /></button></span></label>
      <label><h4>files to exclude</h4><span class="fld"><input v-model="f.exc" placeholder="e.g. *.ts, src/**/exclude" aria-label="files to exclude" spellcheck="false" /></span></label></div></div>
  <p v-if="f.q" class="msg1" role="status">{{ says }}<button v-if="!total && !bad && f.q.trim().length > 1" class="lnk ak" @click="ask">Ask Kural where this is</button></p><p v-if="more" class="msg1 wrn"><Co n="warning" :s="14" /> The result set only contains a subset of all matches. Be more specific in your search to narrow down the results.</p>
  <div ref="ls" class="scroll lst rs1" data-vs role="tree" aria-label="Search results"><template v-for="[d, l] in tree" :key="d"><div v-if="f.tree" class="rw fd" @click="shut['/' + d] = !shut['/' + d]"><i class="tw"><Co :n="shut['/' + d] ? 'right' : 'down'" /></i><span class="nme">{{ d }}</span><span class="sp" /><span class="bdg">{{ l.reduce((a, r) => a + r.items.length, 0) }}</span></div>
      <template v-if="!f.tree || !shut['/' + d]"><template v-for="r in l" :key="r.p"><div class="rw fh" :class="{ in1: f.tree }" role="treeitem" :aria-expanded="!shut[r.p]" :title="'~/' + r.p" @click="shut[r.p] = !shut[r.p]"><i class="tw"><Co :n="shut[r.p] ? 'right' : 'down'" /></i><FileIcon :p="r.p" /><span class="nme">{{ base(r.p) }}</span><span v-if="!f.tree" class="dsc">{{ dirOf(r.p) }}</span><span class="sp" /><span class="acs"><Act v-if="f.more" n="replaceAll" t="Replace All" @click.stop="replace([[r.p, r.items]])" /><Act n="close" t="Dismiss" @click.stop="drop(r.p)" /></span><span class="bdg">{{ r.items.length }}</span></div>
          <template v-if="!shut[r.p]"><div v-for="x in r.items" :key="x.id" class="rw hit" tabindex="0" role="treeitem" :class="{ sel: at === x.id, in1: f.tree }" @click="pickHit(r.p, x)" @dblclick="show(r.p, x)" @keydown.enter.self="show(r.p, x)"><span class="tx">{{ x.pre }}<template v-if="swap"><s>{{ x.hit }}</s><ins>{{ by(x) }}</ins></template><mark v-else>{{ x.hit }}</mark>{{ x.post }}</span><span class="acs"><Act v-if="f.more" n="replace" t="Replace" @click.stop="replace([[r.p, [x]]])" /><Act n="close" t="Dismiss" @click.stop="drop(x.id)" /></span></div></template></template></template></template></div>
</template>
<style scoped>
.wd{position:relative;margin:0 12px 0 2px;padding:6px 0;flex:none}.tgr{position:absolute;left:0;top:6px;width:16px;height:26px;display:grid;place-items:center;border-radius:4px}.wd:has(.rpl) .tgr{height:58px}.tgr:hover{background:var(--tool)}.sq,.rpl,.dts{margin-left:18px}.rpl{display:flex;align-items:center;gap:4px;margin-top:6px}.rpl .fld{flex:1}
.det{display:block;margin:2px -2px 0 auto;width:25px;height:16px;border-radius:4px;text-align:center;line-height:16px}.det:hover{background:var(--tool)}.det .ci{vertical-align:-2px}.dts{margin-top:-15px}.dts h4{font-size:11px;font-weight:400;line-height:20px;padding-top:2px}.dts label{display:block}
.rsk{margin:6px 0 2px 18px;display:flex;flex-wrap:wrap;gap:6px}.rsk p{width:100%;line-height:18px;overflow-wrap:anywhere}.msg1{padding:0 22px 8px;margin-top:-3px;line-height:18px;color:var(--t2);overflow-wrap:anywhere}.wrn{color:var(--wait)}.rs1{flex:1;min-height:0;padding-bottom:10px}.fd,.fh{padding-left:2px;padding-right:12px}.fh.in1{padding-left:10px}.hit{padding-left:32px;padding-right:12px}.hit.in1{padding-left:40px}.fh .acs{margin-right:0}.fh:hover .bdg,.fh:focus-within .bdg{display:none}.fh .dsc{flex:0 1 auto}
.tx{flex:1;min-width:0;white-space:pre;overflow:hidden;text-overflow:ellipsis}.hit .acs{padding-left:4px}mark{background:var(--find-alpha);color:inherit}s{background:var(--removed-word)}ins{text-decoration:none;background:var(--added-word)}
.ak{margin-left:6px}
</style>
