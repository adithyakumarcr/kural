<script setup>
// He pressed Undo, but somebody changed one of these lines after Kural. Also for the bar in the editor: <UndoAsk :path="p" />
import { computed } from "vue"; import { S } from "../../core/store.js"; import * as A from "../../core/actions.js";
const p = defineProps({ path: String }), emit = defineEmits(["done"]), q = computed(() => S.rev.ask[p.path]);
const text = computed(() => { const l = q.value?.lines || []; return !l.length ? "You wrote in this new file too." : `${q.value.by ? `“${q.value.by}”` : "You"} changed ${l.length > 1 ? `lines ${l.slice(0, -1).join(", ")} and ${l.at(-1)}` : `line ${l[0]}`} after Kural.`; });
function go(how) { const w = q.value; w.whole ? A.undoFile(p.path, how, S.projectId, S.chats.find((x) => x.id === w.chat)) : A.undo(p.path, how); emit("done"); }
</script>
<template>
  <div v-if="q" class="asks ua" role="alert"><div>{{ text }}</div><div class="do"><button v-if="!q.isNew" class="btn" @click="go('rest')">Undo the rest</button><button class="btn" @click="go('all')">{{ q.isNew ? "Delete the file" : "Undo all" }}</button><button class="btn q" @click="delete S.rev.ask[path]">Cancel</button></div></div>
</template>
<style scoped>.ua{margin:8px 16px 12px}</style>
