<script>
const seen = new Map();   // what was shown once stands there at once when the answer is drawn again: no flicker, no jump
</script>
<script setup>
// One picture in a chat: a thin line round it, large on a click, with Save. `load` asks the host for it (a data: address); a picture
// from the web waits for his click. When it can't be shown, the slot "gone" stands there instead: never a broken picture.
import { ref, watch } from "vue"; import { S } from "../../core/store.js"; import * as A from "../../core/actions.js";
const p = defineProps({ id: String, load: Function, alt: String, web: String, small: Boolean, save: Function, named: Boolean, as: String /* a name for it, when the file has none a person knows */ });
const x = ref(null), busy = ref(false);
async function get() { busy.value = true; const k = p.id, r = await p.load(); busy.value = false; if (k !== p.id) return; x.value = r.ok ? { url: r.url, name: p.as || r.name } : { gone: r.t || "This picture is not there." }; if (r.ok) { seen.set(k, x.value); if (seen.size > 30) seen.delete(seen.keys().next().value); } }
watch(() => p.id, () => { x.value = seen.get(p.id) || null; if (!p.web || x.value) get(); }, { immediate: true });
const save = () => (p.save ? p.save() : A.savePicture(x.value.url, x.value.name));
const large = () => (S.dialog = { name: "chip", c: { k: "image", t: x.value.name, data: x.value.url }, save });
</script>
<template>
  <span class="pic" :class="{ small }">
    <span v-if="web && !x" class="web"><span class="s2 ell" :title="web">{{ web }}</span><button class="btn" :disabled="busy" @click="get">{{ busy ? "Loading" : "Load the picture" }}</button></span>
    <slot v-else-if="x?.gone" name="gone" :t="x.gone" />
    <template v-else><button class="im" :class="{ wait: !x }" title="Show it large" :aria-label="'Show ' + (x?.name || alt || 'the picture') + ' large'" :disabled="!x" @click="large"><img v-if="x" :src="x.url" :alt="alt || x.name" @error="x = { gone: 'This picture can’t be drawn.' }" /></button>
      <span v-if="named && x" class="by"><span class="s3 ell">{{ x.name }}</span><button v-if="S.app" class="btn q sm" @click="save">Save...</button></span></template>
  </span>
</template>
<style scoped>
.pic{display:grid;gap:4px;justify-items:start;max-width:100%;min-width:0}
.im{display:block;max-width:100%;border:1px solid var(--line);border-radius:10px;overflow:hidden;cursor:zoom-in}.im:disabled{opacity:1}.im.wait{width:min(320px,100%);height:120px;background:var(--hov)}
.im img{display:block;max-width:100%;max-height:420px;min-width:24px;min-height:24px}
.small .im{border-radius:6px}.small .im img{max-width:200px;max-height:120px}.small .im.wait{width:96px;height:64px}
.web{display:flex;align-items:center;gap:12px;max-width:100%;padding:8px 8px 8px 12px;border:1px solid var(--line);border-radius:10px;font-size:13px;line-height:20px;justify-self:stretch}.web .s2{flex:1;min-width:0}.web .btn{flex:none}
.by{display:flex;align-items:center;gap:8px;min-width:0;max-width:100%;font-size:13px;line-height:20px}.by .sm{height:24px;font-size:12px}
</style>
