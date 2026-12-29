<script setup>
// One message of a group chat. Hundreds stand under each other, so each is drawn once: what comes later touches none of them.
import { Ic } from "../../parts/index.js"; import { when } from "../../core/store.js"; import { colorOf } from "../../core/roles.js"; import Rich from "./Rich.vue";
defineProps({ t: String, at: Number, me: Boolean, name: String, face: Object /* none: the leading chat */, to: String /* a name */, head: Boolean, now: String /* "writes": it isn't over yet */ });
</script>
<template>
  <div class="gm hidhost" :class="{ me, one: head }">
    <template v-if="me"><span v-if="to && head" class="s3 h">To {{ to }}</span><div class="wd" :title="when(at)">{{ t }}</div></template>
    <template v-else><div v-if="head" class="h"><Ic v-if="face" class="sg" :n="face.sign" :s="14" :style="{ color: colorOf(face.color) }" /><b :style="face && { color: colorOf(face.color) }">{{ name }}</b><span v-if="to" class="s3">to {{ to }}</span><span v-if="now" class="s3">{{ now }}</span><span v-else class="s3 hid" aria-hidden="true">{{ when(at) }}</span></div><Rich v-if="t" class="bd" :t="t" :live="!!now" /></template></div>
</template>
<style scoped>
.gm{min-width:0;display:grid;grid-template-columns:minmax(0,1fr);gap:2px;padding-left:22px}.gm.one{margin-top:12px}.h{display:flex;align-items:center;gap:6px;font-size:13px;line-height:20px;min-width:0}.sg{margin-left:-22px;width:16px}.hid{font-size:12px}
.me{padding-left:0;justify-self:end;justify-items:end;max-width:85%}.wd{unicode-bidi:plaintext;background:var(--fill);border-radius:10px;padding:8px 12px;white-space:pre-wrap;overflow-wrap:anywhere;max-width:100%}.me .h{font-size:12px;line-height:16px}
</style>
