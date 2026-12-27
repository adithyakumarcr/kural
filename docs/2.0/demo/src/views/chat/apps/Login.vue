<script setup>
// The log in page of cell-panel, made from LoginForm.vue. Before the fix the page keeps its full height, so the keyboard covers the button.
import { ref, computed, watch } from "vue"; import { S } from "../../../core/store.js"; import { el } from "./el.js"; import { LOGIN } from "./login.js"; import Keys from "./Keys.vue";
const w = (x) => x[S.pv.lang] ?? x.en, p = defineProps({ m: Object, width: String, quiet: Boolean }), emit = defineEmits(["go"]), root = ref(null), vals = ref(p.m.fields.map(() => "")), at = ref(p.width === "full" ? -1 : 0), miss = ref(-1), key = computed(() => p.width !== "full" && at.value >= 0), full = computed(() => ({ tablet: 1024, phone: 844 })[p.width]);
watch(() => p.width, (w) => (at.value = w === "full" ? -1 : 0));
const type = (k) => { const i = at.value; vals.value[i] = k === "back" ? (vals.value[i] || "").slice(0, -1) : (vals.value[i] || "") + k; miss.value = -1; };
function enter() { const i = p.m.fields.findIndex((_, n) => !(vals.value[n] || "").trim()); if (i >= 0) { miss.value = i; at.value = i; return; } emit("go", "/settings"); }
const away = (e) => { if (!e.target.closest("input,button,label")) at.value = -1; }, ink = (c) => (/^#(d0a21c|ffffff)$/i.test(c) ? "#22262a" : "#fff"), focus = (i) => { at.value = i; };
</script>
<template>
  <div ref="root" class="lg" data-guest v-bind="el('page', 'Whole page', { file: LOGIN, prop: 'page' })" @click="away">
    <div v-if="m.two" class="ln" role="group" aria-label="Language of the page"><button v-for="l in ['en', 'de']" :key="l" type="button" :class="{ on: S.pv.lang === l }" :aria-pressed="S.pv.lang === l" @click="S.pv.lang = l">{{ l.toUpperCase() }}</button></div><div class="view"><form :style="{ height: m.free || !full ? '100%' : full + 'px' }" @submit.prevent="enter"><h1 v-bind="el('title', 'Title', { file: LOGIN, prop: 'h1' })">{{ w(m.title) }}</h1>
        <label v-for="(f, i) in m.fields" :key="i" v-bind="el('f:' + i, w(f.t) + ' field', { file: LOGIN, prop: 'label' })"><span>{{ w(f.t) }}</span><input :class="{ on: key && at === i }" :type="f.secret ? 'password' : 'text'" :value="vals[i]" autocomplete="off" :aria-label="w(f.t)" :aria-invalid="miss === i" @focus="focus(i)" @input="vals[i] = $event.target.value; miss = -1" /><small v-if="miss === i" role="alert">{{ S.pv.lang === 'de' && m.two ? w(f.t) + ' fehlt.' : 'Enter your ' + w(f.t) + '.' }}</small></label>
        <button class="go" :style="{ background: m.color || null, color: m.color ? ink(m.color) : null, fontSize: m.size !== 1 ? m.size * 18 + 'px' : null }" v-bind="el('button', w(m.button) + ' button', { file: LOGIN, prop: 'button' })">{{ w(m.button) }}</button></form></div>
    <Keys v-if="key" :num="m.fields[at]?.num" :phone="width === 'phone'" :de="S.pv.lang === 'de'" @key="type" @hide="at = -1" /></div>
</template>
<style scoped>
.lg{height:100%;width:100%;display:flex;flex-direction:column;overflow:hidden;background:#f3f4f1;color:#22262a;font:400 16px/1.4 "IBM Plex Sans",system-ui,sans-serif}
.lg{position:relative}.ln{position:absolute;right:20px;top:20px;display:flex;gap:4px;z-index:1}.ln button{height:40px;min-width:44px;border-radius:4px;text-align:center;color:#565e61}.ln .on{background:#dfe2df;color:#22262a;font-weight:600}
.view{flex:1;min-height:0;overflow:hidden;display:flex;justify-content:center;align-items:flex-start}form{display:flex;flex-direction:column;width:min(100% - 48px,480px);padding:56px 0 40px;flex:none}h1{font-size:30px;line-height:36px;font-weight:600;margin-bottom:28px}
label{display:grid;gap:6px;margin-bottom:20px;font-weight:600}input{height:56px;border-radius:5px;border:2px solid #b4bbbe;background:#fff;padding:0 16px;font-weight:400;font-size:20px;width:100%}input:focus,input.on{border-color:#48606e}input[aria-invalid="true"]{border-color:#b3372c}small{color:#a32d23;font-size:15px;font-weight:400}
.go{margin-top:auto;min-height:64px;height:3.55em;flex:none;border-radius:5px;background:#48606e;color:#fff;font-weight:600;font-size:18px;text-align:center}.go:hover{filter:brightness(1.1)}
</style>
