// A file he has unsaved text in can change on disk: a command, another program, Claude. VS Code only compares time and size,
// so a change of the same length would be written over without a word, by his own Ctrl+S too. So the bridge keeps what each
// editor had read and compares the CONTENT: as soon as the disk differs, it is merged into the editor. Where both changed
// the same lines nothing is written: VS Code is told the file is newer, so every way of saving (Ctrl+S, Save All, auto
// save, the closing box) refuses and asks. Nothing here ever reverts an editor: what he typed stays in it.
// "Telling VS Code" is the command _kural.disk (scripts/app/package.py): it sets, for one named file, what the editor
// knows of the disk. It needs no editor in front, so the keyboard stays where it is.
const vscode = require("vscode"), path = require("path"), ui = require("./ui");
// app/host's three-way merge: beside bridge/ in the repository, elsewhere in the finished program
const { merge, lines, ops, fine, ends } = (() => { try { return require("../app/host/changes/merge"); } catch { return require("../../kural/app/host/changes/merge"); } })();

const latin = (bytes) => Buffer.from(bytes).toString("latin1");       // one character per byte: any encoding survives
const lf = (t) => t.replace(/\r\n/g, "\n");
/** null: there is no file. Anything else that keeps it from being read is an error: then nothing is saved. */
async function onDisk(uri) {
  try { return latin(await vscode.workspace.fs.readFile(uri)); } catch (e) { if (e.code === "FileNotFound") return null; throw e; }
}
/** The file's time and size (asked BEFORE it is read: a change in between counts as newer) and what is in it. */
async function read(uri) {
  const stat = await vscode.workspace.fs.stat(uri).then((s) => s, () => null);
  return { stat, disk: await onDisk(uri) };
}
const inEditor = async (doc) => latin(await vscode.workspace.encode(doc.getText(), { encoding: doc.encoding }));
const decode = (doc, text) => vscode.workspace.decode(Buffer.from(text, "latin1"), { encoding: doc.encoding });
const CLASH = "kuralBridge.clash", LOOK_MS = 700, CALM_MS = 1500;

/** The editor's text made into `text` by changing only what differs, so the cursor stays with its own line. */
function edits(doc, text) {
  const now = doc.getText(), eol = doc.eol === 2 ? "\r\n" : "\n", a = lines(now), at = [0];
  for (const l of a) at.push(at.at(-1) + l.length);
  return fine(ops(a, lines(text.replace(/\r?\n/g, eol)))).map((o) => {
    const from = at[o.s], to = at[o.e], put = o.l.join("");
    const [i, j] = ends(now.slice(from, to), put);
    return { range: new vscode.Range(doc.positionAt(from + i), doc.positionAt(to - j)), text: put.slice(i, put.length - j) };
  });
}
/** The one way Kural puts text into an open editor: false, and nothing changed, if he typed since `version`. */
async function put(doc, text, version) {
  if (doc.version !== version || doc.isClosed) return false;
  const e = new vscode.WorkspaceEdit(), list = edits(doc, text);
  // VS Code makes an edit in the editor in front smaller by itself and cuts emoji in half; one that says something about itself it takes as it is
  for (const x of list) e.replace(doc.uri, x.range, x.text, /[\ud800-\udfff]/.test(doc.getText(x.range) + x.text) ? { label: "Kural", needsConfirmation: false } : undefined);
  return !list.length || vscode.workspace.applyEdit(e);
}
/** What the editor knows of the file on disk. null: "newer than anything you know", and it refuses to write. true: read it again, if nothing in the editor is unsaved. */
async function seen(doc, stat) {
  try { return (await vscode.commands.executeCommand("_kural.disk", doc.uri, stat && stat !== true ? { mtime: stat.mtime, size: stat.size } : stat)) === true; } catch { return false; }
}

module.exports = (context, { virtual, changed = () => {} }) => {
  const base = new Map();      // uri -> the file as this editor last had it from disk, or wrote it
  const clash = new Map();     // uri -> what is on disk, when it couldn't be merged into his text
  const busy = new Map();      // uri -> the look that is waiting or running
  const asking = new Map();    // uri -> what takes its open question away
  const overs = new Map();     // uri -> its question is over: answered, and what he chose is done
  const refused = new Map();   // uri -> the same for a save VS Code just refused
  const reads = new Map();     // uri -> what was on disk when he chose Compare
  const waits = new Map();     // the files whose question waits until he doesn't type any more -> {now(): he wants to save, over: it was answered}
  const during = new Map();    // uri -> what the editor held since a save of it began: one of these is what gets written
  const tidy = new Map();      // uri -> his text when the save of it began, and when that was
  let typed = 0, gone = false;      // when he last typed, in any file; this window's bridge has ended
  let line = Promise.resolve();      // one file after the other, never two at once
  const key = (doc) => doc.uri.toString(), name = (doc) => path.basename(doc.uri.fsPath);
  const open = () => vscode.workspace.textDocuments.filter((d) => d.uri.scheme === "file");

  const mark = () => { const d = vscode.window.activeTextEditor?.document; vscode.commands.executeCommand("setContext", CLASH, !!d && clash.has(key(d))); };
  function settled(doc, answered) { reads.delete(key(doc)); if (clash.delete(key(doc))) { asking.get(key(doc))?.cancel(); mark(); changed(); if (!answered) closeCompares(doc, Date.now() - typed < CALM_MS); } }      // (after his answer the save closes it)
  // one compare for one file, and an answered question leaves none behind
  const title = (doc) => `${name(doc)}: on disk ↔ your unsaved text`;
  const compares = (doc) => (vscode.window.tabGroups?.all || []).flatMap((g) => g.tabs).filter((t) => t.label === title(doc) && t.input?.modified?.toString() === key(doc));
  /** The keyboard goes back into his file when it was in the compare. types: one he sees stays, his next letter would go nowhere. */
  async function closeCompares(doc, types) {
    const old = compares(doc).filter((t) => !types || !t.isActive), front = old.some((t) => t.isActive && t.group.isActive); if (!old.length) return;
    try {
      await vscode.window.tabGroups.close(old, true); if (!front) return;
      const at = vscode.window.tabGroups.all.find((g) => g.tabs.some((t) => t.input?.uri?.toString() === key(doc)));
      await vscode.window.showTextDocument(doc.uri, { preview: false, ...(at ? { viewColumn: at.viewColumn } : {}) });
    } catch { /* it stays */ }
  }
  async function note(doc) {
    if (doc.uri.scheme !== "file" || doc.isDirty) return;
    // taken only when disk and editor say the same: VS Code calls the first key he types "not dirty yet". The editor's
    // text is taken NOW: a file VS Code creates and edits at once has other words by the time the disk is read
    const text = doc.getText(), now = latin(await vscode.workspace.encode(text, { encoding: doc.encoding }));
    try { const disk = await onDisk(doc.uri); if (disk !== null && lf(disk) === lf(now)) { base.set(key(doc), disk); settled(doc); } } catch { /* the one before stays */ }
  }

  /** What he types while it is saved. A save that failed never says that it is over: after half a minute nobody waits for it any more. */
  function meanwhile(doc) {
    const l = during.get(key(doc)); if (!l) return; if (Date.now() - l.at > 30000) return void during.delete(key(doc));
    const t = doc.getText(); l.push(t); while (l.length > 2 && l.length * t.length > 2e7) l.splice(1, 1);
  }
  /** A save is over. When he typed on meanwhile the editor is unsaved again and has other words than the file: without this the
      bridge would take his own save for a change by somebody else, and ask him about it. */
  async function wrote(doc) {
    const k = key(doc), held = during.get(k) || []; during.delete(k); if (!doc.isDirty) return note(doc);
    try {
      const disk = await onDisk(doc.uri); if (disk === null) return;
      for (const t of held.reverse()) if (lf(latin(await vscode.workspace.encode(t, { encoding: doc.encoding }))) === lf(disk)) { base.set(k, disk); return; }
    } catch { /* the one before stays */ }
  }

  /** One that is open never shows an older text of the disk. It is changed where it stands: nothing comes to the front while he types. */
  async function renew(doc, disk) { for (const t of compares(doc)) virtual.renew(t.input.original, await decode(doc, disk)); }
  async function compare(doc, disk) {
    const left = compares(doc)[0]?.input.original || virtual(name(doc), await decode(doc, disk));
    reads.set(key(doc), disk); await vscode.commands.executeCommand("vscode.diff", left, doc.uri, title(doc), { preview: false });
  }
  const sameLines = (doc) => `${name(doc)} was changed on disk in the same lines as your unsaved text, so nothing was saved and nothing was changed.`;
  const deleted = (doc) => `${name(doc)} was deleted on disk while you have unsaved text in it, so Kural didn’t save it.`;
  const saves = async (doc) => { await doc.save(); if (!doc.isDirty) await closeCompares(doc); };
  /** The file is gone: VS Code writes it anew. Without the mark of a clash: when its place can't be written, VS Code says why, and this isn't asked again and again. */
  const anew = async (doc) => { await seen(doc, { mtime: 0, size: 0 }); await saves(doc); };
  /** One question for one file, however he came to it. No compare opens by itself: it would take his typing. The one he chose is his to read, without a question over it. */
  async function question(doc, disk, show) {
    const k = key(doc), stood = asking.has(k); await renew(doc, disk); const w = waits.get(k); if (stood && !asking.has(k)) return overs.get(k);
    if (show && w) { w.now(); return w.over; }
    if (asking.has(k)) return show && ui.own() ? vscode.commands.executeCommand("notifications.showList") : undefined;      // the page's comes by itself: the list would only take the keyboard
    let over; const asks = new Promise((r) => { over = r; }); overs.set(k, asks);
    try {
      let a; asking.set(k, null);
      try {
        // it comes by itself: never in the middle of his typing, his next key would answer it
        if (!show) {
          await new Promise((go) => {
            const end = () => { clearInterval(t); waits.delete(k); go(); }, t = setInterval(() => { if (Date.now() - typed >= CALM_MS) end(); }, 100);
            waits.set(k, { over: asks, end, now: () => { show = true; end(); } });
          });
          if (gone || doc.isClosed || !clash.has(k)) return;
          disk = clash.get(k);
        }
        const end = new vscode.CancellationTokenSource(); asking.set(k, end);      // from now on: a clash that was over while it waited doesn't take away the question about the next one
        // after a new start nobody knows what the file was before both changed it
        const all = base.has(k) ? "" : " Save my text also takes back everything else that changed on disk.";
        a = await ui.put(`${sameLines(doc)}${all} To read both texts first, choose Compare, then save again.`, ["Save my text", "Use the file on disk", "Compare"], !show, end.token);
      } finally { asking.delete(k); }
      if (!a || doc.isClosed) return;
      if (!clash.has(k)) return a === "Save my text" && doc.isDirty ? await saves(doc) : undefined;      // the disk is as it was again
      if (a === "Compare") return await compare(doc, clash.get(k));
      const version = doc.version, now = await read(doc.uri);
      // it changed again while he read: his answer was about the older text, so he is asked about the new one
      if (now.disk !== disk && now.disk !== null) { clash.set(k, now.disk); return await question(doc, now.disk, show); }
      if (now.disk !== disk) return a === "Save my text" ? await anew(doc) : void ui.say(deleted(doc), true);
      // his text wins only where both changed the same lines: what changed elsewhere in the file stays
      const text = a === "Use the file on disk" ? disk : base.has(k) ? merge(base.get(k), await inEditor(doc), disk).text : null;
      if (text !== null && !(await put(doc, await decode(doc, text), version))) return doc.isClosed ? undefined : await question(doc, disk, false);      // he typed just now
      if (!(await seen(doc, now.stat))) return;
      base.set(k, disk); settled(doc, true); await saves(doc);
    } finally { over(); if (overs.get(k) === asks) overs.delete(k); }
  }
  /** Asked once for each new text on disk. */
  async function clashes(doc, disk) {
    const again = clash.get(key(doc)) === disk;
    clash.set(key(doc), disk); await seen(doc, null);
    if (again) return;
    mark(); changed();
    question(doc, disk, false);
  }

  /** "" when editor and disk agree on everything he didn't change himself, else the one sentence why not. */
  async function look(doc) {
    const unsaved = `${name(doc)} has text that is not saved. Save it, then try again.`;
    // he took his text back himself: VS Code would go on showing what the disk was before
    if (!doc.isDirty || doc.isClosed) { if (!doc.isClosed && clash.has(key(doc))) await seen(doc, true); settled(doc); return ""; }
    try {
      const version = doc.version, was = base.get(key(doc)), { stat, disk } = await read(doc.uri);
      if (disk === null) return deleted(doc);
      if (disk === was) { if ((clash.has(key(doc)) || refused.has(key(doc))) && (await seen(doc, stat))) settled(doc); return ""; }      // (refused: only the time of the file is another one, else it would be refused again and again)
      const mine = await inEditor(doc);
      if (was === undefined && disk !== mine) return unsaved;      // never seen as it was read: nothing to compare with, so nothing is done
      const m = disk === mine ? { text: disk, clash: 0 } : merge(was, mine, disk);
      if (m.clash) { await clashes(doc, disk); return sameLines(doc); }
      if (!(await put(doc, await decode(doc, m.text), version))) return unsaved;      // he typed just now: at the next look
      if (!(await seen(doc, stat))) return unsaved;
      base.set(key(doc), disk); settled(doc); return "";
    } catch { return unsaved; }
  }
  function check(doc) {
    const k = key(doc), next = (line = line.then(() => look(doc)));
    busy.set(k, next); next.finally(() => { if (busy.get(k) === next) busy.delete(k); });
    return next;
  }
  const timer = setInterval(() => { for (const d of open()) if ((d.isDirty || clash.has(key(d))) && !busy.has(key(d))) check(d); }, LOOK_MS);
  timer.unref?.();

  /** His Ctrl+S on a file in clash (package.json), or a save VS Code just refused (scripts/app/package.py): File: Save
      All, the closing box, auto save (reason 2 to 4: then nothing asks over the compare he reads). A file that is deleted is written anew, as
      VS Code does: there is nothing to ask about. */
  async function ask(uri, reason) {
    const doc = typeof uri === "string" ? open().find((d) => key(d) === uri) : vscode.window.activeTextEditor?.document, k = doc && key(doc); if (!doc) return;
    const now = reason > 1 && clash.has(k) ? clash.get(k) : await onDisk(doc.uri).catch(() => undefined);
    if (overs.has(k) && !asking.has(k)) return overs.get(k);      // he answered while this read: what he chose is being done, it isn't asked twice
    if (now === null) return anew(doc);
    // Kural was started again in between: VS Code still refuses, this bridge has to learn why. Else he could never save, without a word
    if (!clash.has(k)) { if (!doc.isDirty) return; if (now === undefined) throw new Error(`${name(doc)} can’t be read`); /* then VS Code says it */ if (typeof uri !== "string" || (base.has(k) && !(await check(doc)))) return saves(doc); clash.set(k, now); mark(); changed(); }      // (the disk changed in the very moment of the save, elsewhere in the file: both are in the editor now)
    if (reason > 1 && reads.get(k) === clash.get(k) && compares(doc).length) return;
    return question(doc, clash.get(k), !(reason > 1));
  }
  context.subscriptions.push(
    { dispose: () => { gone = true; clearInterval(timer); for (const w of [...waits.values()]) w.end(); } },
    vscode.workspace.onDidOpenTextDocument(note), vscode.workspace.onDidSaveTextDocument(wrote), vscode.workspace.onDidChangeTextDocument((e) => { if (e.document.uri.scheme === "file") typed = Date.now(); meanwhile(e.document); note(e.document); }),
    vscode.workspace.onDidCloseTextDocument((d) => { base.delete(key(d)); during.delete(key(d)); settled(d); }),
    vscode.window.onDidChangeTextEditorSelection((e) => { if (e.kind !== undefined) tidy.delete(key(e.textEditor.document)); }),      // he types, or moves the cursor, while it is saved: then his words may be among it
    vscode.window.onDidChangeActiveTextEditor(mark),
    vscode.commands.registerCommand("kuralBridge.clashSave", (uri, reason) => {
      if (typeof uri !== "string") return ask(uri, reason);
      const p = ask(uri, reason).then(() => overs.get(uri)).finally(() => { if (refused.get(uri) === p) refused.delete(uri); }); refused.set(uri, p); return p;      // (its question may stand already)
    }),
    // Closing waits for his answer (scripts/app/package.py): which of these files have a question now (saved: because a save was just refused), and with wait, once all are answered
    vscode.commands.registerCommand("kuralBridge.clashOver", (l, saved, wait) => {
      const all = saved ? refused : overs, on = l.filter((k) => all.has(k)); if (!wait) return on;
      for (const k of on) waits.get(k)?.now(); return Promise.allSettled(on.map((k) => all.get(k))).then(() => on);
    }),
    // a save that came before the timer looked
    vscode.workspace.onWillSaveTextDocument((e) => {
      const doc = e.document, was = base.get(key(doc)); if (doc.uri.scheme === "file") { during.set(key(doc), Object.assign([doc.getText()], { at: Date.now() })); tidy.set(key(doc), { before: doc.getText(), at: Date.now() }); }
      if (doc.uri.scheme !== "file" || was === undefined) return;
      e.waitUntil((async () => {
        const version = doc.version, { stat, disk } = await read(doc.uri); if (disk === null || disk === was) return []; tidy.delete(key(doc));      // not only VS Code changes the text now
        const m = merge(was, await inEditor(doc), disk);
        if (m.clash) { await clashes(doc, disk); return []; }
        if ((await put(doc, await decode(doc, m.text), version)) && (await seen(doc, stat))) base.set(key(doc), disk); else await seen(doc, null);
        return [];
      })());
    }),
  );
  vscode.workspace.textDocuments.forEach(note);

  return {
    /** A save is over: {before, at} when VS Code itself changed the text on the way (format on save), and nobody else did. */
    tidied(doc) { const t = tidy.get(key(doc)); tidy.delete(key(doc)); return t && !doc.isDirty && /^utf-?8$/i.test(doc.encoding || "") && t.before.length < 1e6 && t.before !== doc.getText() ? t : {}; },
    /** The file on disk is not what the editor shows: marks would stand on the wrong lines. */
    stale: (uri) => clash.has(uri.toString()),
    /** For Kural's own saves. "" when what he had typed is in the file, else why it isn't. While he types on it may take a few tries. */
    async save(doc) {
      for (let why, end = Date.now() + 5000; ; await new Promise((r) => setTimeout(r, 120))) {
        why = await check(doc); if (!why && (!doc.isDirty || (await doc.save()))) return "";
        if (clash.has(key(doc)) || Date.now() > end || Date.now() - typed > CALM_MS) return why || `${name(doc)} has text that is not saved. Save it, then try again.`;
      }
    },
  };
};
