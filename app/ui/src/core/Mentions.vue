<script setup>
// The names in a text. layer: lies under a textarea and only tints them, the textarea draws the letters. Else a sent message:
// a name opens its file or chat.
import { computed } from "vue"; import { parts, written } from "./mentions.js"; import { where } from "./mentionBox.js"; import { S } from "./store.js"; import { openFile, openChat, toast, mayHold } from "./actions.js"; import { toRules } from "./rules.js";
const p = defineProps({ t: { type: String, default: "" }, chips: { type: Array, default: () => [] }, layer: Boolean });
const l = computed(() => parts(p.t, p.chips));
function open(c) {
  if (c.k === "skill") return; if (c.k === "shortcut") return void (S.dialog = { name: "chip", c: { ...c, t: written(c) } });
  if (c.k === "chat") return S.chats[c.chat] ? openChat(c.chat) : toast("That chat is not there any more.");
  if (c.k === "rule") return toRules();
  if (mayHold(c.path)) return void (S.dialog = { name: "chip", c, secret: true });
  openFile(c.path);
}
</script>
<template>
  <div v-if="layer" class="under-at" aria-hidden="true"><template v-for="(x, i) in l" :key="i"><span v-if="x.chip" class="at" :data-at="where(x.chip)" :data-short="x.chip.k === 'shortcut' ? x.chip.t : null">{{ x.t }}</span><template v-else>{{ x.t }}</template></template>&#8203;</div>
  <template v-else><template v-for="(x, i) in l" :key="i"><button v-if="x.chip" type="button" class="at go" :title="where(x.chip)" @click="open(x.chip)">{{ x.t }}</button><template v-else>{{ x.t }}</template></template></template>
</template>
<style scoped>
.at{border-radius:4px;background:color-mix(in srgb,var(--acc) 26%,transparent);box-shadow:0 0 0 1px color-mix(in srgb,var(--acc) 26%,transparent);box-decoration-break:clone;-webkit-box-decoration-break:clone}
/* each line from its own side, as the letters over it (Arabic from the right) */.under-at{unicode-bidi:plaintext;position:absolute;inset:0;overflow:hidden;white-space:pre-wrap;overflow-wrap:break-word;color:transparent;pointer-events:none;user-select:none}
.go{display:inline;font:inherit;color:inherit;padding:0;text-align:left;white-space:pre-wrap;overflow-wrap:anywhere;cursor:pointer}.go:hover{background:color-mix(in srgb,var(--acc) 42%,transparent)}
</style>
