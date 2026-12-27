<script setup>
// The routes of cell-api, read from its code, with a small form to try each one.
import { reactive } from "vue"; import { S } from "../../../core/store.js"; import { el } from "./el.js";
const p = defineProps({ m: Object }), got = reactive({}), val = reactive({}), mid = (r) => (r.limit ? Math.round((r.limit.min + r.limit.max) / 2) : 1), now = (r) => val[r.id] ?? String(mid(r));
const line = (r) => (r.field ? `{ "${r.field}": ${now(r) === "" ? "null" : now(r)} }` : "");
function send(r) { const v = now(r) === "" ? NaN : Number(now(r)); got[r.id] = r.limit === null ? { n: 500, t: `{ "error": "Cannot read properties of undefined (reading 'min')" }` } : r.limit && (v < r.limit.min || v > r.limit.max || Number.isNaN(v)) ? { n: 422, t: `{ "error": "${r.error}" }` } : { n: 200, t: `{ "${r.back || "ok"}": ${r.fixed ?? (r.field ? v : true)} }` }; }
</script>
<template>
  <div class="ap" data-guest v-bind="el('page', 'Whole page', { file: 'cell-api/src/server.js', prop: 'page' })"><h1 v-bind="el('title', 'Title', { file: 'cell-api/package.json', prop: 'name' })">{{ m.name }} <span>{{ m.version }}</span></h1>
    <p v-if="!m.routes.length">No routes yet.</p>
    <section v-for="r in m.routes" :key="r.id" v-bind="el('r:' + r.id, r.method + ' ' + r.path, { file: r.file, prop: r.path, line: r.line })"><h2><em>{{ r.method }}</em>{{ r.path }}</h2>
      <p v-if="r.field"><code>{{ r.field }}</code> <template v-if="r.limit">a number from {{ r.limit.min }} to {{ r.limit.max }}</template><template v-else>a number</template></p>
      <p v-if="r.moves">This starts the cell. It is not sent from here.</p><form v-else @submit.prevent="send(r)"><label v-if="r.field"><span>{{ r.field }}</span><input :value="now(r)" inputmode="decimal" :aria-label="r.field" @input="val[r.id] = $event.target.value" /></label><button>Send</button></form>
      <pre v-if="got[r.id]"><b :class="{ no: got[r.id].n > 299 }">{{ got[r.id].n }}</b> {{ got[r.id].t }}</pre></section></div>
</template>
<style scoped>
.ap{height:100%;width:100%;overflow:auto;scrollbar-width:thin;background:#fff;color:#1f2528;font:400 14px/22px "IBM Plex Sans",system-ui,sans-serif;padding:28px 32px 48px}h1{font-size:22px;line-height:28px;font-weight:600;margin-bottom:12px;width:fit-content}h1 span{font-size:14px;font-weight:400;color:#626a6c;margin-left:4px}
section{border-top:1px solid #dfe3e4;padding:18px 0 20px;max-width:640px}h2{font:600 14px/22px var(--code),monospace;display:flex;gap:12px;overflow-wrap:anywhere}em{font-style:normal;color:#1f5f9e;min-width:36px}section>p{color:#4b5254;margin:4px 0 0 48px}code{font:400 13px/20px var(--code),monospace;color:#1f2528}
form{display:flex;gap:8px;margin:12px 0 0 48px;align-items:center}label{display:flex;align-items:center;border:1px solid #b9c1c3;border-radius:4px;height:32px;overflow:hidden}label span{padding:0 10px;color:#4b5254;background:#f3f5f5;align-self:stretch;line-height:30px;font:400 12px/30px var(--code),monospace;border-right:1px solid #dfe3e4}input{width:92px;padding:0 10px;height:100%;font:400 13px/20px var(--code),monospace}label:focus-within{border-color:#1f5f9e}form button{height:32px;padding:0 14px;border-radius:4px;background:#1f2528;color:#fff;font-weight:500}form button:hover{background:#3a4245}
pre{margin:12px 0 0 48px;font:400 13px/20px var(--code),monospace;white-space:pre-wrap;overflow-wrap:anywhere}pre b{color:#2e6b20;font-weight:600;margin-right:8px}pre .no{color:#b0261f}
</style>
