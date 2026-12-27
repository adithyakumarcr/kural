<script setup>
// The list of the editor's bell. With the chat beside the code the bell stands in the page (views/chat/Foot.vue), so its list is drawn
// here, right above it; without it at the lower right, where the bell is then. The editor says what is in it (code.bell) and does what he presses.
import { nextTick, ref, watch } from "vue"; import { S } from "./store.js"; import * as A from "./actions.js"; import { rectOf } from "./native.js"; import { Ic } from "../parts/index.js";
const box = ref(null), place = ref(null), open = () => S.bell?.project === S.projectId, act = (what, id, n) => A.frame()?.call("code.bell", { what, ...(id === undefined ? {} : { id }), ...(n === undefined ? {} : { n }) });
watch(open, async (on) => {
  place.value = null; if (!on) return; await nextTick(); if (!box.value) return;
  const z = +getComputedStyle(box.value.closest(".z")).zoom || 1, bell = document.querySelector('.foot [data-id="status.notifications"]'), r = bell && rectOf(bell);
  place.value = { right: `${Math.max(8, r ? window.innerWidth - r.x - r.w : 0) / z}px`, bottom: `${(r ? window.innerHeight - r.y + 6 : 30) / z}px` };
  await nextTick(); box.value?.focus({ preventScroll: true });
});
</script>
<template>
  <div v-if="open()" class="catch" @pointerdown.self.prevent="act('hide')"><section ref="box" class="menu" role="dialog" aria-label="Notifications" tabindex="-1" :style="place" :class="{ wait: !place }" @keydown.esc.stop.prevent="act('hide')">
    <header><span class="cap grow">{{ S.bell.items.length ? "Notifications" : "No notifications" }}</span><button class="btn q" :aria-pressed="S.bell.quiet" :title="S.bell.quiet ? 'Only errors come up. Show all again' : 'Only errors come up'" @click="act('quiet')">{{ S.bell.quiet ? "Disturb me again" : "Do not disturb" }}</button><button v-if="S.bell.items.length" class="btn q" @click="act('clear')">Clear all</button></header>
    <ul v-if="S.bell.items.length" class="scroll"><li v-for="m in S.bell.items" :key="m.id"><Ic v-if="m.kind" class="sg" :class="m.kind" n="warning" /><i v-else-if="m.run" class="slash run" /><div class="grow"><p><template v-for="(t, n) in m.t" :key="n"><a v-if="t.t !== undefined" href="#" @click.prevent="act('link', m.id, n)">{{ t.t }}</a><template v-else>{{ t }}</template></template></p>
      <small v-if="m.from" class="s3">{{ m.from }}</small><div v-if="m.does.length" class="do"><button v-for="(b, n) in m.does" :key="n" class="btn" :class="{ q: !b.main }" @click="act('do', m.id, n)">{{ b.t }}</button></div></div>
      <button class="ib sm" title="Clear" aria-label="Clear" @click="act('close', m.id)"><Ic n="close" :s="12" /></button></li></ul></section></div>
</template>
<style scoped>
.catch{position:fixed;inset:0;z-index:46}.menu{position:absolute;width:min(400px,calc(100% - 16px));max-height:60%;display:flex;flex-direction:column;padding:4px;outline:none}.menu.wait{visibility:hidden}
header{display:flex;align-items:center;flex:none;gap:2px;height:32px}ul{min-height:0;overflow:auto;margin:0;padding:0;list-style:none}li{display:flex;gap:8px;padding:10px 6px 10px 10px;border-top:1px solid var(--line)}p{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;user-select:text}a{color:var(--accent-text)}
.sg{flex:none;margin-top:2px;color:var(--wait)}.sg.bad{color:var(--bad)}.slash{margin:3px 4px 0}.do{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.sm{width:22px;height:22px;flex:none}
</style>
