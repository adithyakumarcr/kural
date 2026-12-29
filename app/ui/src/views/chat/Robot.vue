<script setup>
// A command for a machine. Kural prepares it; it goes out only when he holds Enter (or Space) for one and a half seconds on the
// button that has the focus. A click alone never sends. After two minutes the machine may look different: prepare again.
import { computed, ref, onUnmounted, watch } from "vue"; import * as A from "../../core/actions.js"; import { Txt } from "../../parts/index.js"; import { plainly } from "../../core/words.js";
const p = defineProps({ it: Object, c: Object }), full = ref(0), holding = ref(false), on = ref(false), now = ref(Date.now());
const HOLD = 1500, OLD = 120000; let raf = 0, t0 = 0, key = "";
const tick = setInterval(() => (now.value = Date.now()), 1000);
const verb = computed(() => { if (p.it.verb) return p.it.verb; const b = p.it.buttons?.[0]?.[0] || ""; return /^(start|run)$/i.test(b) ? b.toLowerCase() : /^Send to ./.test(b) ? "s" + b.slice(1) : "send"; });      // a container is started, not sent. Another computer has its name on the button
const old = computed(() => now.value - p.it.at > OLD);
const command = computed(() => plainly(typeof p.it.code === "string" ? p.it.code : (p.it.code || []).flatMap((x) => x.l.map((l) => l[1])).join("\n")));
const off = () => { cancelAnimationFrame(raf); holding.value = false; full.value = 0; key = ""; };
function down(e) {
  if (e.key !== "Enter" && e.key !== " ") return; e.preventDefault(); e.stopPropagation();
  if (e.repeat || holding.value || !e.isTrusted || old.value) return;      // a key that was down before the focus came does not count
  holding.value = true; key = e.key; t0 = performance.now();
  const run = () => {
    full.value = Math.min(1, (performance.now() - t0) / HOLD);
    if (full.value < 1) return void (raf = requestAnimationFrame(run));
    off(); now.value = Date.now(); if (!old.value) A.answer(p.c, p.it.id, "yes", undefined, true);
  };
  raf = requestAnimationFrame(run);
}
const up = (e) => { if (e.key === key) { e.preventDefault(); off(); } }, lost = () => { on.value = false; off(); };
const say = (k) => A.answer(p.c, p.it.id, k);
addEventListener("blur", off); watch(() => [p.it.id, p.it.done, p.it.at], off);
onUnmounted(() => { off(); clearInterval(tick); removeEventListener("blur", off); });
</script>
<template>
  <section class="ro" :aria-label="it.t"><i class="slash ask" />
    <div class="t14"><button v-if="it.agent" class="who" title="Open this agent’s chat" @click="A.openAgent(c.id, it.agent.chat)">{{ it.agent.t }}</button><Txt :t="it.t" /></div><div v-if="it.s" class="s2"><Txt :t="it.s" /></div><pre v-if="command" class="mono s2">{{ command }}</pre>
    <div v-if="old" class="do"><span>This is 2 minutes old.</span><button class="btn" @click="say('again')">Prepare again</button><button class="btn q" @click="say('no')">Not now</button></div>
    <template v-else><p>Look at the machine first. Kural can’t see what it is doing.</p>
      <div class="do"><button class="btn hold" @keydown="down" @keyup="up" @click.prevent @focus="on = true" @blur="lost"><i :style="{ transform: `scaleX(${full})` }" /><span>Hold Enter to {{ verb }}</span></button><button v-for="b in p.it.buttons.filter((x) => x[1] === 'web')" :key="b[1]" class="btn" @click="say(b[1])">{{ b[0] }}</button><button class="btn q" @click="say('no')">Not now</button></div>
      <small v-if="!on" class="s3 t12">Click the button first.</small></template>
  </section>
</template>
<style scoped>
.ro{position:relative;display:grid;grid-template-columns:minmax(0,1fr);gap:8px;padding-left:16px;font-size:13px;line-height:20px}.ro>.slash{position:absolute;left:2px;top:4px;margin:0}pre,p{margin:0}pre{line-height:20px;white-space:pre-wrap;overflow-wrap:anywhere}.do{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
.who{font-weight:500}.who::after{content:": ";white-space:pre}.who:hover{text-decoration:underline;text-decoration-color:var(--line2);text-underline-offset:3px}
.hold{position:relative;overflow:hidden;user-select:none;height:36px;max-width:100%;border:1px solid var(--mark);background:none}.hold.hold:hover{background:color-mix(in srgb,var(--mark) 10%,transparent)}.hold i{position:absolute;inset:0;transform-origin:left;background:color-mix(in srgb,var(--mark) 45%,transparent)}.hold span{position:relative;overflow:hidden;text-overflow:ellipsis}
</style>
