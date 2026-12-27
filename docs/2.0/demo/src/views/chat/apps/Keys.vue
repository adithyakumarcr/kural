<script setup>
// The keyboard on the screen of a tablet or phone. num = only digits
import { ref, computed } from "vue"; const p = defineProps({ num: Boolean, phone: Boolean, de: Boolean }), emit = defineEmits(["key", "hide"]), up = ref(false);
const rows = computed(() => (p.num ? ["123", "456", "789", "<0>"] : [p.de ? "qwertzuiopü" : "qwertyuiop", p.de ? "asdfghjklöä" : "asdfghjkl", "^" + (p.de ? "yxcvbnm" : "zxcvbnm") + "<", "_ >"]).map((r) => [...r])), T = { "<": "Delete", ">": "Done", "^": "Shift", " ": "Space", _: "" };
function hit(k) { if (k === "^") up.value = !up.value; else if (k === ">") emit("hide"); else if (k !== "_") { emit("key", k === "<" ? "back" : up.value ? k.toUpperCase() : k); up.value = false; } }
</script>
<template>
  <div class="kb" :class="{ num, phone }" aria-label="Keyboard" @pointerdown.prevent><div v-for="(r, i) in rows" :key="i" class="kr"><button v-for="k in r" :key="k" type="button" tabindex="-1" :class="{ f: /[<>^]/.test(k), sp: k === ' ', no: k === '_', on: k === '^' && up }" :disabled="k === '_'" :aria-label="T[k] || k" @click="hit(k)">
        <svg v-if="k === '<'" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5h12v14H8l-6-7zM11 9l6 6M17 9l-6 6" /></svg><svg v-else-if="k === '^'" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4l8 9h-4v6H8v-6H4z" /></svg><template v-else>{{ k === ">" ? "Done" : k === " " ? "" : up ? k.toUpperCase() : k }}</template></button></div></div>
</template>
<style scoped>
.kb{flex:none;background:#d3d7da;padding:10px 8px 14px;display:grid;gap:10px;color:#1b1f22;font:400 24px/1 "IBM Plex Sans",system-ui,sans-serif;animation:kb .22s cubic-bezier(.2,0,0,1)}@keyframes kb{from{transform:translateY(100%)}}
.kr{display:flex;gap:8px;justify-content:center}button{flex:1;max-width:68px;height:62px;border-radius:7px;background:#fff;display:grid;place-items:center;text-align:center}button:active{background:#e9ecee}.f{background:#b3bac0;font-size:18px;max-width:96px}.on{background:#fff}.sp{max-width:none;flex:7}.no{visibility:hidden;max-width:96px}svg{fill:none;stroke:currentColor;stroke-width:1.7}
.num .kr>button{max-width:180px}.phone{padding:8px 4px 20px;gap:9px}.phone .kr{gap:5px}.phone button{height:44px;font-size:21px}.phone .f{font-size:15px}
</style>
