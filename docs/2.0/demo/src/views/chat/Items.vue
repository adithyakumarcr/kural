<script setup>
// What was said and done in a chat. Results first, details behind one line. The scrolling is in Stream.vue. Owner: chat
// Kinds: me {t, chips?, joined?} | step {t, now?, f?} files {f:[[path, add, rem]], was?, now?} term {repo, cmd, out, state, by?, why?, fix?, old?}: together one "Worked" line | ans {t}
//   ask {t, s?, code?, buttons:[[label, key]], done?, qs?} | plan {t, steps:[{repo, t}], state} | stop {over?} | line {t, undo?} | split, robot (agents) | prs (changes)
import { computed, reactive, ref, watch, onUnmounted, nextTick } from "vue"; import { S, front, base, repoOf, didOf } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { Ic, Txt } from "../../parts/index.js";
import Rich from "./Rich.vue"; import Questions from "./Questions.vue"; import Term from "./Term.vue"; import Steps from "./Steps.vue"; import Chip from "../../core/Chip.vue"; import Split from "../agents/Split.vue"; import Robot from "../agents/Robot.vue"; import Prs from "../changes/Prs.vue";
const p = defineProps({ c: Object, slim: Boolean }), open = reactive({}), root = ref(null), run = computed(() => p.c.status === "run");
const WORK = (i) => i.k === "step" || i.k === "files" || (i.k === "term" && (i.by === "kural" || i.made) && (i.state !== "err" || i.old));
const blocks = computed(() => {
  const out = [], L = p.c.items; let g = null; const close = () => { if (!g) return; if (g.fl.length) out.push({ k: "did", key: "d" + g.n, n: g.n, g }); g = null; };
  L.forEach((i, n) => {
    if (i.k === "ask" && i.off && !i.done) return;
    if (WORK(i)) { if (!g) out.push((g = { k: "work", key: "w" + n, n, l: [], fl: [] })); g.l.push(i); if (i.k === "files" && i.f.length) g.fl.push(i); }
    else if (i.k === "ans" || i.k === "line" || (i.k === "me" && i.joined)) out.push({ k: i.k, key: i.k + n, n, it: i });
    else { if (i.k === "stop" && !i.over && g) g.stopped = true; close(); out.push({ k: i.k, key: i.k + n, n, it: i }); }
  });
  const last = L.at(-1); if (run.value && !(last?.k === "ans" && last.live) && !/split|robot|prs/.test(last?.k || "")) { if (g) { g.live = true; out.splice(out.indexOf(g), 1); out.push(g); g = null; } else out.push({ k: "work", key: "live", n: "live", l: [], fl: [], live: true }); } else { if (g && run.value) { g.live = !/split|robot|prs/.test(last?.k || ""); g = null; } close(); }   // the answer is being written: the line above it still works
  const d = out.filter((b) => b.k === "did"); d.forEach((b, i) => (b.past = i < d.length - 1));           // only the newest line shows its buttons, the others when he points at them
  return out.filter((b) => b.k !== "work" || b.live || b.l.some((i) => i.k !== "files"));                  // a line that was only added needs no "Worked"
});
// the live line: what Kural does now, with the seconds
const beat = ref(0); let t = 0; watch(run, (v) => { clearInterval(t); if (v) t = setInterval(() => beat.value++, 500); }, { immediate: true }); onUnmounted(() => clearInterval(t));
const doing = (g) => { if (p.c.held) return "Waiting"; if (p.c.items.at(-1)?.live) return "Writing the answer"; const i = g.l.at(-1); return (!i ? "Working" : i.k === "step" ? i.now || i.t : i.k === "term" ? `Running ${i.cmd} in ${i.repo}` : i.f.length ? `Changing ${base(i.f.at(-1)[0])}` : "Changing files").replace(/`/g, ""); };
const time = (s) => (s < 60 ? `${s} s` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ""}`), secs = computed(() => (beat.value, p.c.t0 && !p.c.held ? A.seconds(p.c) : 0));
const filesW = (l) => (l.length > 1 ? `${l.length} files` : "file"), many = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
// tests that passed then and fail now: the newest line says how it is now
const red = (g) => { const d = blocks.value.findLast((b) => b.k === "did"); if (!d || d.g !== g || !A.checkOf) return ""; const s = A.didState(p.c, g.fl); for (const r of new Set(s.open.map(repoOf))) { const k = A.checkOf(r, p.c.project); if (k.state === "err") return /^\d+ of/.test(k.text) ? k.text.replace(/^(\d+) of (\d+) fails?$/, (_, a, b) => `${a} of ${b} tests ${a === "1" ? "fails" : "fail"}`) : `${r}: the tests ${k.text}`; } return ""; };
const sum = (g) => { const s = g.l.find((i) => i.secs)?.secs || Math.max(1, blocks.value.findLast((b) => b.k === "work") === g ? Math.round((p.c.spent || 0) / 1000) : g.l.length * 3), r = new Set(g.l.flatMap((i) => (i.k === "step" ? i.f || [] : []))).size || g.l.reduce((a, i) => a + (i.k === "step" ? +(i.t.match(/^Read (\d+) files?/) || [0, 0])[1] : 0), 0), ok = g.l.filter((i) => i.k === "term" && !i.off).reduce((a, i) => a + +(i.out.map((o) => String(o.s ?? o).match(/(\d+) passed/)?.[1]).filter(Boolean).at(-1) || 0), 0); return [`Worked ${time(s)}`, r && `${many(r, "file")} read`, ok && !red(g) && `${ok} tests passed`].filter(Boolean).join(", "); };
const plus = (f) => f.reduce((a, x) => a + x[1], 0), minus = (f) => f.reduce((a, x) => a + x[2], 0);

// a page changed and the preview is closed: one click shows it
const opens = (d) => d.paths.some((x) => /\.(vue|html|css|jsx|tsx|svelte)$/.test(x)) && !!A.appOf?.(p.c) && (front.value === "code" ? S.code[S.projectId]?.active !== "@preview" : !S.right);
// put back as it was in the last commit: nothing to review
const differs = (d) => { const l = didOf(p.c); return d.open.some((x) => l.includes(x)); };
// a question that stands on the commit page is not asked twice
const inCommit = computed(() => S.rev?.commit === p.c.id && (front.value === "code" ? S.code[S.projectId]?.active === "@changes" : S.right === "changes"));
// "7 files changed": undo asks when somebody changed a file since
const warn = reactive({}), undo = (b, force) => { warn[b.n] = null; const r = A.undoFiles(p.c, b.g.fl, force); if (r) warn[b.n] = r; }, first = (path) => { S.rev && path && (S.rev.at = { path, n: Math.random() }); A.review(p.c.id); };
const plan = computed(() => p.c.items.findLast((i) => i.k === "plan" && i.state === "built"));
const drop = ref(null), discard = (force) => { drop.value = null; const r = A.discard(p.c, force); if (r) drop.value = r; };
const halt = computed(() => A.stoppedWork(p.c));

// his own messages: change one, go back to it, fork
const edit = ref(null), words = ref(""), box = ref(null), grow = () => { const b = box.value?.[0] || box.value; if (b) { b.style.height = "auto"; b.style.height = b.scrollHeight + "px"; } };
const change = async (n, t) => { edit.value = n; words.value = t; await nextTick(); const b = box.value?.[0] || box.value; b?.focus(); b?.setSelectionRange(t.length, t.length); grow(); };
const send = (n) => { const w = words.value.trim(); if (!w) return; edit.value = null; if (typeof n === "string") { const q = p.c.queue[+n.slice(1)]; if (q) q.text = w; return; } A.resend(p.c, n, w); };
const pale = (b) => p.c.back && typeof b.n === "number" && (p.c.back.send ? b.n > p.c.back.n : b.n >= p.c.back.n);
watch(() => p.c.id, () => { edit.value = null; drop.value = null; for (const k in warn) delete warn[k]; });
const long = (t) => t.length > 900 || t.split("\n").length > 14, all = reactive({});
const dent = (x) => Math.min(...x.l.map(([, l]) => (l.trim() ? l.match(/^\s*/)[0].length : 99))), lines = (it) => it.code.reduce((a, x) => a + x.l.length, 0), cut = (it, n) => (open["c" + n] ? it.code.map((x) => ({ p: x.p, l: x.l.map(([s, l]) => [s, l.slice(dent(x))]) })) : it.code.reduce(([o, k], x) => [k > 0 ? [...o, { p: x.p, l: x.l.slice(0, k).map(([s, l]) => [s, l.slice(dent(x))]) }] : o, k - x.l.length], [[], 8])[0]);
</script>
<template>
  <div ref="root" class="items" :class="{ slim }">
    <template v-for="b in blocks" :key="b.key">
      <!-- going back: what happens to the files -->
      <div v-if="b.k === 'me' && c.back?.n === b.n && !c.back.send" class="bk"><div v-if="c.back.ask" class="asks"><div>{{ many(c.back.ask.length, "file") }} changed after this.</div><div class="do"><button class="btn" @click="A.putBack(c)">Undo the {{ filesW(c.back.ask) }}</button><button class="btn" @click="A.leaveFiles(c)">Keep the {{ c.back.ask.length > 1 ? "files" : "file" }}</button></div></div>
        <div v-else class="flex sm s3"><span>{{ c.back.sent ? `${c.back.put ? "What" : "This"} is committed${c.back.put ? " stays" : ""}. Going back changes only the chat.` : `${c.back.put ? "The files are as they were then. " : ""}Your next message replaces the rest.` }}</span><button class="btn q" @click="A.stay(c)">Cancel</button></div></div>

      <div v-if="b.k === 'me'" class="mw hidhost" :class="{ pale: pale(b) }">
        <div v-if="b.it.chips?.length" class="cs"><Chip v-for="(x, j) in b.it.chips" :key="j" :c="x" /></div>
        <form v-if="edit === b.n" class="me ed" @submit.prevent="send(b.n)"><textarea ref="box" v-model="words" rows="1" aria-label="Your message" @input="grow" @keydown.enter.exact.prevent="!$event.isComposing && send(b.n)" @keydown.esc.stop.prevent="edit = null" /><div class="flex"><span class="sp" /><button type="button" class="btn q" @click="edit = null">Cancel</button><button class="btn" :disabled="!words.trim()">Send</button></div></form>
        <template v-else><div v-if="b.it.t" class="me" :class="{ cut: long(b.it.t) && !all[b.n] }">{{ b.it.t }}</div><button v-if="b.it.t && long(b.it.t)" class="btn q sm" :aria-expanded="!!all[b.n]" @click="all[b.n] = !all[b.n]">{{ all[b.n] ? "Show less" : "Show all" }}</button>
          <div v-if="!c.parent && !c.back" class="mact hid"><template v-if="!run"><button class="btn q" @click="change(b.n, b.it.t)">Edit</button><button class="btn q" title="Everything after this message goes away" @click="A.backTo(c, b.n)">Go back to here</button></template><button class="btn q" title="A second chat that starts here" @click="A.fork(c, b.n)">Fork</button></div></template>
        <div v-if="c.back?.send && c.back.n === b.n && c.back.ask" class="asks bk2"><div>{{ many(c.back.ask.length, "file") }} changed after this.</div><div class="do"><button class="btn" @click="A.putBack(c)">Undo the {{ filesW(c.back.ask) }}</button><button class="btn" @click="A.leaveFiles(c)">Keep the {{ c.back.ask.length > 1 ? "files" : "file" }}</button></div></div>
      </div>

      <div v-else-if="b.k === 'work'" class="work" :class="{ pale: pale(b) }"><button class="row w" :aria-expanded="!!open[b.n]" :disabled="!b.l.length" @click="open[b.n] = !open[b.n]"><i v-if="b.live" class="slash" :class="{ run: !c.held }" /><span class="ell" :role="b.live ? 'status' : undefined">{{ b.live ? doing(b) : sum(b) }}</span><span v-if="b.live && secs" class="num" aria-hidden="true">{{ time(secs) }}</span><Ic v-if="b.l.length" :n="open[b.n] ? 'chevron' : 'right'" :s="12" /></button>
        <Steps v-if="open[b.n] && b.l.length" :l="b.l" /></div>

      <Rich v-else-if="b.k === 'ans'" :t="b.it.t" :live="!!b.it.live" :class="{ pale: pale(b) }" />

      <div v-else-if="b.k === 'did'" class="dw2" :class="{ pale: pale(b) }"><div v-for="d in [A.didState(c, b.g.fl)]" :key="0" class="did hidhost" :class="{ gone: d.gone || b.past }"><span v-if="d.back">{{ many(d.back, "file") }} undone, {{ d.n }} {{ d.n > 1 ? "are" : "is" }} committed</span><span v-else>{{ many(d.n, "file") }} changed{{ d.undone ? ", undone" : d.gone && !d.copy ? ", committed" : d.part ? `, ${d.part} committed` : "" }}</span><template v-if="!d.undone && !d.back"><span class="good">+{{ d.add }}</span><span v-if="d.rem" class="bad">−{{ d.rem }}</span></template><span v-if="!b.past && red(b.g)" class="bad ell" :title="red(b.g)">{{ red(b.g) }}</span><span class="sp" />
          <span v-if="!run && !c.back" class="da" :class="{ hid: b.past }"><button v-if="d.undone || d.back" class="btn q" @click="A.redoFiles(c, b.g.fl)">Redo</button><template v-else-if="!d.gone"><button v-if="!b.past && !slim && opens(d)" class="btn q" @click="A.show('preview')">Open preview</button><button v-if="!b.g.stopped && !c.cut" class="btn q" @click="undo(b)">Undo</button><button v-if="!b.past && differs(d)" class="btn" @click="first()">Review</button></template></span></div>
        <div v-if="warn[b.n]" class="asks" role="alert"><div>{{ warn[b.n].t }}</div><div class="do"><button class="btn" @click="undo(b, true)">Undo anyway</button><button class="btn" @click="first(warn[b.n].path); warn[b.n] = null">Look first</button></div></div></div>

      <div v-else-if="b.k === 'ask' && !b.it.done && inCommit" class="s3 sm">Kural asks one thing on the commit page.</div>
      <template v-else-if="b.k === 'ask' && !b.it.done"><div class="asks" :class="{ pale: pale(b) }"><Questions v-if="b.it.qs" :it="b.it" :c="c" />
          <template v-else><div class="t14"><Txt :t="b.it.t" /></div><div v-if="b.it.s" class="s2"><Txt :t="b.it.s" /></div>
            <div v-if="b.it.code" class="cd mono"><template v-for="x in cut(b.it, b.n)" :key="x.p"><div class="s3">{{ base(x.p) }}</div><div v-for="([s, l], j) in x.l" :key="j" :class="s === '+' ? 'good' : 'bad'">{{ s === "+" ? "+" : "−" }} {{ l }}</div></template><button v-if="lines(b.it) > 8" class="btn q" :aria-expanded="!!open['c' + b.n]" @click="open['c' + b.n] = !open['c' + b.n]">{{ open["c" + b.n] ? "Show less" : `Show all ${lines(b.it)} lines` }}</button></div>
            <div class="do"><button v-for="x in b.it.buttons" :key="x[1]" class="btn" :disabled="run" @click="A.answer(x[1], c, b.it)">{{ x[0] }}</button></div></template></div></template>
      <div v-else-if="b.k === 'ask'" class="s3 sm" :class="{ pale: pale(b) }">{{ b.it.done === "Your own words" ? b.it.t : b.it.qs ? `Your answers: ${b.it.done}` : `You chose: ${b.it.done}` }}</div>

      <div v-else-if="b.k === 'plan'" class="pl" :class="{ pale: pale(b) || b.it.state === 'old' }"><b class="t14">{{ b.it.t }}</b><ol><li v-for="(x, j) in b.it.steps" :key="j"><span class="s3">{{ x.repo }}</span><span><Txt :t="x.t" /></span></li></ol>
        <div v-if="b.it.state === 'open'" class="flex"><button class="btn p" :disabled="run" @click="A.build(c, b.it)">Build it</button></div><div v-else class="s3 sm">{{ b.it.state === "built" ? (run && b.it === plan ? "Building" : "Built") : "Replaced by a newer plan" }}</div></div>

      <template v-else-if="b.k === 'stop'"><div v-if="b.it.over" class="s3 sm" :class="{ pale: pale(b) }">Stopped</div><div v-else class="st"><div v-if="drop" class="asks" role="alert"><div>{{ drop.t }}</div><div class="do"><button class="btn" @click="discard(true)">Discard anyway</button><button class="btn" @click="first(drop.path); drop = null">Look first</button></div></div>
          <template v-else><span class="s2">Stopped.{{ halt.work ? " The work so far is kept." : halt.out ? " The files are as they were." : "" }}</span><button v-if="A.canGoOn(c)" class="btn" @click="A.goOn(c)">Continue</button><button v-if="halt.work" class="btn q" @click="discard()">Discard</button></template></div></template>
      <Term v-else-if="b.k === 'term'" :it="b.it" :c="c" :class="{ pale: pale(b) }" />
      <div v-else-if="b.k === 'line'" class="s3 sm ln" :class="{ pale: pale(b) }"><span><Txt :t="b.it.t" /></span><button v-if="b.it.undo" class="btn q" @click="A.undoLine(b.it)">Undo</button></div>
      <Split v-else-if="b.k === 'split'" :it="b.it" :c="c" /><Robot v-else-if="b.k === 'robot'" :it="b.it" :c="c" /><Prs v-else-if="b.k === 'prs'" :it="b.it" :c="c" />
    </template>

    <!-- written while Kural works or can't go on -->
    <div v-for="(q, j) in c.queue" :key="'q' + j" class="mw wq hidhost"><div v-if="q.chips?.length" class="cs"><Chip v-for="(x, k) in q.chips" :key="k" :c="x" /></div>
      <form v-if="edit === 'q' + j" class="me ed" @submit.prevent="send('q' + j)"><textarea ref="box" v-model="words" rows="1" aria-label="Your message" @input="grow" @keydown.enter.exact.prevent="!$event.isComposing && send('q' + j)" @keydown.esc.stop.prevent="edit = null" /><div class="flex"><span class="sp" /><button type="button" class="btn q" @click="edit = null">Cancel</button><button class="btn" :disabled="!words.trim()">Keep</button></div></form>
      <template v-else><div v-if="q.text" class="me">{{ q.text }}</div><div class="mact"><button class="btn q hid" @click="change('q' + j, q.text)">Edit</button><button class="btn q hid" @click="c.queue.splice(j, 1)">Remove</button><span v-if="j === c.queue.length - 1">{{ A.waitWhy?.(c) || (c.cut && !run ? "Waits until you press Continue" : run && !c.held ? "Kural reads this at its next step" : "") }}</span></div></template></div>
  </div>
</template>
<style scoped>
.items{display:flex;flex-direction:column;gap:16px;padding-bottom:24px;font-size:14px;line-height:22px;overflow-wrap:anywhere}.sm{font-size:13px;line-height:20px}.pale{opacity:.45;pointer-events:none}
.mw{align-self:flex-end;max-width:85%;display:flex;flex-direction:column;align-items:flex-end;gap:4px;position:relative}.slim .mw{max-width:92%}.mw:has(.ed){width:85%}.mw.wq{margin-top:-4px}
.me{background:var(--fill);border-radius:10px;padding:8px 12px;white-space:pre-wrap;max-width:100%}.me.cut{max-height:260px;overflow:hidden;-webkit-mask-image:linear-gradient(#000 80%,transparent)}.wq .me{color:var(--t2);background:var(--hov)}
.ed{width:100%;display:grid;gap:8px;padding:8px 8px 8px 12px}.ed textarea{width:100%;max-height:240px;overflow:auto;line-height:22px}.ed textarea:focus-visible{outline:none}
.cs{display:flex;flex-wrap:wrap;gap:4px;justify-content:flex-end}
.mact{display:flex;align-items:center;gap:0;font-size:12px;line-height:16px;color:var(--t3);white-space:nowrap}.mact .btn{height:24px;font-size:12px;color:var(--t3)}.mw.hidhost:not(.wq) .mact{position:absolute;right:0;top:100%;z-index:2}.mact>span{margin:0 12px 0 4px}.mact.hid:not(:hover){pointer-events:none}.hidhost:hover .mact.hid,.hidhost:focus-within .mact.hid{pointer-events:auto}.wq .mact{min-height:24px}.mw.hidhost:not(.wq)::after{content:"";position:absolute;left:0;right:0;top:100%;height:24px}
.w{width:auto;max-width:calc(100% + 16px);margin:-4px -8px;color:var(--t3);font-size:13px;line-height:20px}.w:disabled{opacity:1}.w .num{white-space:nowrap}
.dw2{display:grid;gap:12px;grid-template-columns:minmax(0,1fr)}.did{display:flex;align-items:center;gap:8px;font-size:13px;line-height:20px;border-top:1px solid var(--line);border-bottom:1px solid var(--line);padding:8px 0;min-height:45px;color:var(--t2)}.did>span:not(.ell){white-space:nowrap;flex:none}.did>.sp{flex:1 1 0!important;min-width:0}.did.gone{border:0;padding:0;min-height:28px;margin:-4px 0;color:var(--t3)}.da{display:flex;gap:8px}
.asks{font-size:14px;line-height:22px;min-width:0}.asks>*{min-width:0}.asks::before{top:4px}.cd{line-height:20px;white-space:pre-wrap;font-variant-ligatures:none}.cd .btn{font-family:var(--ui);margin-left:-8px}.bk2{align-self:stretch;margin-top:8px}
.pl{display:grid;gap:8px}.pl ol{list-style:none;padding:0;display:grid}.pl li{display:grid;grid-template-columns:112px minmax(0,1fr);gap:16px;padding:8px 0;border-top:1px solid var(--line);font-size:13px;line-height:20px}.pl li:last-child{border-bottom:1px solid var(--line)}.slim .pl li{grid-template-columns:minmax(0,1fr);gap:0}
.st{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.ln{display:flex;align-items:center;gap:4px;flex-wrap:wrap}.ln .btn{height:24px}.bk .btn{height:24px}
.items :deep(.mono){font-size:13px}.items :deep(:is(p,li,td,th,h2,h3,.t14,.s2,.ln) :is(span,code,button).mono){line-height:1}.items :deep(.link){display:inline}
</style>
