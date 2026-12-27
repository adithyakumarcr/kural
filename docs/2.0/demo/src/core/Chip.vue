<script setup>
// One thing that goes along with a message: a file, lines, a picture, an element of the page ... In the chat box (rm: with an x) and in a sent message.
import { computed } from "vue"; import { Ic } from "../parts/index.js"; import { openChip, secret } from "./draft.js";
const p = defineProps({ c: Object, rm: Boolean, thin: Boolean }), emit = defineEmits(["rm", "open"]);
const pic = computed(() => p.c.k === "image" && p.c.data), text = computed(() => (p.c.k === "skill" ? "/" + p.c.t.replace(/^\//, "") : p.c.t)), key = computed(() => p.c.path && secret(p.c.path));
const tip = computed(() => (p.thin ? (key.value ? "Only the name goes along" : "Kural sees this. Click to keep it here") : p.c.path && p.c.k !== "folder" ? "Open " + p.c.path : p.c.path || text.value));
const open = () => (p.thin ? emit("open") : openChip(p.c));
</script>
<template>
  <span class="chip hidhost" :class="{ tag: !pic, thin, pic }"><button type="button" class="lb" :title="tip" @click="open"><img v-if="pic" :src="c.data" :alt="c.t" /><template v-else><Ic v-if="key" n="lock" /><span class="ell">{{ text }}</span></template></button><button v-if="rm" type="button" class="x hid" :title="'Remove ' + text" :aria-label="'Remove ' + text" @click.stop="emit('rm')"><Ic n="close" :s="12" /></button></span>
</template>
<style scoped>
.chip{position:relative;align-self:center;min-width:0;max-width:240px;flex:0 1 auto;cursor:default}.lb{display:flex;align-items:center;gap:4px;min-width:0;border-radius:4px}.tag .lb:hover{color:var(--t1)}
.thin{background:none;color:var(--t3);padding:0}
.x{position:absolute;right:0;top:0;width:16px;height:20px;border-radius:4px;display:grid;place-items:center;color:var(--t2);background:color-mix(in srgb,var(--text-primary) 14%,var(--up))}.thin .x{background:var(--up);right:-14px}.x:hover{color:var(--t1)}.x.hid{pointer-events:none}.chip:hover .x,.chip:focus-within .x{pointer-events:auto}
.pic{height:40px;border-radius:6px}.pic .lb,.pic img{display:block;height:40px;border-radius:6px}.pic img{min-width:40px;max-width:72px;object-fit:cover;background:var(--fill)}.pic .x{right:2px;top:2px;height:16px}
</style>
