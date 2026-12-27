<script setup>
// A notification as the system draws it: outside the window of Kural. The icon has the number of things that are there for him, the colour says which kind this one is.
// Several come as a pile. A click opens the chat, then the next one lies on top. The cross takes all away. Placed once, over the desktop.
import { S, badge } from "../../core/store.js"; import { openNotice } from "../../core/faults.js"; import { Mark } from "../../parts/index.js";
const KIND = { done: "Done", ask: "Needs you", bad: "Stopped" };
</script>
<template>
  <Transition name="nt"><aside v-if="S.notice" :key="S.notice.n" class="nt" :class="[S.os, { p1: S.notice.pile?.length, p2: S.notice.pile?.length > 1 }]" role="alert" data-guest @mouseenter="S.notice.hold = true" @mouseleave="S.notice && (S.notice.hold = false)">
    <button class="hit" :aria-label="`Kural: ${S.notice.project ? S.notice.project + ', ' : ''}${S.notice.title}. ${KIND[S.notice.kind] ? KIND[S.notice.kind] + '. ' : ''}${S.notice.text}`" @click="openNotice"><i class="ic"><Mark :size="18" /><b v-if="badge" class="nr">{{ badge }}</b></i>
      <span class="tx"><span v-if="S.notice.project" class="by">{{ S.notice.project }}</span><b>{{ S.notice.title }}</b><span class="m"><em v-if="KIND[S.notice.kind]" :class="S.notice.kind">{{ KIND[S.notice.kind] }}</em>{{ S.notice.text }}</span></span></button>
    <button class="x" :title="S.notice.pile?.length ? 'Close all' : 'Close'" :aria-label="S.notice.pile?.length ? 'Close all' : 'Close'" @click="S.notice = null"><svg viewBox="0 0 10 10" width="10" height="10"><path d="M1 1l8 8M9 1l-8 8" stroke="currentColor" stroke-width="1.2" /></svg></button></aside></Transition>
</template>
<style scoped>
.nt{position:absolute;z-index:80;width:344px;max-width:calc(100% - 32px);font:400 13px/18px var(--sys);color:#f2f2f2;--sys:-apple-system,BlinkMacSystemFont,"Segoe UI",Ubuntu,Cantarell,"Liberation Sans",sans-serif}.hit{display:flex;gap:14px;align-items:center;width:100%;padding:12px 36px 12px 12px;border-radius:inherit}.tx{display:grid;min-width:0}b{font-weight:600}.m{color:#d0d0d0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.ic{display:grid;place-items:center;background:#0f1a1c;color:#e9f4f4;flex:none;width:36px;height:36px;border-radius:9px;position:relative}.nr{position:absolute;right:-6px;top:-6px;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:#e5484d;color:#fff;font:600 11px/18px var(--sys);text-align:center}
em{font-style:normal;font-weight:600;margin-right:6px}.done{color:#8eda74}.ask{color:#f9c75d}.bad{color:#ff8a8a}.by{font-size:12px;line-height:16px;color:#b8b8bc}
.nt{--l1:0 0 #0000;--l2:0 0 #0000}.p1{--l1:0 13px 0 -7px #54585b}.p2{--l2:0 25px 0 -14px #43474a}
.x{position:absolute;right:8px;top:8px;width:24px;height:24px;border-radius:50%;display:grid;place-items:center;color:#d0d0d0}.x:hover{background:#ffffff26}
.mac{right:16px;top:8px;border-radius:18px;background:#3a3d3fee;backdrop-filter:blur(24px);box-shadow:var(--l1),var(--l2),0 8px 32px #0007,inset 0 0 0 .5px #ffffff38}.mac .x{opacity:0}.mac:hover .x,.mac .x:focus-visible{opacity:1}
.win{right:16px;bottom:16px;border-radius:8px;background:#2c2c2c;box-shadow:var(--l1),var(--l2),0 8px 24px #0008,inset 0 0 0 1px #ffffff1c}.win .hit{padding:14px 40px 14px 16px}.win .ic{border-radius:4px}.win .x{border-radius:4px}
.ubuntu{left:50%;margin-left:-172px;top:8px;border-radius:14px;background:#36363a;box-shadow:var(--l1),var(--l2),0 6px 24px #0008}.ubuntu .x{background:#ffffff1a}
.nt-enter-active,.nt-leave-active{transition:transform .22s cubic-bezier(.2,0,0,1),opacity .22s}.nt-enter-from,.nt-leave-to{opacity:0;transform:translateX(24px)}.ubuntu.nt-enter-from,.ubuntu.nt-leave-to{transform:translateY(-16px)}
@media(max-width:560px){.ubuntu{left:16px;margin:0}}
</style>
