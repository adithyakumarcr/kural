<script setup>
// A text he changes in place. It counts at once, like a file in the editor. "Undo changes" brings back what was there when he began.
import { nextTick, onMounted, ref } from "vue";
const p = defineProps({ modelValue: String, label: String, mono: Boolean, end: Boolean, placeholder: String }), emit = defineEmits(["update:modelValue", "done"]), start = p.modelValue, box = ref(null), root = ref(null);
const tall = () => { const e = box.value; if (!e) return; e.style.height = "auto"; e.style.height = Math.min(460, e.scrollHeight + 2) + "px"; }, put = (t) => { emit("update:modelValue", t); nextTick(tall); };
const key = (e) => { if (e.key === "Escape" || ((e.ctrlKey || e.metaKey) && /^(s|Enter)$/i.test(e.key))) { e.preventDefault(); e.stopPropagation(); emit("done"); } };
onMounted(() => { tall(); box.value.focus({ preventScroll: true }); const n = p.end ? p.modelValue.replace(/\n+$/, "").length : 0; box.value.setSelectionRange(n, n); root.value.scrollIntoView({ block: "nearest" }); });
</script>
<template><div ref="root" class="ed"><textarea ref="box" class="field big scroll" :class="{ mono }" :value="modelValue" :aria-label="label" :placeholder="placeholder" spellcheck="false" @input="put($event.target.value)" @keydown="key" /><div class="flex"><button class="btn" @click="emit('done')">Done</button><button v-if="modelValue !== start" class="btn q" @click="put(start)">Undo changes</button></div></div></template>
<style scoped>.ed{display:grid;gap:12px;scroll-margin:48px 0 24px}</style>
