<script setup>
// One thing that goes along with a message: a file, lines, a picture, an element of the page ... In the box (rm: with an x) and in a sent message.
import { computed } from "vue"; import { Ic } from "../parts/index.js"; import { S } from "./store.js"; import { openFile, SECRET, savePicture } from "./actions.js";
const p = defineProps({ c: Object, rm: Boolean }), emit = defineEmits(["rm"]);
const pic = computed(() => p.c.k === "image" && p.c.data);
// lines are written "name L21-L23", one line "L21", also for what was added before
const lines = computed(() => { const d = p.c.from ? p.c : p.c.data?.from ? p.c.data : null; return d ? `L${d.from}${d.to > d.from ? `-L${d.to}` : ""}` : ""; });
const name = computed(() => { const t = String(p.c.t || p.c.path || p.c.k); return lines.value ? t.replace(/ L?\d+(?:(?:-L?| to )\d+)?$/, "") : t; });
const text = computed(() => (lines.value ? `${name.value} ${lines.value}` : name.value));
// a file from the disk (disk) and a picture are shown here, not opened in Code
const at = computed(() => (p.c.disk || pic.value ? null : p.c.path ? p.c : p.c.data?.path ? p.c.data : null));   // a chip from the editor keeps its place in data
const secret = computed(() => SECRET.test(String(at.value?.path || p.c.t || "").split(/[\\/]/).pop()));
const tip = computed(() => (at.value && !secret.value ? `Open ${at.value.path}${lines.value ? ` ${lines.value}` : ""}` : "Show " + (p.c.disk ? p.c.path : text.value)));
// a file of the project opens in Code; anything else is shown here, so he can check what goes along
const show = () => (at.value && !secret.value ? openFile(at.value.path, at.value.from) : (S.dialog = { name: "chip", c: p.c, secret: secret.value, ...(pic.value && !p.rm ? { save: () => savePicture(p.c.data, p.c.t) } : {}) }));
</script>
<template>
  <span class="chip hidhost" :class="{ tag: !pic, pic }"><button type="button" class="lb" :title="tip" @click="show"><img v-if="pic" :src="c.data" :alt="c.t" /><template v-else><span class="ell">{{ name }}</span><span v-if="lines" class="ln">{{ lines }}</span></template></button><button v-if="rm" type="button" class="x hid" :title="'Remove ' + text" :aria-label="'Remove ' + text" @click.stop="emit('rm')"><Ic n="close" :s="12" /></button></span>
</template>
<style scoped>
.ln{flex:none}.chip{position:relative;align-self:center;min-width:0;max-width:240px;flex:0 1 auto;cursor:default}.lb{display:flex;align-items:center;gap:4px;min-width:0;border-radius:4px}.tag .lb:hover{color:var(--t1)}.tag:has(>.x){padding-right:18px}.tag>.x{right:2px}
.pic{height:40px;border-radius:6px}.pic .lb,.pic img{display:block;height:40px;border-radius:6px}.pic img{min-width:40px;max-width:72px;object-fit:cover;background:var(--fill)}.pic .x{right:2px;top:2px;height:16px}
.x{position:absolute;right:0;top:0;width:16px;height:20px;border-radius:4px;display:grid;place-items:center;color:var(--t2);background:color-mix(in srgb,var(--text-primary) 14%,var(--up))}.x:hover{color:var(--t1)}.x.hid{pointer-events:none}.chip:hover .x,.chip:focus-within .x{pointer-events:auto}
</style>
