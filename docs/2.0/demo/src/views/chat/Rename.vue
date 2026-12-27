<script setup>
// A name you type in place. Enter keeps it, Escape leaves it as it was.
import { ref, onMounted } from "vue";
const p = defineProps(["value", "label", "placeholder"]), emit = defineEmits(["done"]), v = ref(p.value || ""), el = ref(null); let over = false;
const end = (x) => { if (over) return; over = true; emit("done", x); };
onMounted(() => { el.value.focus(); el.value.select(); });
</script>
<template><input ref="el" v-model="v" class="rn" :aria-label="label" :placeholder="placeholder" maxlength="60" @keydown.enter.prevent.stop="end(v.trim())" @keydown.esc.prevent.stop="end('')" @blur="end(v.trim())" @click.stop @pointerdown.stop /></template>
<style scoped>.rn{width:100%;min-width:0;height:26px;padding:0 7px;border-radius:6px;background:var(--fill);border:1px solid var(--edge)}</style>
