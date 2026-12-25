<script setup>
// Three things, one line each, with small pictures of the app itself (news-pics.mjs takes them). The same three lines stand in the message of Kural 1.3.
import { computed } from "vue"; import { S } from "../../core/store.js"; import { mode } from "../../core/actions.js"; import { NEWS } from "../start/news.js";
import a1 from "../start/news/chat-dark.webp"; import a2 from "../start/news/chat-light.webp"; import b1 from "../start/news/repos-dark.webp"; import b2 from "../start/news/repos-light.webp"; import c1 from "../start/news/board-dark.webp"; import c2 from "../start/news/board-light.webp";
const pics = computed(() => (S.look.mode, mode() === "dark" ? [a1, b1, c1] : [a2, b2, c2]));
</script>
<template><div class="wn"><h1>What’s new in 2.0</h1><div class="g"><figure v-for="(t, i) in NEWS" :key="i"><img :src="pics[i]" width="560" height="350" alt="" /><figcaption>{{ t }}</figcaption></figure></div></div></template>
<style scoped>
.wn{width:min(880px,calc(100vw - 96px))}.g{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:24px;margin-top:20px}figure{display:grid;gap:12px;align-content:start}img{width:100%;height:auto;display:block;border-radius:4px;outline:1px solid var(--line)}figcaption{color:var(--t2);text-wrap:balance}
@media(max-width:860px){.wn{width:min(520px,calc(100vw - 96px))}.g{grid-template-columns:1fr;gap:16px}figure{grid-template-columns:240px 1fr;gap:16px;align-items:center}}
</style>
