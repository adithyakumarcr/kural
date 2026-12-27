<script setup>
// He pressed Undo, but somebody changed one of these lines after Kural; or Redo, and lines of his would go. Nothing is written yet
import { V, plural, undo, redo } from "./state.js";
defineProps({ c: Object });
</script>
<template>
  <div class="asks ua" role="alert"><div>{{ V.ask.t }}<template v-if="V.ask.more"> The same in {{ plural(V.ask.more, "more file") }}.</template></div><div class="do"><button v-if="V.ask.redo" class="btn" title="Undo brings them back" @click="redo(c, V.ask.redo, true)">Redo anyway</button><button v-else class="btn" title="The changed lines stay as they are" @click="undo(c, V.ask.path, true)">Undo the rest</button><button class="btn q" @click="V.ask = null">Cancel</button></div></div>
</template>
<style scoped>.ua{margin:8px 16px 12px}</style>
