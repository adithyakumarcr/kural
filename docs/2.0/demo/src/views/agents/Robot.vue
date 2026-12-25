<script setup>
// A command for a machine. Kural prepares it. It goes out only when he clicks the button and then holds Enter (or Space) for one and a half seconds. Owner: agents
import { ref, onUnmounted, watch } from "vue"; import * as A from "../../core/actions.js"; import { FAST } from "../../core/actions.js";
const p = defineProps({ it: Object }), full = ref(0), holding = ref(false), on = ref(false); let raf = 0, t0 = 0, key = "";
const HOLD = 1500, off = () => { cancelAnimationFrame(raf); holding.value = false; full.value = 0; key = ""; };
function down(e) {
  if (e.key !== "Enter" && e.key !== " ") return; e.preventDefault(); e.stopPropagation(); if (e.repeat || holding.value || !e.isTrusted) return;     // a key that was down before the click does not count
  holding.value = true; key = e.key; t0 = performance.now(); const run = () => { full.value = Math.min(1, (performance.now() - t0) / (HOLD * Math.max(0.2, FAST.v))); if (full.value >= 1) { off(); A.sendRobot(p.it, e); setTimeout(() => A.focusBox(true), 400); } else raf = requestAnimationFrame(run); }; raf = requestAnimationFrame(run);
}
const up = (e) => { if (e.key === key) { e.preventDefault(); off(); } }, lost = () => { on.value = false; off(); };
addEventListener("blur", off); onUnmounted(() => { off(); removeEventListener("blur", off); }); watch(() => p.it.state, lost);
</script>
<template>
  <section class="ro" :aria-label="it.what"><i class="slash" :class="{ ask: /ready|old|silent/.test(it.state), run: it.state === 'sent', done: it.state === 'ok' }" />
    <div class="t14">{{ it.what }}</div><pre class="mono s2">{{ it.cmd }}</pre>
    <template v-if="it.state === 'ready'"><p>Kural can’t see the cell. Look at it first.</p>
      <div class="do"><button class="btn hold" :class="{ on: holding }" @keydown="down" @keyup="up" @focus="on = true" @blur="lost"><i :style="{ transform: `scaleX(${full})` }" /><span>Hold Enter to send to <b>{{ it.device }}</b></span></button><button class="btn q" @click="A.robotNo(it), A.focusBox(true)">Not now</button></div><small v-if="!on" class="s3 t12">Click the button first.</small></template>
    <div v-else-if="it.state === 'old'" class="do"><span>This is 2 minutes old. The cell may look different now.</span><span class="bs"><button class="btn" @click="A.robotAgain(it), A.focusBox(true)">Prepare again</button><button class="btn q" @click="A.robotNo(it), A.focusBox(true)">Not now</button></span></div>
    <div v-else-if="it.state === 'sent'" class="s2" role="status">Sent to {{ it.device }} at {{ it.at }}. Waiting for an answer.</div>
    <template v-else-if="it.state === 'ok'"><div class="s2" role="status">Sent to {{ it.device }} at {{ it.at }}. It answers:</div><pre class="mono s2">{{ it.out.join("\n") }}</pre></template>
    <div v-else-if="it.state === 'silent'" class="do" role="status"><span>Sent at {{ it.at }}. No answer for 10 seconds. Look at the cell.</span><span class="bs"><button class="btn" @click="A.robotAgain(it), A.focusBox(true)">Prepare again</button><button class="btn q" @click="A.robotNo(it), A.focusBox(true)">Skip</button></span></div>
    <div v-else-if="it.state === 'over'" class="s3">Sent to {{ it.device }} at {{ it.at }}, no answer</div>
    <div v-else class="s3">Not sent</div>
  </section>
</template>
<style scoped>
.ro{position:relative;display:grid;grid-template-columns:minmax(0,1fr);gap:8px;padding-left:16px;font-size:13px;line-height:20px}.ro>.slash{position:absolute;left:2px;top:4px;margin:0}pre,p{margin:0}pre{line-height:20px;white-space:pre-wrap;overflow-wrap:anywhere}.do,.bs{display:flex;align-items:center;flex-wrap:wrap;gap:8px}.s3{font-size:13px}
.hold{position:relative;overflow:hidden;user-select:none;height:36px;max-width:100%;border:1px solid var(--mark);background:none}.hold.hold:hover{background:color-mix(in srgb,var(--mark) 10%,transparent)}.hold i{position:absolute;inset:0;transform-origin:left;background:color-mix(in srgb,var(--mark) 45%,transparent)}.hold span{position:relative;overflow:hidden;text-overflow:ellipsis}.hold b{font-weight:500}
</style>
