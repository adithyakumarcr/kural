<script setup>
// What is in a chip: the pasted text, the picture, the output of a command. S.dialog = {name: "view", chip}
import { computed, ref } from "vue"; import { S } from "./store.js"; import { SKILLS } from "./find.js";
const c = S.dialog?.chip || {}, done = ref(false);
const say = computed(() => { const p = S.projects.find((x) => x.id === c.id), d = (S.devices || []).find((x) => x.id === c.t); return { project: p && `${p.repos.map((r) => r.id).join(", ")}. Kural reads it and changes nothing there.`, device: d && `${d.t}, ${d.state}. Kural prepares commands for it, you send them.`, skill: SKILLS.find((x) => x[1] === c.t.replace(/^\//, ""))?.[2], file: c.path ? "This file is not here any more." : "Kural gets this file as it is.", folder: `${Object.keys(S.files[S.projectId] || {}).filter((x) => x.startsWith(c.path + "/")).length} files` }[c.k] || "Nothing to show."; });
const size = computed(() => (c.size ? (c.size > 1e6 ? (c.size / 1e6).toFixed(1) + " MB" : Math.max(1, Math.round(c.size / 1e3)) + " KB") : ""));
async function copy() { try { await navigator.clipboard.writeText(c.data); } catch { const t = document.createElement("textarea"); t.value = c.data; document.body.append(t); t.select(); try { document.execCommand("copy"); } catch {} t.remove(); } done.value = true; setTimeout(() => (done.value = false), 1500); }
</script>
<template>
  <div class="vw" :class="c.k"><h1 class="ell">{{ c.k === "skill" ? "/" + c.t.replace(/^\//, "") : c.t }}<span v-if="size" class="s3 t12">{{ size }}</span></h1>
    <img v-if="c.k === 'image'" :src="c.data" :alt="c.t" /><template v-else-if="c.data"><pre class="mono scroll" tabindex="0">{{ c.data }}</pre><div class="foot"><span class="sp" /><button class="btn" @click="copy">{{ done ? "Copied" : "Copy" }}</button></div></template><p v-else class="s2">{{ say }}</p></div>
</template>
<style scoped>
.vw{width:max-content;min-width:min(360px,78vw);max-width:min(640px,78vw);display:grid;gap:12px}.vw:not(:has(pre)):not(.image){width:min(360px,78vw)}.vw.image{min-width:0;max-width:none;justify-items:start}h1{padding-right:40px;max-width:100%}h1 span{margin-left:12px;font-weight:400}
pre{max-height:min(52vh,480px);line-height:18px;white-space:pre-wrap;overflow-wrap:anywhere;margin:0 -8px;padding:0 8px;color:var(--t2)}img{max-width:min(960px,82vw);max-height:68vh;border-radius:4px;background:var(--fill)}.foot{margin-top:4px}
</style>
