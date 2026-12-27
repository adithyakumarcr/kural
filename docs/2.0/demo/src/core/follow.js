// What he says right after a change or an offer: "and the same for wire speed", "a bit more", "yes, do it", "20" after a question for a number. Owner: chat
// follow(c, text, t, chips): a function that does it, or null when it is no follow-up. t = text in small letters, without "please"
import { files } from "./store.js"; import * as A from "./actions.js"; import { match, named, VUE } from "./stories.js";
const BIG = /\b(bigger|larger|big|huge|higher|taller|thicker|wider)\b/, SMALL = /\b(smaller|small|thinner|tiny|narrower|less)\b/, PAGE = /^(handle|text|dark|light)$/, ONE = /^(page|range|max|default)$/;
const YES = /^(yes|yeah|yep|ok|okay|sure|please do|do it|do that|go ahead|go for it|add it|add one|good idea|ja|gern)\b[a-z ,]{0,24}$/, NO = /^(no|nope|not now|no thanks|better not|nein)$/;
// the last change he asked for in this chat: { t: the full words, chips, id of the story }, kept by begin() in jobs.js. Questions in between do not count
const before = (c) => { const i = c.items.findLast((x) => x.k === "me" && x.as && x.as.id !== "none"); return i ? { t: i.as.t, id: i.as.id, chips: i.as.chips.filter((x) => x.k === "element") } : null; };
// what Kural offered in its last answer: { t: the words that do it, chips }
function offer(c) { const a = c.items.findLastIndex((i) => i.k === "ans"), m = c.items.findLastIndex((i) => i.k === "me"); if (a < 0 || a < m) return null; const i = c.items[a], t = i.offer?.t || i.t.match(/\b[Ss]ay “([^”]+)”/)?.[1]; return t ? { t, chips: i.offer?.chips || [], from: c.items[m]?.chips || [] } : null; }
// words that are done as if he had written them in full. In the chat stands what he wrote
const go = (c, words, chips, said) => { const w = match(words, chips, c.project); return w ? () => A.begin(c, w.st, words, chips, { said }) : null; };
const tell = (c, said, t, o) => () => { A.mine(c, said); return A.work(c, [A.say(t), [(j) => { if (o) j.out.offer = o; }, 0]], { cost: 0.2 }); };
const list = (l) => (l.length > 1 ? `${l.slice(0, -1).join(", ")} and ${l.at(-1)}` : l[0]), low = (s) => s[0].toLowerCase() + s.slice(1), name = (x) => low(x.t.replace(/ slider$/, "").replace(/^The /, ""));

export function follow(c, text, t, chips = []) {
  if (chips.length || !c.items.length) return null; const o = offer(c);
  if (o) {
    const n = t.match(/^(\d+(?:[.,]\d+)?) ?[a-z/%]*$/); if (n && o.t.includes("#")) return go(c, o.t.replace("#", n[1]), o.chips, text);
    if (!o.t.includes("#") && ((YES.test(t) && !/\b(but|not|only|except|with|without|instead)\b/.test(t)) || t === o.t.toLowerCase())) return go(c, o.t, o.chips, text) || (() => (A.takesFix?.(o.t, o.from) ? A.fixChips(c, o.t, o.from) : A.send(c, o.t, [])));
    if (NO.test(t)) return tell(c, text, "Fine, nothing is changed.");
  }
  // the same for something else on the page
  const m = t.match(/^(?:(?:and|now|then|also|do|make|with|please) )*(?:the )?same (?:thing |change )?(?:for|with|to|on) (.+?)(?: (?:too|as well|again))*$/) || t.match(/^(?:and|also) (?:for )?(?:the )?((?:(?! too$| as well$).){3,30}?) (?:too|as well)$/), els = m && named(/slider|title|button|page/.test(m[1]) ? m[1] : m[1] + " slider"), w = els && before(c);
  if (w && els && (PAGE.test(w.id) || ONE.test(w.id))) {
    const who = list(els.map(name)), was = w.chips.length ? w.chips : named(w.t.toLowerCase()) || [], num = w.t.match(/(\d+(?:[.,]\d+)?) ?([a-z/%]+)?(?!.*\d)/i);
    if (PAGE.test(w.id)) return tell(c, text, `That counts for the whole page, so the ${who} ${els.length > 1 ? "have" : "has"} it already.`);
    if (num && els.length === 1) {   // 300 A is no wire speed: which number is it there?
      const tag = files.value[VUE]?.text.match(new RegExp(`<SettingSlider\\b[^>]*label="${els[0].data.id.slice(2).replace(".", "\\.")}"[^>]*>`))?.[0] || "", at = (n) => tag.match(new RegExp(`[\\s:]${n}="([^"]*)"`))?.[1] || ""; if (!tag || !was.length) return null; let q = w.t.replace(num[1] + (num[2] && num[0].includes(" ") ? " " + num[2] : num[2] || ""), "#"); for (const x of was) q = q.replace(new RegExp(name(x), "i"), name(els[0]));
      return tell(c, text, `${num[0].trim()} was for the ${list(was.map(name)) || "other one"}. Which number do you want for the ${who}? Now it goes from ${at("min")} to ${at("max")} ${at("unit")}.`, { t: q, chips: w.chips.length ? els : [] });
    }
    return go(c, w.t, els, text);
  }
  // one step further, or back
  const s = t.match(/^(?:(?:and|now|please|again|just|make (?:it|them|that|this)|(?:a )?(?:little|bit|tiny bit|touch)|even|much|still|too|no) ?,? ?)*(more|further|less|much|bigger|larger|big|smaller|small|thicker|thinner|wider)(?: (?:again|please|still|though))*$/), b = s && before(c); if (!b) return null;
  const word = s[1], up = BIG.test(b.t), down = SMALL.test(b.t), much = /\btoo (much|big|small)$/.test(t); let d = /bigger|larger|thicker|wider/.test(word) ? "bigger" : /smaller|thinner/.test(word) ? "smaller" : much ? (word === "small" ? "bigger" : word === "big" || up ? "smaller" : "bigger") : !up && !down ? "" : (word === "less") === up ? "smaller" : "bigger"; if (!d || (/^(big|small|much)$/.test(word) && !much)) return null;
  if (b.id === "handle" || b.id === "text") return go(c, `make the ${b.id === "text" ? "text" : "handles"} ${d}`, [], text);
  const e = b.chips.length ? b.chips : named(b.t.toLowerCase()); return e ? go(c, `make it ${d}`, e, text) : null;
}
