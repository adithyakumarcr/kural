<script setup>
// One chat in the list: its title, and a mark only when it works (a slash that leans), needs him (amber) or is finished and he has not
// looked (it stands up). Time and menu wait for the mouse or the keyboard.
import { computed, ref, nextTick } from "vue"; import { S, when, stateOf, wordOf } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { Ic } from "../../parts/index.js"; import ChatMenu from "./ChatMenu.vue"; import Rename from "./Rename.vue"; import { carried } from "./carried.js"; import { called, colorOf } from "../../core/roles.js";
const p = defineProps({ c: Object, deep: Boolean, far: Object /* {p, k}: a chat of another project, whose name stands behind it */ }), emit = defineEmits(["visit"]), naming = ref(false), root = ref(null), menu = computed(() => (p.far ? "far" : "row") + p.c.id);
const draft = computed(() => { if (p.far) return false; const d = S.open[p.c.id]?.draft; return p.c.id !== S.chatId && (d ? d.text?.trim() || d.chips?.length : p.c.wrote); });
const mark = computed(() => ({ run: ["run", "Working"], ask: ["ask", "Needs you"], bad: ["bad", / is not /.test(p.c.sub) ? p.c.sub : "Stopped by itself"], done: ["new", "Finished, not opened yet"] })[stateOf(p.c)]);
const named = async (v) => { if (v) A.rename(p.c.id, v); naming.value = false; await nextTick(); root.value?.querySelector("button")?.focus(); };
const key = (e) => { if (e.key === "F2") { e.preventDefault(); naming.value = true; } else if (e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey)) { e.preventDefault(); S.menu = menu.value; } };
</script>
<template>
  <div ref="root" class="row act cr" :class="{ on: c.id === S.chatId, deep, open: S.menu === menu }" :draggable="!naming && !far" @dragstart="$event.dataTransfer.setData('text/kural-chat', c.id); carried.id = c.id" @dragend="carried.id = ''" @contextmenu.prevent="S.menu = menu"><Rename v-if="naming" :value="c.title" label="Name of the chat" @done="named" />
    <template v-else><button class="grow ell n" :title="called(c) + (far ? `, ${far.p.name}: ${wordOf(far)}` : '') + (c.role && called(c) !== c.role.name ? `\nRole ${c.role.name}` : '')" :aria-current="c.id === S.chatId ? 'true' : undefined" @click="far ? emit('visit') : (A.openChat(c.id, 'chat'), S.focusBox++)" @dblclick="far || (naming = true)" @keydown="key">{{ called(c) }}</button>
      <span class="end"><span v-if="far" class="ell pn">{{ far.p.name }}</span><span v-if="draft" class="t12 rest">Draft</span><span v-if="c.role" class="rest slot"><Ic :n="c.role.sign" :s="12" :style="{ color: colorOf(c.role.color) }" /></span><span v-if="mark" class="rest slot"><i class="slash" :class="mark[0]" role="img" :title="mark[1]" :aria-label="mark[1]" /></span><span class="hid"><span v-if="c.at" class="t12">{{ when(c.at) }}</span><ChatMenu :c="c" :name="menu" title="More" right cls="ib sm" @rename="naming = true"><Ic n="more" /></ChatMenu></span></span></template></div>
</template>
<style scoped>
.cr{padding-right:4px;position:relative}.n{text-align:left;align-self:stretch}.n::after{content:"";position:absolute;inset:0;border-radius:6px}.n:focus-visible{outline:none}.n:focus-visible::after{outline:2px solid var(--accent-focus);outline-offset:-2px}.deep{padding-left:20px}.cr :deep(.sm){width:20px;height:20px;border-radius:4px;margin-right:-2px}.t12{white-space:nowrap;color:var(--t2)}
.end{position:relative;z-index:1;pointer-events:none}.end>.hid{pointer-events:auto}.slot{width:16px;display:grid;place-items:center}.pn{font-size:12px;color:var(--t3);max-width:110px}
.hid{display:flex;align-items:center;gap:4px}.cr:not(:hover,:focus-within,.open) .hid{position:absolute;right:0;top:0;pointer-events:none}.cr:is(:hover,:focus-within,.open) .rest{display:none}.cr.open .hid{opacity:1}.cr.open .end{z-index:2}
</style>
