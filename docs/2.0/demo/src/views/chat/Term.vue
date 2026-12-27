<script setup>
// A command in the chat. His own shows its output, tests that pass are one line. A command that failed is open, with one reason and one button. Owner: chat
import { computed, ref } from "vue"; import { S } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { Ic, Txt } from "../../parts/index.js"; import Output from "./Output.vue";
const p = defineProps({ it: Object, c: Object }), said = ref(null), text = computed(() => p.it.out.map((o) => String(o.s ?? o))), n = computed(() => text.value.map((o) => o.match(/\d+ (?:passed|failed)(?:, \d+ passed)?/)?.[0]).filter(Boolean).at(-1)), stopped = computed(() => text.value.at(-1) === "stopped");
const open = computed(() => said.value ?? (p.it.old ? false : p.it.state !== "ok" || !(n.value && p.it.state === "ok"))), words = (t) => t?.replace(/^(\d+) passed$/, "$1 tests passed").replace(/^(\d+) failed, (\d+) passed$/, (_, a, b) => `${a} of ${+a + +b} tests ${a === "1" ? "fails" : "fail"}`), state = computed(() => (p.it.state === "run" ? "running" : stopped.value ? "stopped" : words(n.value) || (p.it.state === "err" ? "failed" : "")));
const stop = () => (S.running[p.it.repo] === p.it.cmd ? A.stop(p.it.repo, p.it.cmd) : ((p.it.state = "ok"), p.it.out.push("stopped")));
</script>
<template>
  <div class="tm"><div class="flex"><button class="tg" :aria-expanded="open" :disabled="!it.out.length" @click="said = !open"><span class="mono ell">{{ it.cmd }}</span><span class="s3 ell">{{ it.repo }}</span><Ic v-if="it.state === 'ok' && n" n="check" :s="12" /><span v-if="state" :class="it.state === 'err' ? 'bad' : 's3'">{{ state }}</span><Ic v-if="it.out.length" :n="open ? 'chevron' : 'right'" :s="12" class="s3" /></button><button v-if="it.state === 'run'" class="btn q" @click="stop">Stop</button></div>
    <Output v-if="open && it.out.length" :out="it.out" />
    <div v-if="it.state === 'err' && !it.old && (it.why || it.fix)" class="why"><div class="t14"><Txt :t="it.why?.t || 'The command ended with an error.'" /></div><button class="btn p" :disabled="c.status === 'run'" @click="A.fixIt(c, it)">Fix it</button></div></div>
</template>
<style scoped>.tm{display:grid;gap:4px;font-size:13px;line-height:20px;min-width:0}.tg{display:flex;align-items:center;gap:8px;min-width:0;min-height:24px;border-radius:4px}.tg:disabled{opacity:1}.tg .ci{color:var(--t3)}.tg .ell{max-width:320px}.why{display:grid;gap:8px;justify-items:start;margin-top:4px}</style>
