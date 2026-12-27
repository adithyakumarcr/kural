<script setup>
// One section of a side bar: 22 px header with a twisty, bold capitals and its actions on hover. id: the name in c.pane
import { computed } from "vue";
import { code } from "../../core/store.js";
import { Co } from "./ci.js";
const p = defineProps({ id: String, title: String, desc: String, grow: { type: Number, default: 1 }, stay: Boolean, fit: Boolean, count: Number, free: Boolean, force: Boolean }), open = computed(() => p.force || (code.value.pane[p.id] ?? true)), flip = () => (code.value.pane[p.id] = !open.value);
</script>
<template><section class="pn" data-vs :class="{ open, fit, free }" :style="open && !fit ? { flexGrow: grow } : null" :data-pane="id"><div class="hd" @click="flip"><button class="tog1" :aria-expanded="open" @click.stop="flip"><Co :n="open ? 'down' : 'right'" /><h3>{{ title }}</h3></button><span v-if="desc && open" class="ds">{{ desc }}</span><span v-if="open && $slots.acts" class="acs" :class="{ stay }" @click.stop><slot name="acts" /></span><span v-if="count !== undefined" class="bdg cnt1">{{ count }}</span></div>
  <div v-if="open" class="bd"><slot /></div></section></template>
<style scoped>.free{flex:none!important}</style>
