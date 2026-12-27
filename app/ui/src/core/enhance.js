// Enhance prompt, per chat box: what runs, what it asks, what it wrote. The host's side is app/host/enhance. Nothing is sent.
import { reactive } from "vue"; import { S } from "./store.js"; import * as A from "./actions.js";
export const runs = reactive({});   // key -> {state: look|ask|done|clear|bad, t, questions, answers, from, to, chips}

export const keyOf = (c) => c.id || `project:${c.project || S.projectId}`;
const boxOf = (key) => (key.startsWith("project:") ? S.spares[key.slice(8)] : S.open[key]);
const who = (c) => ({ project: c.project || S.projectId, ...(c.id ? { chat: c.id } : {}) });
const end = (key) => delete runs[key];

async function ask(c, key, more = {}) {
  const r = runs[key];
  const res = await A.act("enhance.start", { ...who(c), text: r.from, chips: r.chips, ...more });
  if (!res.ok && runs[key] === r) end(key);
}
export function enhance(c, chips) {
  const key = keyOf(c), r = runs[key], text = c.draft.text;
  if (r?.state === "look" || r?.state === "ask" || !text.trim() || !who(c).project) return;
  runs[key] = { state: "look", t: "Reading your request", from: text, chips: chips.map((x) => ({ ...x })) };
  ask(c, key);
}
export function stopEnhance(c) { const key = keyOf(c); if (!runs[key]) return; end(key); A.act("enhance.stop", who(c)); }
export function undoEnhance(c) { const key = keyOf(c), r = runs[key]; if (r?.state !== "done") return; A.setDraft(c, r.from); end(key); }
export function again(c) { const r = runs[keyOf(c)]; if (!r) return; const chips = r.chips; if (r.state === "done") undoEnhance(c); else end(keyOf(c)); enhance(c, chips); }
export const gone = (c) => end(keyOf(c));

/** One question answered ("" = leave it to Claude). With all of them answered it goes on. */
export function reply(c, q, a) {
  const key = keyOf(c), r = runs[key]; if (r?.state !== "ask") return;
  r.answers = { ...r.answers, [q]: a || "No preference, decide yourself." };
  if (r.questions.every((x) => x.q in r.answers)) { const answers = { ...r.answers }; Object.assign(r, { state: "look", t: "Writing" }); ask(c, key, { answers }); }
}
export function onEnhance(a) {
  const key = a.chat || `project:${a.project}`, r = runs[key], c = boxOf(key);
  if (!r || (r.state !== "look" && r.state !== "ask")) return;
  if (!c) return end(key);
  if (a.k === "done") { A.setDraft(c, a.t); Object.assign(r, { state: "done", to: a.t }); }
  else if (a.k === "ask") Object.assign(r, { state: "ask", questions: a.questions, answers: {} });
  else if (a.k === "bad" && r.state === "ask") end(key);
  else Object.assign(r, { state: a.k, t: a.t || "" });
}
