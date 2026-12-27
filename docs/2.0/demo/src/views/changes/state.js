// What Changes remembers while he moves around: which files are folded, the file he is at, a note he has not finished. Owner: changes
import { reactive, watch } from "vue";
import { S, base } from "../../core/store.js";
import * as A from "../../core/actions.js";
export const V = reactive({ open: {}, now: "", draft: null, gaps: {}, form: {} });      // form: chat -> {msg, off, branch} of a commit he has begun. draft: {chat, path, k, line, s, old, t, id?}
watch(() => [S.chatId, S.epoch], () => Object.assign(V, { open: {}, now: "", draft: null, gaps: {} }));
export const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
export const folder = (p) => p.split("/").slice(1, -1).join("/");
export { base };
/** Files of a chat in the order they are shown: "Look first" with a reason, then repo by repo. */
export function groups(l, c) {
  const why = new Map(l.map((p) => [p, A.lookFirst(p, c)]).filter((x) => x[1]));
  return { look: [...why].map(([p, t]) => ({ p, t })), repos: A.reposIn(l).map((r) => ({ r, l: l.filter((p) => p.startsWith(r + "/") && !why.has(p)), check: A.checkOf(r) })).filter((g) => g.l.length || g.check.state !== "no") };
}
export const orderOf = (g) => [...g.look.map((x) => x.p), ...g.repos.flatMap((x) => x.l)];
