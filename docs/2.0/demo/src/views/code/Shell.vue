<script setup>
// One terminal: what was said, and the prompt. A half typed command lives in t.draft, so it survives a change of the page. Owner: code-side
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from "vue";
import { S, files, base, chat } from "../../core/store.js"; import * as A from "../../core/actions.js";
import { runIn, interrupt, killTerm, openShell, keyboard, againDevice, failed, askFix, outOf, nameOf, holds } from "../../core/terminals.js";
import { complete } from "./complete.js"; import { copy } from "./util.js"; import { Co } from "./ci.js";
const p = defineProps({ t: Object, on: Boolean }), emit = defineEmits(["menu", "pick", "closed", "add"]), pid = S.projectId, box = ref(null), inp = ref(null), ask = ref([]), h = ref(-1), keep = ref(""), rs = ref(null), hot = ref(false);
const dev = computed(() => S.devices.find((d) => d.id === p.t.dev)), moves = computed(() => !!dev.value?.machine), sign = computed(() => (p.t.ai ? ">" : p.t.dev ? "$" : { mac: "%", win: ">" }[S.os] || "$")), loc = computed(() => ({ mac: "%", win: ">" })[S.os] || "$"), who = (cwd, d) => { const x = d && S.devices.find((y) => y.id === d); return d ? `${x?.user || "pi"}@${d}:~${cwd ? "/" + cwd : ""}` : cwd || "~"; };
// ---------- D8: on a machine a line that Kural wrote, or one that starts or deletes something, goes out only when he holds Enter for 1.5 seconds
const full = ref(0), asked = ref(""), heavy = computed(() => moves.value && !quiet.value && holds(p.t)); let raf = 0; const drop = () => { cancelAnimationFrame(raf); raf = 0; full.value = 0; };
function hold(e) { asked.value = p.t.draft; low = true; if (e.repeat || raf) return; const t0 = performance.now(), what = p.t.draft, run = () => { if (p.t.draft !== what) return drop(); full.value = Math.min(1, (performance.now() - t0) / (1500 * Math.max(0.2, A.FAST.v))); if (full.value < 1) return (raf = requestAnimationFrame(run)); drop(); asked.value = ""; enter(); }; raf = requestAnimationFrame(run); }
const letGo = (e) => { if (e.key === "Enter") drop(); }; watch(() => p.t.draft, (v) => { if (asked.value && v !== asked.value) asked.value = ""; }); addEventListener("blur", drop); onUnmounted(() => { drop(); removeEventListener("blur", drop); });
const quiet = computed(() => p.t.busy || p.t.run || /connecting|away|lost/.test(p.t.state)), hist = computed(() => (p.t.dev ? p.t.hist : (S.code[pid].hist ||= [])));
// ---------- file names and addresses in the output are links
const LINK = /(https?:\/\/localhost[^\s]*)|([\w@.\-/]*[\w\-]\.[A-Za-z]\w{0,9})(?:, line (\d+)|:(\d+))?/g, names = computed(() => { const m = new Map(); for (const f of Object.keys(files.value)) { const b = base(f); m.has(b) ? m.get(b).push(f) : m.set(b, [f]); } return m; });
function where(name, cwd) { const f = files.value, a = [cwd ? cwd + "/" + name : name, (cwd || "").split("/")[0] + "/" + name, name].find((x) => f[x]); if (a) return a; const l = (names.value.get(base(name)) || []).filter((x) => x.endsWith("/" + name)); return l.length === 1 ? l[0] : ""; }
const shown = computed(() => {
  const all = p.t.lines, cut = Math.max(0, all.length - 600), out = []; let cwd = "", d = "";
  all.forEach((l, i) => { if (l.c === "cmd") { cwd = l.cwd ?? ""; d = l.dev; if (i >= cut) out.push({ i, l, cmd: true }); return; } if (i < cut) return; const s = String(l.s ?? ""), parts = []; let at = 0, m; LINK.lastIndex = 0; if (s.length < 400 && !d) while ((m = LINK.exec(s))) { const f = m[1] ? "" : where(m[2], cwd); if (!m[1] && !f) continue; if (m.index > at) parts.push({ t: s.slice(at, m.index) }); parts.push({ t: m[0], p: f, url: m[1], line: +(m[3] || m[4]) || 0 }); at = m.index + m[0].length; } if (at < s.length || !s) parts.push({ t: s.slice(at) }); out.push({ i, l, parts }); });
  return out;
});
function link(x) { if (!x.url) return A.openFile(x.p, x.line); const app = A.apps().find((a) => a.port === +x.url.match(/:(\d+)/)?.[1]); if (app && chat.value) A.setPage?.(chat.value, app); A.show("preview"); }
// red as the real programs print it: a failed test, a refused push. Other errors stay calm, the red dot in front of the command is enough
const RED = /^(FAILED|FAIL |ERROR|E   | ! \[|CONFLICT|\d+ (failed|error))/;
// ---------- scrolling and the cursor
let low = true; const down = () => nextTick(() => { const b = box.value; if (b && low) b.scrollTop = b.scrollHeight; }), scrolled = (e) => (low = e.target.scrollHeight - e.target.scrollTop - e.target.clientHeight < 40);
watch(() => [p.t.lines.length, p.t.lines.at?.(-1)?.code, p.t.state, p.t.paste, p.t.prep, ask.value.length, asked.value, quiet.value], down); onMounted(() => { down(); grow(); }); let ro; onMounted(() => { ro = new ResizeObserver(down); ro.observe(box.value); }); onUnmounted(() => { ro.disconnect(); if (keyboard.fn === keys) keyboard.fn = null; });
const grow = () => nextTick(() => { const b = inp.value; if (!b) return; b.style.height = "18px"; b.style.height = Math.max(18, b.scrollHeight) + "px"; }); watch(() => p.t.draft, grow);
const focus = () => nextTick(() => inp.value?.focus({ preventScroll: true })), end = () => nextTick(() => inp.value?.setSelectionRange(1e6, 1e6)); function click() { if (!getSelection().toString()) focus(); }
// ---------- Enter. On something that moves, one Enter starts one line
async function enter() {
  const t = p.t, all = t.draft.replace(/\n+$/, "").split("\n"), l = moves.value ? all.splice(0, 1) : all.splice(0); t.draft = all.join("\n"); h.value = -1; ask.value = []; low = true; const mine = document.activeElement === inp.value;
  for (const s of l) { const w = s.trim(); if (w && hist.value[hist.value.length - 1] !== w) hist.value.push(w); if (w) A.tick("terminal"); const r = await runIn(t, s, pid); if (t.gone) return emit("closed"); if (r?.code === 130) break; } if (mine && p.on && document.activeElement === document.body) focus();
}
function tab() { const r = complete(p.t); if (r) { p.t.draft = r.text; ask.value = r.list; end(); } }
const take = (a) => { p.t.draft = a.startsWith(p.t.draft) ? a : p.t.draft.replace(/[^\s/]*$/, "") + a; ask.value = []; focus(); end(); };
const found = computed(() => { if (!rs.value?.q) return ""; const l = hist.value.filter((x) => x.includes(rs.value.q)).reverse(); return l[Math.min(rs.value.n, l.length - 1)] || ""; });
function keys(e) {   // Ctrl and a letter: the shell has it, not Kural
  const t = p.t, k = e.key.toLowerCase(), b = inp.value; if (S.os === "mac" && e.metaKey && k === "k") { clear(); return true; } if (!e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || !/^[acdeklruw]$/.test(k)) return false; const at = b.selectionStart, v = t.draft;
  if (k === "c") { if (getSelection().toString() || b.selectionEnd > at) return false; rs.value = null; interrupt(t, pid); h.value = -1; ask.value = []; return true; }
  if (k === "l") { clear(); return true; } if (quiet.value) return k !== "w"; if (k === "r") { if (rs.value) rs.value.n++; else rs.value = { q: "", n: 0 }; return true; }
  if (k === "e") b.setSelectionRange(1e6, 1e6); else if (k === "a") b.setSelectionRange(0, 0); else if (k === "u") { t.draft = v.slice(at); nextTick(() => b.setSelectionRange(0, 0)); } else if (k === "k") { t.draft = v.slice(0, at); } else if (k === "w") { const n = v.slice(0, at).replace(/\S*\s*$/, ""); t.draft = n + v.slice(at); nextTick(() => b.setSelectionRange(n.length, n.length)); } else if (k === "d" && !v) { t.dev || t.ai ? runIn(t, "exit", pid).then(() => t.gone && emit("closed")) : (killTerm(t.id, pid), emit("closed")); } return true;
}
function key(e) {
  const t = p.t, l = hist.value, k = e.key; if (e.isComposing) return; if (quiet.value) { if (k.length === 1 || /^(Enter|Tab|Backspace)$/.test(k)) if (!e.ctrlKey && !e.metaKey) e.preventDefault(); return; }
  if (rs.value) { if (k === "Enter" || k === "Tab" || k === "ArrowRight") { e.preventDefault(); const w = found.value; rs.value = null; if (w) t.draft = w; if (k === "Enter" && w && !moves.value) enter(); else end(); } else if (k === "Escape") { e.preventDefault(); e.stopPropagation(); rs.value = null; } else if (k === "Backspace") { e.preventDefault(); rs.value.q = rs.value.q.slice(0, -1); rs.value.n = 0; } else if (k.length === 1 && !e.ctrlKey && !e.metaKey) { e.preventDefault(); rs.value.q += k; rs.value.n = 0; } return; }
  const one = !t.draft.includes("\n"); if (k === "Enter" && !e.shiftKey) { e.preventDefault(); if (heavy.value) hold(e); else if (!e.repeat) enter(); } else if (k === "Tab" && !e.shiftKey && t.draft) { e.preventDefault(); tab(); }
  else if (k === "ArrowUp" && one && l.length) { e.preventDefault(); if (h.value < 0) { keep.value = t.draft; h.value = l.length; } h.value = Math.max(0, h.value - 1); t.draft = l[h.value]; end(); }
  else if (k === "ArrowDown" && one && h.value >= 0) { e.preventDefault(); h.value++; if (h.value >= l.length) { h.value = -1; t.draft = keep.value; } else t.draft = l[h.value]; end(); }
  else if (k === "Escape") { if (asked.value || raf) { drop(); asked.value = ""; e.stopPropagation(); } else if (ask.value.length) { ask.value = []; e.stopPropagation(); } } else if (!/^(Shift|Control|Alt|Meta)$/.test(k)) ask.value = [];
}
// a line break in the clipboard is an Enter: on something that moves, Kural asks first
function paste(e) { const s = (e.clipboardData?.getData("text") || "").replace(/\r\n?/g, "\n").replace(/\n+$/, ""); if (!s.includes("\n") && moves.value) return void put(s, e); if (s.includes("\n") && moves.value) { e.preventDefault(); p.t.paste = s; nextTick(() => box.value?.querySelector(".pst .btn")?.focus()); } }
function put(s, e) { e?.preventDefault(); const b = inp.value, v = p.t.draft, a = b?.selectionStart ?? v.length, z = b?.selectionEnd ?? v.length; p.t.draft = v.slice(0, a) + s + v.slice(z); p.t.paste = ""; focus(); nextTick(() => inp.value?.setSelectionRange(a + s.length, a + s.length)); }
const count = computed(() => p.t.paste.split("\n").length);
const clear = () => { p.t.lines.length = 0; ask.value = []; focus(); };
const again = async () => { await againDevice(p.t, pid); focus(); };
async function menu(e) {
  e.preventDefault(); const t = p.t, sel = getSelection().toString(), near = e.target.closest?.("[data-i]"), i = near ? +near.dataset.i : -1, line = i < 0 ? null : t.lines.slice(0, i + 1).findLast((l) => l.c === "cmd" && l.s);
  emit("menu", e, [{ t: "New Terminal", do: () => emit("add") }, { t: "Split Terminal", do: () => emit("add", true) }, { line: 1 }, { t: "Copy", off: !sel, do: () => copy(sel, "Copied") }, { t: "Paste", off: !!quiet.value, do: async () => { try { const s = (await navigator.clipboard.readText()).replace(/\n+$/, ""); s.includes("\n") && moves.value ? (t.paste = s) : put(s); } catch { focus(); } } }, { t: "Add to Chat", off: !sel && !line, do: () => A.addChip({ k: "text", t: sel ? "Terminal text" : line.s.slice(0, 32), data: sel || `$ ${line.s}\n${outOf(t, line).join("\n")}` }) },
    ...(line && !quiet.value ? [{ line: 1 }, { t: "Run Command Again", do: () => { t.draft = line.s; if (!moves.value) enter(); focus(); } }, { t: "Copy Command", do: () => copy(line.s, "Copied") }, { t: "Copy Output", do: () => copy(outOf(t, line).join("\n"), "Copied") }] : []), { line: 1 }, { t: "Clear", do: clear }, { t: "Kill Terminal", do: () => { killTerm(t.id, pid); emit("closed"); } }], "Menu for the terminal");
}
const label = computed(() => (p.t.run ? `${p.t.run.cmd} runs. Ctrl C stops it` : p.t.busy ? "Working" : `Terminal ${nameOf(p.t)[0]}, type a command`));
defineExpose({ focus, clear });
</script>
<template>
  <div class="sh" :class="{ off: !on }" @pointerdown="on || emit('pick')" @contextmenu="menu"><p v-if="moves && !/away/.test(t.state)" class="mach"><b class="wait">{{ t.dev }}</b> can move. Kural starts nothing here.</p>
    <div ref="box" class="scroll bd2 mono" @click="click" @scroll.passive="scrolled">
      <div v-for="x in shown" :key="x.i" class="l" :data-i="x.i" :class="['c-' + x.l.c, { red: x.l.c === 'err' && RED.test(x.l.s) }]"><template v-if="x.cmd"><Co v-if="!x.l.ai" :n="x.l.code === null ? 'circle' : 'dot'" :s="8" class="cd1" :class="{ err: failed(x.l), no: x.l.code === null || !x.l.s }" :title="x.l.code === null ? 'Runs' : x.l.code ? `Exit code ${x.l.code}` : 'Done'" /><template v-if="x.l.ai"><span class="s3">&gt;</span> {{ x.l.s }}</template><template v-else><span class="ps">{{ who(x.l.cwd, x.l.dev) }}</span><span class="s3">{{ x.l.dev ? "$" : loc }}</span> {{ x.l.s }}</template><button v-if="failed(x.l)" class="blb" title="Fix with Kural" aria-label="Fix with Kural" @click.stop="askFix(t, x.l)"><Co n="bulb" :s="14" /></button></template>
        <template v-else><template v-for="(q, j) in x.parts" :key="j"><button v-if="q.p || q.url" class="lk" :title="q.url ? 'Open the preview' : 'Open ' + q.p" @click.stop="link(q)">{{ q.t }}</button><template v-else>{{ q.t }}</template></template></template></div>
      <div v-if="t.state === 'connecting'" class="l s3">Connecting to {{ t.dev }}</div>
      <div v-else-if="t.state === 'away'" class="st"><span>{{ t.dev }} doesn’t answer.<template v-if="/since/.test(dev?.state || '')"> Last seen {{ dev.state.split("since ")[1] }}.</template></span><button class="btn" @click.stop="again">Try again</button></div>
      <div v-else-if="t.state === 'lost'" class="st"><span>Connection lost. The program on {{ t.dev }} may still run.</span><button class="btn" @click.stop="again">Connect again</button></div>
      <div v-if="t.paste" class="st pst"><span>You paste {{ count }} lines. On {{ t.dev }} each line needs its own Enter.</span><button class="btn" @click.stop="put(t.paste)">Paste</button><button class="btn q" @click.stop="t.paste = ''; focus()">Cancel</button></div>
      <div class="l pr" :class="{ gone: quiet }"><template v-if="!quiet"><Co v-if="!t.ai" n="circle" :s="8" class="cd1 no" /><template v-if="rs"><span class="s3">(reverse-i-search) {{ rs.q }}<i class="cur" /></span><span class="ps rsf">{{ found }}</span></template><template v-else><span v-if="!t.ai" class="ps">{{ who(t.dir, t.dev) }}</span><span class="s3">{{ sign }}</span></template></template><textarea ref="inp" v-model="t.draft" data-shell="1" rows="1" :class="{ sr: rs }" :readonly="!!quiet" spellcheck="false" autocapitalize="off" autocomplete="off" :aria-label="label" @keydown="key" @keyup="letGo" @paste="paste" @focus="hot = true; keyboard.fn = keys; emit('pick')" @blur="hot = false; rs = null; drop()" /></div>
      <div v-if="heavy && (t.prep === t.draft || asked)" class="prep" role="status"><i :style="{ transform: `scaleX(${full})` }" /><span>{{ t.prep === t.draft ? "Written by Kural." : `This runs on ${t.dev}.` }} Look at the cell, then hold Enter.</span></div>
      <div v-if="ask.length" class="cp s3"><button v-for="a in ask" :key="a" @click.stop="take(a)">{{ a }}</button></div></div></div>
</template>
<style scoped>
.sh{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column}.sh+.sh{border-left:1px solid var(--line)}.off .bd2{opacity:.75}.mach{flex:none;padding:4px 16px 4px 20px;font-size:12px;line-height:16px;color:var(--t2)}.mach b{font-weight:500}
.bd2{flex:1;min-width:0;min-height:0;padding:4px 14px 8px 20px;line-height:18px;color:var(--t2);cursor:text;font-variant-ligatures:none}
.l{position:relative;white-space:pre-wrap;overflow-wrap:anywhere;min-height:18px}.cd1{position:absolute;left:-14px;top:5px;color:var(--t3)}.cd1.err{color:var(--bad)}.cd1.no{color:var(--text-faint)}.c-cmd{color:var(--t1)}.ps{color:var(--t1);font-weight:500;margin-right:.5ch}.c-ok{color:var(--good)}.red,.c-rem{color:var(--bad)}.c-dim{color:var(--t3)}.c-hi{color:var(--t1)}.c-info{color:var(--info-text)}
.lk{display:inline;text-align:left}.lk:hover{text-decoration:underline;text-underline-offset:2px;color:var(--t1)}.blb{width:20px;height:18px;margin-left:8px;border-radius:4px;color:var(--t2);display:inline-grid;place-items:center;vertical-align:top}.blb:hover{background:var(--tool);color:var(--t1)}
.pr{display:flex;color:var(--t1)}.pr .ps{flex:none}.pr textarea{flex:1;min-width:60px;height:18px;margin-left:1ch;font:inherit;line-height:18px;color:inherit;overflow:hidden;white-space:pre-wrap;overflow-wrap:anywhere;caret-color:var(--t1);display:block}.pr textarea:focus-visible{outline:none}.pr.gone{height:0;min-height:0;overflow:hidden}.pr .sr{position:absolute;opacity:0;width:1px;flex:none}.rsf{margin-left:1ch;font-weight:400}.cur{display:inline-block;width:1px;height:14px;background:var(--t1);vertical-align:-2px;margin-left:1px}
.st{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:4px 0;font:13px/20px var(--ui);color:var(--t1);cursor:default}.prep{position:relative;width:fit-content;max-width:100%;margin:4px 0 2px;padding:4px 8px;border:1px solid var(--mark);border-radius:6px;overflow:hidden;font:12px/16px var(--ui);color:var(--t1)}.prep i{position:absolute;inset:0;transform-origin:left;background:color-mix(in srgb,var(--mark) 45%,transparent)}.prep span{position:relative}.cp{display:flex;flex-wrap:wrap;gap:0 18px;padding-top:2px}.cp button:hover{color:var(--t1)}
</style>
