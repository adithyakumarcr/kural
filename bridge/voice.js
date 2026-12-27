// What he says, done in the editor: back, next error, scroll, close (nav), and the names he may mean (names). The host understood the
// words; here is only the doing. Nothing goes into a terminal from here, and no task or debugger starts; closing a file with unsaved text asks him, as always.
const vscode = require("vscode");
const { pathOf, uriOf } = require("./paths");

const run = (...a) => vscode.commands.executeCommand(...a), MOST = 400;
const KINDS = ["file", "module", "namespace", "package", "class", "method", "property", "field", "constructor", "enum", "interface", "function", "variable", "constant", "string", "number", "boolean", "array", "object", "key", "null", "enum member", "struct", "event", "operator", "type"];
const TOO_SMALL = new Set([14, 15, 16, 17, 18, 19, 20]);         // the values in a JSON file and the like
// where no language extension knows the file: what looks like the beginning of something with a name
const LOOKS = [
  [/^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:def|function\*?|fn|func|sub|proc)\s+([A-Za-z_$][\w$]*)/, "function"], [/^\s*(?:export\s+)?(?:default\s+)?(?:abstract\s+|final\s+|public\s+)*(?:class|struct|interface|enum|trait|type|namespace)\s+([A-Za-z_$][\w$]*)/, "class"],
  [/^\s*(?:export\s+)?(?:const|let|var|static|final)\s+(?:[A-Za-z_][\w<>:*&]*\s+)?([A-Za-z_$][\w$]*)\s*[=:;]/, "variable"], [/^\s*(?:self|this)\.([A-Za-z_]\w*)\s*=[^=]/, "field"], [/^([A-Za-z_]\w*)\s*(?::[^=]+)?=[^=]/, "variable"],
  [/^\s*(?:[A-Za-z_][\w:<>*&]*\s+)+\*?([A-Za-z_]\w*)\s*\([^;]*\)\s*(?:const\s*)?\{?\s*$/, "function"], [/^\s*(?:static\s+|async\s+)*([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*\{\s*$/, "method"], [/^#{1,6}\s+(.+?)\s*#*$/, "heading"],
];
const NOT = new Set(["if", "for", "while", "switch", "catch", "return", "else", "with", "do", "try", "case"]);
function guessed(text) {
  const out = [], had = new Set();
  text.split("\n", 20000).forEach((l, i) => { if (l.length > 400) return; for (const [re, kind] of LOOKS) { const m = re.exec(l); if (!m) continue; if (!NOT.has(m[1]) && !had.has(m[1])) { had.add(m[1]); out.push({ t: m[1].slice(0, 100), line: i + 1, kind }); } break; } });
  return out.slice(0, MOST);
}
/** No language extension answers for the project: the names in its files, read as text. words: all of them are in the name. */
const CODE = "**/*.{py,js,mjs,cjs,ts,tsx,jsx,vue,c,h,cc,cpp,hpp,cs,java,kt,go,rs,rb,php,swift,lua,sh,scala,dart}", AWAY = "**/{node_modules,.git,dist,build,out,target,.venv,venv,__pycache__}/**";
async function inFiles(words, ms = 2500) {
  const end = Date.now() + ms, out = [], files = await vscode.workspace.findFiles(CODE, AWAY, 3000);
  for (let i = 0; i < files.length && Date.now() < end && out.length < 50; i += 20) await Promise.all(files.slice(i, i + 20).map(async (uri) => {
    const path = pathOf(uri), b = path && await Promise.resolve(vscode.workspace.fs.readFile(uri)).catch(() => null); if (!b || b.length > 5e5) return;
    for (const x of guessed(Buffer.from(b).toString("utf8"))) { const n = x.t.toLowerCase().replace(/[^a-z0-9]/g, ""); if (x.kind !== "heading" && words.every((w) => n.includes(w))) out.push({ ...x, path }); }
  })); return out;
}
/** The names in a file, nested ones too: {t, line, to, kind}. */
function flat(list, out = []) {
  for (const s of list || []) {
    if (out.length >= MOST) break; const r = s.range || s.location?.range, at = (s.selectionRange || r)?.start.line; if (at === undefined) continue;
    if (!TOO_SMALL.has(s.kind)) out.push({ t: s.name, line: at + 1, to: r.end.line + 1, kind: KINDS[s.kind] || "" }); flat(s.children, out);
  }
  return out;
}
const slow = (p, ms) => Promise.race([Promise.resolve(p).catch(() => null), new Promise((r) => setTimeout(r, ms, null))]);

const NEVER = /terminal|sendSequence|tasks?\.|debug|runCommands|testing\.|notebook|extension|remote|tunnel|developer|devtools|reload|quit|closeWindow|newWindow|openFolder|addRoot|removeRoot|workspaces?\.|trust|sync|profile|update|telemetry|chat|copilot|mcp|issue|^_|^(type|paste|cut|default:)|\.exec|shell|git\.(push|publish|force|clean|deleteBranch|deleteTag|deleteRemote|reset|undo|rebase|clone|init)/i;
const OWN = /^(workbench\.action\.|workbench\.view\.|editor\.(action|fold|unfold|toggle)|editor\.)/, HARMLESS = /^(workbench\.view\.|workbench\.action\.(navigate|focus|toggle|quickOpen|goto|gotoSymbol|showAll|split|move|next|previous|openNext|openPrevious|pin|unpin|zoom|increase|decrease|evenEditor|maximize|minimize|closeActiveEditor|files\.(save|newUntitled))|editor\.(fold|unfold|toggle)|editor\.action\.(goTo|reveal|peek|show|toggle(?!.*Comment)|marker|wordHighlight|selectAll|find|start|next|previous|format|comment|smart))/;
const readable = (id) => id.replace(/^(workbench|editor)\.(action|view)?\.?/, "").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[._-]+/g, " ").toLowerCase(); let known = null;

module.exports = (send) => {
  const file = () => { const e = vscode.window.activeTextEditor; return e && e.document.uri.scheme !== "comment" ? e : null; };
  const go = (e, line) => { const p = new vscode.Position(line, 0); e.selection = new vscode.Selection(p, p); e.revealRange(new vscode.Range(p, p), vscode.TextEditorRevealType.InCenterIfOutsideViewport); };
  /** The next or the last problem from where he is, through all files of the project. Errors; warnings only where there is no error. */
  async function error(step) {
    const all = vscode.languages.getDiagnostics().flatMap(([uri, l]) => { const path = pathOf(uri); return path ? l.filter((d) => d.severity <= 1).map((d) => ({ path, uri, d, line: d.range.start.line, col: d.range.start.character })) : []; }), bad = all.filter((x) => x.d.severity === 0), l = bad.length ? bad : all; if (!l.length) return { ok: false, t: "There are no errors." };
    const order = (a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : a.line - b.line || a.col - b.col); l.sort(order); const e = file(), here = e && { path: pathOf(e.document.uri), line: e.selection.active.line, col: e.selection.active.character };
    let x; if (!here?.path) x = step > 0 ? l[0] : l.at(-1); else if (step > 0) x = l.find((y) => order(y, here) > 0) || l[0]; else x = l.findLast((y) => order(y, here) < 0) || l.at(-1);
    await run("vscode.open", x.uri, { preview: false, selection: new vscode.Range(x.d.range.start, x.d.range.start) }); return { ok: true, t: `${x.path.split("/").pop()}, line ${x.line + 1}: ${String(x.d.message).split("\n")[0].slice(0, 200)}` };
  }
  const NAV = {
    back: () => run("workbench.action.navigateBack"), forward: () => run("workbench.action.navigateForward"), lastEdit: () => run("workbench.action.navigateToLastEditLocation"), nextError: () => error(1), prevError: () => error(-1),
    down: () => file() ? run("editorScroll", { to: "down", by: "halfPage", value: 1, revealCursor: false }) : NONE, up: () => file() ? run("editorScroll", { to: "up", by: "halfPage", value: 1, revealCursor: false }) : NONE,
    top: () => { const e = file(); if (!e) return NONE; go(e, 0); }, end: () => { const e = file(); if (!e) return NONE; go(e, Math.max(0, e.document.lineCount - 1)); },
    async closeTab() { const t = vscode.window.tabGroups.activeTabGroup?.activeTab; if (!t) return NONE; await vscode.window.tabGroups.close(t); }, nextTab: () => run("workbench.action.nextEditor"), prevTab: () => run("workbench.action.previousEditor"),
    save: () => run("workbench.action.files.save"), definition: () => (file() ? run("editor.action.revealDefinition") : NONE), references: () => (file() ? run("editor.action.goToReferences") : NONE),
    sidebar: () => run("workbench.action.toggleSidebarVisibility"), panel: () => run("workbench.action.togglePanel"), terminal: () => run("workbench.action.terminal.toggleTerminal"), explorer: () => run("workbench.view.explorer"), scm: () => run("workbench.view.scm"),
    nextChange: () => run("kuralBridge.place.next"), prevChange: () => run("kuralBridge.place.previous"), keep: () => run("kuralBridge.place.keep"), undo: () => run("kuralBridge.place.undo"),
    search: (q) => run("workbench.action.findInFiles", { query: q || "", triggerSearch: !!q }),
    async command(id) { const own = /^voice:(\w+)(?: (.+))?$/.exec(id); if (own) return Object.hasOwn(MINE, own[1]) ? MINE[own[1]](own[2]) : { ok: false, t: "Voice may not do that." }; const c = (await commands()).find((x) => x.id === id); if (!c) return { ok: false, t: "Voice may not do that." }; await run(id); },
  }, NONE = { ok: false, t: "No file is open." };
  /** What the host asks for by itself, never the quick model: it is not in the list of commands. Before "delete" he has said yes. */
  const MINE = {
    splitRight: () => run("workbench.action.splitEditorRight"), splitDown: () => run("workbench.action.splitEditorDown"),
    async folder(p) { const uri = uriOf(p); if (!uri) return GONE; await run("revealInExplorer", uri); await run("list.expand"); },
    async delete(p) {
      const uri = uriOf(p); if (!uri || !p.includes("/")) return GONE; if (vscode.workspace.textDocuments.some((d) => d.isDirty && d.uri.fsPath === uri.fsPath)) return { ok: false, t: "This file has changes that are not saved. Save it first." };
      const s = await Promise.resolve(vscode.workspace.fs.stat(uri)).catch(() => null); if (!s) return GONE; if (s.type & vscode.FileType.Directory) return { ok: false, t: "That is a folder." }; await vscode.workspace.fs.delete(uri, { useTrash: true });
    },
  }, GONE = { ok: false, t: "That is not there any more." };

  /** The editor's commands with the words he would use. Not: whatever types, runs or debugs something, or changes extensions and Kural itself. yes: ask him first. */
  async function commands() {
    if (known && Date.now() - known.at < 60000) return known.l; const titles = new Map(); for (const x of vscode.extensions.all) for (const c of x.packageJSON?.contributes?.commands || []) titles.set(c.command, [c.category, typeof c.title === "string" ? c.title : c.title?.value].filter((t) => t && !t.startsWith("%")).join(": "));
    const l = (await vscode.commands.getCommands(true)).filter((id) => !NEVER.test(id) && (OWN.test(id) || titles.get(id))).map((id) => ({ id, t: titles.get(id) || readable(id), yes: !HARMLESS.test(id) })); known = { l, at: Date.now() }; return l;
  }
  const messages = {
    async commands({ r, q }) {
      const w = String(q).toLowerCase().split(/[^a-z0-9]+/).filter((x) => x.length > 2 && !/^(the|and|this|that|all|open|show|please)$/.test(x)), l = (await commands()).map((c) => { const t = c.t.toLowerCase(); return { c, n: w.filter((x) => t.includes(x)).length - t.length / 400 }; }).filter((x) => x.n > 0.4).sort((a, b) => b.n - a.n);
      send("done", { r, ok: true, v: l.slice(0, 20).map((x) => x.c) });
    },
    async nav({ r, what, q }) {
      let a; try { a = await NAV[what]?.(q); } catch { a = { ok: false, t: "That didn’t work." }; } const ok = a?.ok !== false; send("done", { r, ok, v: { t: a?.t || "" } });
    },
    async names({ r, q }) {
      const e = file(), path = e ? pathOf(e.document.uri) : ""; let list = [];
      if (q) {      // "gas valve": language extensions know it as gasvalve, gas_valve or by its longest word
        const w = q.toLowerCase().split(/\s+/).filter(Boolean), ask = [...new Set([w.join(""), w.join("_"), [...w].sort((a, b) => b.length - a.length)[0]])], had = new Set();
        for (const l of await Promise.all(ask.map((x) => slow(run("vscode.executeWorkspaceSymbolProvider", x), 1000)))) for (const s of l || []) { const p = pathOf(s.location?.uri), line = (s.location?.range?.start.line ?? 0) + 1, k = `${p} ${line} ${s.name}`; if (!p || had.has(k) || list.length >= MOST) continue; had.add(k); list.push({ t: s.name, path: p, line, kind: KINDS[s.kind] || "" }); }
        if (!list.length) list = await inFiles(w).catch(() => []);
      } else if (path) { list = flat(await slow(run("vscode.executeDocumentSymbolProvider", e.document.uri), 1000)); if (!list.length) list = guessed(e.document.getText()); list = list.map((x) => ({ ...x, path })); }
      send("done", { r, ok: true, v: { path, list, lines: e ? e.document.lineCount : 0 } });
    },
  };
  return { messages };
};
module.exports.guessed = guessed; module.exports.flat = flat;
