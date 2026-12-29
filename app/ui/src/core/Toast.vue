<script setup>
// Only for what has no other place: "deleted, Undo", or a refusal of the host. The editor and the preview lie ABOVE the page, so a
// message goes where the page's own ground is: above the chat box when there is one (Composer draws it, `box`), in the title bar
// when a native view takes the page, else at the foot.
import { computed } from "vue"; import { Ic } from "../parts/index.js"; import { S, front, chat, project } from "./store.js"; import { card } from "./tabcard.js"; import TabCard from "./TabCard.vue"; import { giveBack } from "./native.js";
const p = defineProps({ box: Boolean, bar: Boolean });
const boxed = computed(() => S.page !== "settings" && !project.value.none && !!chat.value && ((S.page === "code" && !S.hid && S.codeTab === "chat") || (S.page === "chat" && !(S.narrow && S.right))));
const top = computed(() => !boxed.value && S.page !== "settings" && (front.value === "code" || (front.value === "chat" && !!S.right)));
// The offer of the faster Tab completion and its download stand in the same place, and stay until he answers. In the title
// bar there is no room to read it: a button there opens the whole offer. Settings shows it at its own row.
const tab = computed(() => (S.page === "settings" || S.dialog?.name === "tab" ? null : card(S.tab, navigator.platform)));
const did = async () => { if (!(await giveBack()) && S.page !== "settings") S.focusBox++; };
</script>
<template>
  <div v-if="S.toast && S.toast.project === S.projectId && !!p.box === boxed && !!p.bar === top" class="toast" :class="{ above: p.box, bar: p.bar }" role="status" :title="S.toast.text"><span class="tx">{{ S.toast.text }}</span><button v-if="S.toast.undo" class="btn q" @click="S.toast.undo(); S.toast = null">{{ S.toast.does || "Undo" }}</button><button class="ib" title="Close" aria-label="Close" @click="S.toast = null"><Ic n="close" :s="14" /></button></div>
  <div v-else-if="tab && !!p.box === boxed && !!p.bar === top" class="toast offer" :class="{ above: p.box, bar: p.bar }" role="status">
    <template v-if="p.bar"><button class="btn q more" :title="tab.short" :aria-label="tab.short" @click="S.dialog = { name: 'tab' }"><Ic n="bolt" :s="14" /><span class="lb">{{ tab.short }}</span></button></template>
    <TabCard v-else :card="tab" @did="did" /></div>
</template>
<style scoped>
.toast{position:absolute;right:16px;bottom:40px;max-width:min(440px,calc(100% - 32px));z-index:50;background:var(--up);border:1px solid var(--line2);border-radius:10px;box-shadow:0 16px 48px rgb(0 0 0/.45);padding:8px 8px 8px 12px;display:flex;gap:12px;align-items:center;min-height:36px}.tx{flex:1;min-width:0;overflow-wrap:anywhere}
/* not "box": the chat box's own style would reach the root of this child and put the message into the flow */
.offer{flex-wrap:wrap;row-gap:4px}.toast.offer.bar{flex:none;min-width:0;padding:0;border:0;background:none}.more{-webkit-app-region:no-drag}@media (max-width:1100px){.more .lb{display:none}}
.toast.above{left:0;right:0;bottom:calc(100% + 8px);max-width:none}.toast.bar{position:static;align-self:center;margin-left:auto;flex:0 1 auto;min-width:130px;min-height:30px;padding:0 2px 0 10px;gap:6px;box-shadow:none;-webkit-app-region:no-drag}.bar .tx{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
</style>
