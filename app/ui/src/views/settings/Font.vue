<script setup>
// A list of fonts, each name in its own letters, and a field for any other font of this computer.
import { computed, ref, nextTick, watch } from "vue"; import { S } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { Ic } from "../../parts/index.js"; import Menu from "../../kit/Menu.vue"; import { nice, hasFont } from "./fonts.js";
const p = defineProps({ k: String, title: String, list: Array }), now = computed(() => S.look[p.k]), all = computed(() => (p.list.includes(now.value) ? p.list : [...p.list, now.value]));
const asks = ref(false), name = ref(""), no = ref(false), box = ref(null), root = ref(null); watch(() => S.menu, () => { asks.value = no.value = false; name.value = ""; });
const take = (f) => { A.setLook({ [p.k]: f }); S.menu = null; nextTick(() => root.value?.$el.querySelector("button")?.focus()); };
function other() { const n = nice(name.value); if (!n) return; if (hasFont(n)) take(n); else no.value = true; }
</script>
<template>
  <Menu ref="root" :name="'font-' + k" :title="title" right :width="220" :items="[{ slot: 'f' }]"><span class="ell" style="max-width:180px">{{ now }}</span><Ic n="chevron" :s="12" />
    <template #f><button v-for="f in all" :key="f" class="row" :class="{ on: f === now }" role="menuitemradio" :aria-checked="f === now" :style="{ fontFamily: `'${f}'` }" @click="take(f)"><span class="grow ell">{{ f }}</span><Ic v-if="f === now" n="check" /></button><hr />
      <button v-if="!asks" class="row" role="menuitem" @click="asks = true; nextTick(() => box.focus())">Another font...</button>
      <form v-else class="an" @submit.prevent="other"><input ref="box" v-model="name" class="field" placeholder="Name of the font" aria-label="Name of the font" maxlength="40" spellcheck="false" @input="no = false" /><small v-if="no" class="t12 wait" role="alert">Not on this computer.</small></form></template></Menu>
</template>
<style scoped>.an{padding:4px;display:grid;gap:8px}.an .field{width:100%}.an small{padding:0 4px 4px}</style>
