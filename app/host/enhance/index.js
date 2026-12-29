// Enhance prompt (the wand in the chat box): his rough message goes to the user's own `claude`, which looks into the
// project (read only, a few looks) and writes it better, asks the one thing only he can decide, or says it is clear.
// The run: no settings, hooks or skills of anybody, no tools of Claude Code's own, only the three looks of repo-mcp.js,
// which stay inside the project's repositories and never read a secret file (core/secrets.js). Nothing is ever sent to
// the chat: the page puts the text into the box.
// Events "enhance" {project, chat?, k: look (t: what it looks at) | ask (questions) | done (t) | clear | bad (t)}
const fs = require("fs"), path = require("path");
const { kindOf } = require("../claude/account"), { Claude } = require("../claude/process"), { findClaude } = require("../claude/find"), { chipsOf, story, calm } = require("../claude/prompt");
const { Repo } = require("./repo-tools"), { parse, check } = require("./answer"), { isSecret } = require("../core/secrets");

const SERVER = "kural_repo", OURS = new RegExp(`^mcp__${SERVER}__(list_files|grep|read_file)$`);
const MAX_INPUT = 12000, MAX_CALLS = 14, TIMEOUT = 150000, ASKED = 5 * 60000;

/** What it does now, in his words. */
function looking(tool, i = {}) {
  const s = (t, n = 60) => { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > n ? `…${t.slice(1 - n)}` : t; };
  if (/read_file$/.test(tool)) return `Reading ${s(i.path)}`;
  if (/grep$/.test(tool)) { const word = String(i.pattern || "").split("|")[0].replace(/\\[bswd(){}.[\]]|[\\^$*+?()[\]{}]/g, "").replace(/\./g, " ").trim(); return word.length > 1 ? `Searching for “${s(word, 40)}”` : "Searching the code"; }
  return i.pattern && !/^[*/.]*$/.test(i.pattern) ? `Looking for ${s(i.pattern, 40)}` : `Looking through ${i.path && i.path !== "." ? s(i.path) : "the project"}`;
}
/** His chips as the chat would send them. What a secret file holds stays here, however it got into the box. */
function attached(chips) {
  const name = (c) => c.path || c.data?.path || c.t || "";
  return chipsOf(chips.map((c) => (c.k !== "image" && isSecret(name(c)) ? { k: c.k, t: c.t, path: c.path, from: c.from, to: c.to } : c)));
}
/** The first message: the project, the chat so far, what goes along, and what he wrote. */
function message({ name, about, repo, items, chips, text, answers }) {
  const { text: added, images } = attached(chips), said = story(items.filter((i) => !i.wait), 8000).text;
  const l = [`<project name=${JSON.stringify(name)}>\n${about ? `${about}\n` : ""}${repo.overview()}\n</project>`,
    said ? `<chat_so_far>\n${calm(said)}\n</chat_so_far>` : "", added ? `<attached>\n${added}\n</attached>` : "",
    `<request>\n${String(text).replace(/<\/?request>/gi, "")}\n</request>`, answers ? answered(answers) : ""];
  return [...images, { type: "text", text: l.filter(Boolean).join("\n\n") }];
}
const answered = (a) => `The developer answered your questions:\n${Object.entries(a).map(([q, v]) => `- ${q} ${v}`).join("\n")}\nAsk nothing more: write the message now.`;

module.exports = (ctx) => {
  const opt = ctx.options.claude || {}, dir = path.join(ctx.data, "enhance"), runs = new Map();
  let runsStarted = 0;
  const key = (project, chat) => chat || `project:${project}`, account = () => ctx.areas.claude?.account;

  function start({ project, chat, text, chips = [], answers }) {
    const k = key(project, chat), old = runs.get(k);
    if (answers && old?.asked) { old.answer(answers); return {}; }
    old?.end();
    const p = ctx.S.projects.find((x) => x.id === project);
    if (!p) throw ctx.no("gone", "This project isn’t there any more.");
    if (!String(text).trim()) throw ctx.no("empty", "Write something first.");
    if (String(text).length > MAX_INPUT) throw ctx.no("long", "That is too long to enhance.");
    const blocked = account()?.blocked?.(); if (blocked) throw ctx.no("blocked", ctx.S.faults.find((f) => f.id === blocked)?.t || "Claude can’t be used just now.");
    let repo; try { repo = new Repo(p.repos.filter((r) => !r.missing)); } catch { throw ctx.no("missing", "The project’s folder isn’t there."); }
    const items = chat && ctx.chats.get(chat) ? ctx.chats.get(chat).items : [];
    runs.set(k, run(k, { project, chat }, repo, { name: p.name, about: p.about, repo, items, chips, text, answers }, !!answers));
    return {};
  }

  function run(k, to, repo, what, told) {
    const me = { asked: false }, cwd = path.join(dir, "empty"), tmp = path.join(dir, "tmp", `${++runsStarted}`);
    let proc = null, timer = null, over = false, said = "", questions = null;
    const emit = (x) => ctx.emit("enhance", { project: to.project, ...(to.chat ? { chat: to.chat } : {}), ...x });
    const wait = (ms) => { clearTimeout(timer); timer = setTimeout(() => (me.asked ? end() : end({ k: "bad", t: "Claude took too long. Try again." })), ms); timer.unref?.(); };
    function end(last) {
      if (over) return; over = true; clearTimeout(timer); proc?.kill(); if (runs.get(k) === me) runs.delete(k);
      if (last) emit(last);
      fs.rm(tmp, { recursive: true, force: true }, () => {});
    }
    const failed = (err) => { ctx.log(`enhance: ${String(err).slice(-600)}`); end({ k: "bad", t: (err && (kindOf(err) === "offline" ? "No internet. Your words are as they were." : account()?.failed?.(err)?.t)) || "Claude couldn’t do it. Try again." }); };
    function got(m) {
      if (over) return;
      if (m.type === "rate_limit_event") return account()?.usage?.(m);
      if (m.type === "assistant") {
        if (m.error || m.message?.model === "<synthetic>") { said = (m.message?.content || []).map((b) => b.text || "").join("\n") || String(m.error); return; }
        for (const b of m.message?.content || []) if (b.type === "tool_use") emit({ k: "look", t: looking(b.name, b.input) }); else if (b.type === "text" && /<(prompt|ask|clear)/.test(b.text)) emit({ k: "look", t: "Writing" });
        return;
      }
      if (m.type !== "result") return;
      if (m.is_error) return failed([said, m.result, ...(m.errors || [])].filter(Boolean).join("\n") || m.subtype);
      const r = parse(m.result || said);
      if (!r) return end({ k: "bad", t: "Claude gave nothing back." });
      if (r.clear) return end({ k: "clear" });
      if (r.questions) {
        if (told) return end({ k: "bad", t: "Claude asked again instead of writing. Try again." });
        me.asked = true; questions = r.questions; wait(ASKED); return emit({ k: "ask", questions });
      }
      const c = check(r.text, repo, what.text);
      if (c.dropped.length) ctx.log(`enhance: not in the project: ${c.dropped.join(", ")}`);
      end(c.text && c.text !== what.text.trim() ? { k: "done", t: c.text } : { k: "clear" });
    }
    me.end = end;
    me.answer = (answers) => { me.asked = false; told = true; wait(TIMEOUT); emit({ k: "look", t: "Writing" }); proc.send([{ type: "text", text: answered(answers) }]); };

    (async () => {
      const bin = account()?.bin?.() || findClaude(opt.bin); if (!bin) return end({ k: "bad", t: "Claude Code isn’t installed." });
      fs.mkdirSync(cwd, { recursive: true, mode: 0o700 });
      const mcp = { [SERVER]: { command: process.execPath, args: [path.join(__dirname, "repo-mcp.js")], env: { ELECTRON_RUN_AS_NODE: "1", KURAL_REPOS: JSON.stringify(repo.mounts), KURAL_REPO_MAX_CALLS: String(MAX_CALLS) } } };
      const only = (tool) => OURS.test(String(tool));
      proc = new Claude({ bin, cwd, tmp, trusted: true, mcp, model: opt.enhanceModel || "sonnet", effort: "low", tools: [], persist: false,
        system: fs.readFileSync(path.join(__dirname, "system-prompt.md"), "utf8"), env: { ...opt.env, ENABLE_TOOL_SEARCH: "false" },
        args: [...(opt.args || []), "--setting-sources", "", "--strict-mcp-config", "--disable-slash-commands"] }, {
        message: got, log: ctx.log,
        pre: async (i) => (only(i.tool_name) ? { decision: "allow" } : { decision: "deny", reason: "Only the three read-only tools for the project." }),
        permission: async (r) => ({ allow: only(r.tool_name) }),
        exit: (x) => { if (!over) failed(x.error || x.stderr); },
      }).start();
      wait(TIMEOUT);
      if (!(await proc.ready)) { if (!over) failed(proc.stderr); return; }
      if (!over) proc.send(message(what));
    })().catch((e) => { ctx.log(`enhance: ${e.stack}`); end({ k: "bad", t: "Kural couldn’t do it." }); });
    emit({ k: "look", t: "Reading your request" });
    return me;
  }

  return {
    handlers: {
      "enhance.start": start,
      "enhance.stop": ({ project, chat }) => { runs.get(key(project, chat))?.end(); return {}; },
    },
    stop() { for (const r of [...runs.values()]) r.end(); },
  };
};
Object.assign(module.exports, { looking, attached, message });
