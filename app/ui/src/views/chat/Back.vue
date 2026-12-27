<script setup>
// The question before Kural goes back to a point, or forks from it, when files changed after it.
import { many } from "../../core/words.js";
defineProps({ back: Object /* {files, commit, t, how, fork} */ }); const emit = defineEmits(["go", "leave"]);
</script>
<template>
  <div class="asks bk2" role="alert" @keydown.esc.stop.prevent="emit('leave')">
    <template v-if="back.t"><div>{{ back.t }}</div><div class="do"><button class="btn" @click="emit('go', back.how, true)">Undo anyway</button><button class="btn q" @click="emit('leave')">Cancel</button></div></template>
    <template v-else-if="back.commit && !back.files.length"><div>{{ back.commit }}</div><div class="do"><button class="btn" @click="emit('go', 'keep')">Go back</button><button class="btn q" @click="emit('leave')">Cancel</button></div></template>
    <template v-else><div v-if="back.commit">{{ back.commit }}</div><div>{{ many(back.files.length, "file") }} changed after this.</div><div class="do"><button class="btn" @click="emit('go', 'undo')">Undo the {{ back.files.length > 1 ? `${back.files.length} files` : "file" }}</button><button class="btn" @click="emit('go', 'keep')">Keep the {{ back.files.length > 1 ? "files" : "file" }}</button><button class="btn q" @click="emit('leave')">Cancel</button></div></template>
  </div>
</template>
<style scoped>.asks{font-size:14px;line-height:22px;min-width:0;align-self:stretch;margin-top:8px}.asks>*{min-width:0}.asks::before{top:4px}</style>
