<script setup>
// A piece of code in an answer, with Copy, and Run when it is a command: it goes into the terminal at the bottom of Code. Owner: chat
import { computed, ref } from "vue"; import { S } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { runnable } from "../../core/runnable.js";
const p = defineProps({ code: String, lang: String, live: Boolean /* it is still being written: half a command never runs */ }), said = ref(false); let t;
const NAME = { py: "Python", python: "Python", js: "JavaScript", ts: "TypeScript", vue: "Vue", bash: "Terminal", sh: "Terminal", zsh: "Terminal", shell: "Terminal", console: "Terminal", yaml: "YAML", yml: "YAML", json: "JSON", nginx: "nginx", dockerfile: "Dockerfile", html: "HTML", css: "CSS", sql: "SQL", cpp: "C++" };
const KW = /^(from|import|class|def|return|if|not|raise|with|assert|is|const|let|export|async|await|new|elif|else|for|in|function|while|try|except|default|and|or|FROM|COPY|RUN|AS|SELECT|WHERE)$/, SH = /^(bash|sh)$/;
const hl = (s) => { const c = s.match(SH.test(p.lang) || /^(py|python|yaml|yml|dockerfile|nginx)$/.test(p.lang) ? /(^|\s)#.*$/ : /(^|\s)\/\/.*$/), a = c ? s.slice(0, c.index) : s, out = a.split(/("[^"]*"|'[^']*'|\b\d[\d_.]*\b|[A-Za-z_]\w*)/).filter(Boolean).map((x) => [/^["']/.test(x) ? "sr" : /^\d/.test(x) ? "nm" : !SH.test(p.lang) && KW.test(x) ? "kw" : "", x]); return c ? [...out, ["cm", c[0]]] : out; };
const lines = computed(() => p.code.split("\n").map(hl));
async function copy() {
  let ok = false; try { await navigator.clipboard.writeText(p.code); ok = true; } catch { const e = Object.assign(document.createElement("textarea"), { value: p.code, style: "position:fixed;opacity:0" }), was = document.activeElement; document.body.append(e); e.select(); try { ok = document.execCommand("copy"); } catch {} e.remove(); was?.focus?.(); }
  said.value = ok ? "Copied" : "Not allowed here"; clearTimeout(t); t = setTimeout(() => (said.value = false), 1600);
}
const cmd = computed(() => (p.live || !S.projectId ? "" : runnable(p.code, p.lang))), going = ref(false);
async function run() {
  if (going.value) return; going.value = true; const r = await A.act("code.run", { project: S.projectId, cmd: cmd.value }); going.value = false;
  if (!r.ok) A.toast(r.t || "Kural can’t run this. Copy it."); else { S.quick = null; if (r.wait) A.toast("This reaches another machine. Press Enter in the terminal to run it."); }
}
</script>
<template>
  <figure class="cb"><figcaption><span class="t12 s2">{{ NAME[lang] || (cmd && "Terminal") || lang || "Text" }}</span><button v-if="cmd" class="btn q" title="Run in the terminal" :disabled="going" @click="run">Run</button><button class="btn q" aria-live="polite" @click="copy">{{ said || "Copy" }}</button></figcaption>
    <pre class="mono scroll" tabindex="0"><div v-for="(l, i) in lines" :key="i"><span v-for="([k, s], j) in l" :key="j" :class="k">{{ s }}</span><br v-if="!l.length" /></div></pre></figure>
</template>
<style scoped>
.cb{background:var(--fill);border-radius:6px;min-width:0;margin:4px 0}figcaption{display:flex;align-items:center;gap:4px;padding:4px 4px 0 12px}figcaption>span{margin-inline-end:auto}figcaption .btn{height:24px;font-size:12px}
pre.mono{font-size:13px;line-height:20px;padding:2px 12px 12px;overflow-x:auto;font-variant-ligatures:none;border-radius:6px}
</style>
