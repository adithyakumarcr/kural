<script setup>
// Bringing over what Kural 1.3 left on this computer: what is there, four switches, one button. 1.3's own data is only read,
// and the page says so. How far it is comes with state.import.
import { computed, nextTick, reactive, ref, watch } from "vue"; import { S } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { Sw } from "../../parts/index.js";
const res = ref(null), found = ref(null), look = async () => { const r = await A.act("import.look"); found.value = r.ok === false ? { have: false, failed: r.t || "Kural 1.3’s data couldn’t be read." } : r; };
look();
const many = (n, one, more) => (n === 1 ? one : more.replace("#", n)), join = (l) => (l.length > 3 ? `${l.slice(0, 3).join(", ")} and ${l.length - 3} more` : l.join(", "));
// what is there but can't be read is said: "0 settings" would be wrong
const ofEditor = (f, no) => { const bad = [no.settings && "settings", no.keys && "keyboard shortcuts"].filter(Boolean).join(" and "), good = [!no.settings && many(f.settings, "1 setting", "# settings"), !no.keys && many(f.keys, "1 keyboard shortcut", "# keyboard shortcuts")].filter(Boolean).join(" and "); return [good && `${good} of the editor. What you set here stays.`, bad && `The ${bad} are there but can’t be read.`].filter(Boolean).join(" "); };
const rows = computed(() => { const f = found.value; if (!f?.have) return []; return [
  { id: "chats", t: "Chats", n: f.chats, s: f.unread?.chats && !f.chats ? "They are there but can’t be read" : `${many(f.chats, "1 chat", "# chats")} from ${many(f.folders.length, "1 folder", "# folders")}: ${join(f.folders.map((x) => x.name))}${f.unread?.chats ? ". More are there but can’t be read" : ""}` },
  { id: "settings", t: "Settings and shortcuts", n: f.settings + f.keys, s: ofEditor(f, f.unread || {}) },
  { id: "extensions", t: "Extensions", n: f.extensions.length, s: f.unread?.extensions ? "Their list is there but can’t be read" : many(f.extensions.length, "1 extension", "# extensions") + (f.extensions.length ? `: ${join(f.extensions)}` : "") },
  { id: "devices", t: "Computers", n: f.devices.length, s: f.devices.length ? `${join(f.devices)}. Each wants its password once more.` : f.unread?.database ? "Kural 1.3’s database, where they stand, can’t be read" : "No computers" },
]; });
const off = reactive({}), picked = computed(() => rows.value.filter((r) => r.n && !off[r.id]).map((r) => r.id));
const run = computed(() => S.import?.state === "run"), over = computed(() => (S.import?.state === "done" ? S.import : null)), starting = ref(false);
const WHAT = { chats: "Chats", settings: "Settings", extensions: "Extensions", devices: "Computers" };
const came = computed(() => { const d = over.value?.done; if (!d) return []; return [d.chats && many(d.chats, "1 chat", "# chats"), d.settings && many(d.settings, "1 setting or shortcut", "# settings and shortcuts"), d.extensions && many(d.extensions, "1 extension", "# extensions"), d.devices && many(d.devices, "1 computer", "# computers")].filter(Boolean); });
async function bring() { starting.value = true; await A.act("import.run", { what: picked.value }); starting.value = false; }
watch(() => S.import?.state, (s) => { if (s !== "done") return; look(); nextTick(() => (document.activeElement || document.body) === document.body && res.value?.focus()); });      // the button was off meanwhile: the keyboard stands on what came
const fresh = computed(() => { const f = found.value?.fresh || {}; return [f.chats && many(f.chats, "1 chat", "# chats"), f.settings && "settings", f.extensions && many(f.extensions, "1 extension", "# extensions"), f.devices && "computers"].filter(Boolean).join(", "); });
const when = computed(() => (found.value?.done ? new Date(found.value.done).toLocaleDateString("en-GB", { day: "numeric", month: "long" }) : ""));
</script>
<template>
  <section class="grp">
    <p v-if="!found" class="s3" role="status">Looking…</p>
    <p v-else-if="!found.have" class="s2">{{ found.failed || "There is nothing from Kural 1.3 on this computer." }}</p>
    <template v-else>
      <p class="s2 lead">Found on this computer{{ found.version ? `, from Kural ${found.version}` : "" }}. It is copied here, and nothing in Kural 1.3 is changed.</p>
      <div v-for="r in rows" :key="r.id" class="set"><span>{{ r.t }}<small>{{ r.s }}</small></span><Sw :model-value="!!r.n && !off[r.id]" :label="r.t" :disabled="!r.n || run" @update:model-value="off[r.id] = !$event" /></div>
      <div class="go"><button class="btn p" :disabled="run || starting || !picked.length" @click="bring">{{ run ? "Bringing over…" : "Bring over" }}</button>
        <span v-if="when && !run" class="s3">Last brought over on {{ when }}. {{ fresh ? `Not here yet: ${fresh}.` : "Nothing new since then." }}{{ found.lost ? ` ${many(found.lost, "1 chat", "# chats")} couldn’t be brought over.` : "" }}</span></div>
      <div v-if="run" class="prog" role="status"><span class="s3">{{ WHAT[S.import.what] || "Starting" }}<template v-if="S.import.of">, {{ S.import.n }} of {{ S.import.of }}</template></span><span class="meter"><i :style="{ width: (S.import.of ? (100 * S.import.n) / S.import.of : 0) + '%' }" /></span></div>
    </template>
    <p v-if="S.import?.state === 'bad'" class="bad" role="alert">It stopped: {{ S.import.t }} Nothing in Kural 1.3 was changed.</p>
    <div v-if="over" ref="res" class="res" role="status" tabindex="-1">
      <h2 class="h2">{{ came.length ? "Came along" : over.left.length ? "Nothing new came along" : "Nothing new to bring over" }}</h2>
      <ul v-if="came.length"><li v-for="c in came" :key="c">{{ c }}</li></ul>
      <template v-if="over.left.length"><h2 class="h2">For you</h2><ul><li v-for="t in over.left" :key="t">{{ t }}</li></ul></template>
      <p class="s3">Nothing in Kural 1.3 was changed.<template v-if="over.done.chats"> Projects that are new here are closed: you find them under Closed.</template></p>
    </div>
  </section>
</template>
<style scoped>
.lead{margin:0 0 4px}.set small{overflow-wrap:anywhere}.set :deep(.sw:disabled){opacity:.4}
.go{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:16px}
.prog{display:grid;gap:6px;margin-top:16px}.prog .meter{width:100%}
.res{margin-top:24px;outline:none}.res .h2{margin:16px 0 4px}.res li{overflow-wrap:anywhere}.res ul{margin:0;padding-left:18px;display:grid;gap:4px}.res p{margin:16px 0 0}
</style>
