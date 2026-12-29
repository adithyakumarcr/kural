<script setup>
// A command in the chat that did not pass: open, with its reason and one button.
import { plainly } from "../../core/words.js"; import { computed, ref } from "vue"; import * as A from "../../core/actions.js"; import { S, repoName } from "../../core/store.js"; import { Ic, Txt } from "../../parts/index.js"; import Output from "./Output.vue"; import { result } from "./result.js"; import { kept } from "./kept.js";
const p = defineProps({ it: Object, c: Object }), said = kept("term " + p.it.id, () => ref(null)), open = computed(() => said.value ?? p.it.state !== "ok"), state = computed(() => result(p.it));
const last = computed(() => p.c.items.findLast((i) => i.k !== "files")?.id === p.it.id);   // once something came after it (the changed files aren't that), it is not what he should press now
// one accent button: with the changes open for a commit, that one is it
const quiet = computed(() => p.c.did > 0 && (S.page === "chat" ? S.right === "changes" : S.codeTab === "changes"));
const fix = () => A.send(p.c, `The command ${p.it.cmd} failed in ${p.it.repo}. Fix it.`, [{ k: "paste", t: "Output of " + p.it.cmd, data: (p.it.out || []).slice(-80).join("\n") }], { keep: true });
</script>
<template>
  <div class="tm"><div class="flex"><button class="tg" :aria-expanded="open" :disabled="!it.out?.length" @click="said = !open"><span class="mono ell">{{ plainly(it.cmd) }}</span><span class="s3 ell">{{ repoName(it.repo) }}</span><span :class="it.state === 'err' ? 'bad' : 's3'">{{ state }}</span><Ic v-if="it.out?.length" :n="open ? 'chevron' : 'right'" :s="12" class="s3" /></button><button v-if="it.state === 'run'" class="btn q" @click="A.stop(c)">Stop</button></div>
    <Output v-if="open && it.out?.length" :out="it.out" />
    <div v-if="it.state === 'err' || (it.state === 'stopped' && it.why)" class="why"><div class="t14"><Txt :t="it.why || 'The command ended with an error.'" /></div><button v-if="it.state === 'err' && last" class="btn" :class="{ p: !quiet }" :disabled="c.status === 'run'" @click="fix">Fix it</button></div></div>
</template>
<style scoped>.tm{display:grid;grid-template-columns:minmax(0,1fr);gap:4px;font-size:13px;line-height:20px;min-width:0}.tg{display:flex;align-items:center;gap:8px;min-width:0;min-height:24px;border-radius:4px}.tg:disabled{opacity:1}.tg .ci{color:var(--t3)}.tg .ell{max-width:320px}.tg>.mono{flex:0 1 auto}.tg>.s3.ell{flex:0 4 auto}.tg>:not(.ell){overflow-wrap:normal;flex:none;max-width:60%}.why{display:grid;gap:8px;justify-items:start;margin-top:4px}</style>
