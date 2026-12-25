<script setup>
// The box of Ctrl K, between two lines of the code. Enter changes, Alt Enter asks, Ctrl L sends it to the chat. Owner: code-edit
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { S, alt, mod } from "../../core/store.js"; import { Ic, Txt } from "../../parts/index.js"; import { used } from "./ask.js"; import { first } from "./util.js";
const p = defineProps({ a: Object, second: Function }), emit = defineEmits(["fit"]), b = p.a.box, field = ref(null), root = ref(null), keys = computed(() => used.value < 5);
const hint = computed(() => (b.ans ? "Ask more, or say what to change" : b.no === "read" ? "Ask about these lines" : "Change or ask about these lines"));
const grow = () => { const f = field.value; if (!f) return; f.style.height = "auto"; f.style.height = Math.min(110, f.scrollHeight) + "px"; emit("fit"); }, focus = (all) => nextTick(() => { (field.value || root.value)?.focus({ preventScroll: true }); if (all) field.value?.select(); grow(); });
onMounted(() => focus(!!b.w)); watch(() => b.w, () => nextTick(grow)); watch(() => b.s, (s, o) => { nextTick(grow); if (s === "idle" && b.on) focus(o === "result"); else if (s === "result") nextTick(() => root.value?.querySelector(".kp")?.focus({ preventScroll: true })); });
function key(e) {
  const m = e.ctrlKey || e.metaKey, k = (e.key || "").toLowerCase(); e.stopPropagation(); if (e.isComposing) return;
  if (k === "escape") { e.preventDefault(); if (b.s === "work") p.a.stop(); else if (b.s === "result") p.a.undo(); else p.a.close(); return; }
  if (k === "enter" && !e.shiftKey) { if (b.s === "result") { if (e.target.tagName === "BUTTON" && !m) return; e.preventDefault(); return p.a.keep(); } if (e.target.tagName === "BUTTON") return; e.preventDefault(); return e.altKey ? p.a.ask() : p.a.change(); }
  if (m && k === "backspace" && e.shiftKey && b.s === "result") { e.preventDefault(); return p.a.undo(); }
}
// Ctrl L, and while the box is empty the second key of Ctrl K Ctrl C and the others. Also when it comes before the box has the cursor
function early(e) { const k = (e.key || "").toLowerCase(); if (e.shiftKey || S.line.pop || !e.target.closest?.(".edw")) return false; if (k === "k") return true; if (k === "l") { p.a.toChat(); return true; } return !b.w && b.s === "idle" && p.second(k); }
onMounted(() => (first.box = early)); onUnmounted(() => (first.box = null));
</script>
<template>
  <div ref="root" class="kbx" :class="b.s" tabindex="-1" role="dialog" aria-label="Change or ask" @keydown="key" @mousedown.stop>
    <p v-if="b.no === 'secret'" class="no"><span>Kural doesn’t send this file.</span><button type="button" class="btn q" @click="a.close()">Close</button></p>
    <template v-else>
      <textarea ref="field" v-model="b.w" rows="1" class="ki" :readonly="b.s === 'work' || b.s === 'result'" :placeholder="hint" :aria-label="hint" spellcheck="false" @input="b.err = ''; b.again = null" />
      <div v-if="b.ans && b.s === 'idle'" class="an" role="status"><Txt :t="b.ans.t" /></div>
      <p v-if="b.err" class="er" role="alert">{{ b.err }}</p>
      <div class="ft"><template v-if="b.s === 'work'"><i class="slash run" /><span class="grow">{{ b.kind === "ask" ? "Reading" : "Changing" }} {{ b.from === b.to ? `line ${b.from}` : `lines ${b.from} to ${b.to}` }}</span><button type="button" class="btn q" title="Stop (Esc)" @click="a.stop()">Stop</button></template>
        <template v-else-if="b.s === 'result'"><span class="grow ell">{{ b.say }}</span><button type="button" class="btn q" @click="a.again()">Try again</button><button type="button" class="btn q" title="Undo (Esc)" @click="a.undo()">Undo</button><button type="button" class="btn kp" :title="'Keep (' + mod + ' Enter)'" @click="a.keep()">Keep</button></template>
        <template v-else><button v-if="b.ans?.do" type="button" class="btn" @click="a.change(b.ans.do)">Do it</button><button v-if="b.again" type="button" class="btn" @click="b.again()">Try again</button>
          <button v-if="b.no !== 'read'" type="button" class="btn q" title="Change (Enter)" :disabled="!b.w.trim()" @click="a.change()">Change<span v-if="keys" class="k">Enter</span></button><button type="button" class="btn q" :title="`Ask (${b.no === 'read' ? '' : alt + ' '}Enter)`" @click="a.ask()">Ask<span v-if="keys" class="k">{{ b.no === "read" ? "Enter" : alt + " Enter" }}</span></button><button type="button" class="btn q" :title="`To the chat (${mod} L)`" @click="a.toChat()">Chat<span v-if="keys" class="k">{{ mod }} L</span></button><span class="grow" /><button type="button" class="ib" title="Close (Esc)" aria-label="Close" @click="a.close()"><Ic n="close" /></button></template></div></template></div>
</template>
<style scoped>
.kbx{container:kbx/inline-size;zoom:var(--zz);margin:6px 16px 6px 0;max-width:600px;background:var(--up);border:1px solid var(--line2);border-radius:10px;padding:10px 6px 6px 12px;font:13px/20px var(--ui),system-ui,sans-serif;color:var(--t1);display:grid;grid-template-columns:minmax(0,1fr);gap:6px}.kbx.kbx.kbx:focus-visible{outline:none}.kbx:focus-within{border-color:var(--t3)}
.ki{width:100%;font-size:14px;line-height:22px;min-height:22px;padding-right:8px;scrollbar-width:none}.ki:focus-visible{outline:none!important}.work .ki,.result .ki{color:var(--t2)}
.an{line-height:20px;padding-right:12px;max-height:200px;overflow:auto;user-select:text}.er{color:var(--t2);padding-right:8px}.no{display:flex;align-items:center;justify-content:space-between;color:var(--t2);margin:-4px 0 0}
.ft{display:flex;align-items:center;gap:2px;min-height:28px;color:var(--t3);margin-left:-8px;min-width:0}.ft>.slash,.ft>.grow:first-child{margin-left:8px}.ft>.slash+.grow{margin-left:6px}.ft .btn:not(.q){margin:0 6px 0 8px;color:var(--t1)}.ft .kp{margin:0 0 0 4px!important}.k{color:var(--t3);font-size:12px}.btn:focus-visible{outline:1px solid var(--accent-focus)}
@container kbx (max-width:380px){.k{display:none}}
</style>
