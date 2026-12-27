<script setup>
// The strip outside the app window. It is not part of Kural.
import { computed } from "vue"; import { S } from "./store.js"; import { restart } from "./actions.js"; import { FAULTS, setFault } from "./faults.js"; import { GUIDE } from "../data/try.js"; import { Ic } from "../parts/index.js";
const starts = [["app", "Straight in"], ["old", "Update from 1.3"], ["first", "First start"]], now = computed(() => (["old", "updating"].includes(S.stage) ? "old" : S.first ? "first" : "app")), done = computed(() => GUIDE[0][1].filter((t) => S.tried[t.id]).length);
const start = (v) => { restart(v === "old" ? "old" : "app", v); }, full = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())?.catch?.(() => {}), can = document.fullscreenEnabled;   // a preview panel may not allow it
</script>
<template>
  <p class="phone">Kural is for the computer. On a phone you only see a small picture of it.</p>
  <div class="demo"><b>Demo</b>
    <label><span class="hide">Start with</span><select :value="now" aria-label="Start with" @change="start($event.target.value)"><option v-for="[v, n] in starts" :key="v" :value="v">{{ n }}</option></select></label>
    <label><span class="hide">System</span><select v-model="S.os" aria-label="System"><option value="mac">Mac</option><option value="win">Windows</option><option value="ubuntu">Ubuntu</option></select></label>
    <label><span class="hide">What if</span><select :value="S.fault || ''" aria-label="What if" :disabled="S.stage !== 'app'" @change="setFault($event.target.value)"><option value="">Everything works</option><option v-for="(f, id) in FAULTS" :key="id" :value="id">{{ f.short }}</option></select></label>
    <span class="sp" /><button aria-expanded="false" @click="S.menu = S.menu === 'tour' ? null : 'tour'">Things to try <span class="num">{{ done }} of {{ GUIDE[0][1].length }}</span></button>
    <button class="i" title="Start again" aria-label="Start again" @click="S.tried = {}; start(now)"><Ic n="refresh" :s="14" /></button><button v-if="can" class="i" title="Full screen" aria-label="Full screen" @click="full"><Ic n="screen" :s="14" /></button></div>
</template>
<style scoped>
.demo{height:40px;flex:none;display:flex;align-items:center;gap:16px;padding:0 12px 0 16px;background:var(--dbar);color:var(--dtext);white-space:nowrap;overflow:hidden;position:relative;z-index:60}
label{display:flex;gap:8px;align-items:center;color:var(--dmut)}select{color:var(--dtext);height:24px;border-radius:6px}option{color:#111;background:#fff}
button{height:28px;padding:0 8px;border-radius:6px;display:flex;gap:8px;align-items:center}button:hover{background:#ffffff14}.num{color:var(--dmut)}.sp{flex:1}.i{width:28px;padding:0;justify-content:center}.demo{gap:12px}
@media(max-width:900px){.hide{display:none}}.phone{display:none}@media(max-width:560px){.demo>b,.num{display:none}.demo{padding:0 8px;gap:4px}select{max-width:84px}.phone{display:block;padding:8px 12px 2px;background:var(--dbar);color:var(--dtext)}}
</style>
