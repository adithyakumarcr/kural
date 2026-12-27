<script setup>
// The chat beside the code: the same chat as in the Chat form, narrow. Its name (menu), New chat, the other chats, more, close. Owner: code-edit
import { ref, computed, watch } from "vue";
import { S, chat, didOf } from "../../core/store.js"; import * as A from "../../core/actions.js";
import Menu from "../../kit/Menu.vue"; import { Ic } from "../../parts/index.js"; import Stream from "../chat/Stream.vue"; import Rename from "../chat/Rename.vue"; import Composer from "../../core/Composer.vue";
import { Act } from "./ci.js"; import { kb } from "./util.js";
const emit = defineEmits(["close", "menu"]), naming = ref(false), c = computed(() => (chat.value?.project === S.projectId ? chat.value : null)), up = computed(() => (c.value?.parent ? S.chats.find((x) => x.id === c.value.parent) : null));
const title = computed(() => [{ t: "Rename", run: () => (naming.value = true) }, { t: c.value.pinned ? "Unpin" : "Pin", run: () => A.pinChat(c.value.id) }, ...((S.chatFolders[S.projectId] || []).length ? ["-", { cap: "Move to" }, ...S.chatFolders[S.projectId].map((f) => ({ t: f, on: c.value.folder === f, run: () => A.moveChat(c.value.id, c.value.folder === f ? "" : f) }))] : []), "-", { t: "Project page", run: () => A.go("project") }, { t: "Delete", danger: true, run: () => A.deleteChat(c.value.id) }]);
const more = (e) => emit("menu", e, [{ t: "Open in Chat", k: kb("mod E"), do: () => A.go("chat") }, { t: "Show Preview", do: () => A.show("preview") }, { t: "Review Changes", off: !c.value || !didOf(c.value).length, do: () => A.review(c.value.id) }], "More for this chat");
const fresh = () => { S.menu = null; A.newChat(); S.line.typed = ""; S.line.focus = Math.random(); };
watch(() => S.chatId, () => (naming.value = false));
</script>
<template>
  <header class="hd2"><button v-if="up" class="btn q pa" :title="'Back to ' + up.title" @click="A.openChat(up.id, 'code')"><span class="ell">{{ up.title }}</span></button><Rename v-if="naming" :value="c.title" label="Name of the chat" class="rn" @done="(v) => { if (v) A.renameChat(c.id, v); naming = false; }" />
    <Menu v-else-if="c && !up" name="side-chat" title="Chat" cls="btn q nm" :items="title"><span class="ell">{{ c.title }}</span><Ic n="chevron" :s="12" /></Menu><span v-else class="ell pt">{{ up ? "/ " + (c.part || c.title) : "" }}</span><span class="sp" />
    <span class="acs"><Act n="add" t="New chat" @click="fresh" /><Act n="history" t="Chats" @click="A.quick('', 'chats')" /><Act n="more" t="More" aria-haspopup="menu" @click="more" /><Act n="close" t="Hide the chat" @click="emit('close')" /></span></header>
  <Stream v-if="c" :c="c" slim /><span v-else class="sp" />
  <Composer place="side" />
</template>
<style scoped>
.hd2{height:35px;flex:none;display:flex;align-items:center;gap:2px;padding:0 8px 0 8px}.hd2 :deep(.nm){color:var(--t1);font-weight:500;height:26px}.pa{height:26px;min-width:0;flex:0 1 auto}.pt{font-weight:500}.rn{flex:1;min-width:0}.hd2 .acs{gap:2px}
</style>
