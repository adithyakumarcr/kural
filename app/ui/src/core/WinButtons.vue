<script setup>
// Minimise, maximise, close. They lie over everything: they work at once, also with Settings or a question open. The title bar keeps their room (ghost).
import { S } from "./store.js"; import { Ic } from "../parts/index.js";
defineProps({ ghost: Boolean });
const win = (what) => { if (what === "close") S.leaving = true; window.kural.frame.call("win.do", { what }); };
</script>
<template>
  <span class="wb" :class="{ ghost }" :aria-hidden="ghost || undefined" @mousedown.prevent><button title="Minimise" aria-label="Minimise" @click="win('min')"><i class="mi" /></button><button :title="S.win.max ? 'Restore' : 'Maximise'" :aria-label="S.win.max ? 'Restore' : 'Maximise'" @click="win('max')"><i class="mx" /></button><button class="cl" title="Close window" aria-label="Close window" @click="win('close')"><Ic n="close" :s="S.os === 'ubuntu' ? 12 : 16" /></button></span>
</template>
<style scoped>
.wb{display:flex;align-self:stretch;align-items:center;margin-left:4px;color:var(--t2);-webkit-app-region:no-drag;pointer-events:auto}.ghost{visibility:hidden}.wb>button{width:44px;height:40px;display:grid;place-items:center}.wb .cl:hover{background:#c42b1c;color:#fff}.wb button:hover:not(.cl){background:var(--hov)}.mi::after{content:"";display:block;width:10px;height:1px;background:currentColor}.mx::after{content:"";display:block;width:10px;height:10px;border:1px solid currentColor}
.os-ubuntu .wb{gap:8px;margin:0 4px 0 8px}.os-ubuntu .wb>button{width:22px;height:22px;border-radius:50%;background:var(--fill)}.os-ubuntu .wb .mi::after{width:8px}.os-ubuntu .wb .mx::after{width:7px;height:7px}
@container tb (max-width:620px){.os-ubuntu .wb{gap:4px;margin:0 0 0 4px}}
</style>
