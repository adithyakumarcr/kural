// The limits of the AI of the chat he is in, in words, for the bar at the foot: beside the editor the page draws them (views/chat/Foot.vue), without the chat the editor's bar does (frame/bar.js).
import { computed } from "vue"; import { chat } from "./store.js"; import { aiOf, limitsOf, windows } from "./ais.js"; import { resets } from "./words.js";
const all = computed(() => windows(limitsOf(aiOf(chat.value?.model))).map(([t, u]) => [t.toLowerCase(), u])), big = (t) => t && t[0].toUpperCase() + t.slice(1);
export const words = computed(() => big(all.value.map(([t, u]) => `${t} ${Math.round(u.used)} %`).join(", ")));
export const tip = computed(() => all.value.filter(([, u]) => u.resets).map(([t, u]) => `${big(t)}: free again ${resets(u.resets)}`).join("\n") || "AI settings");
