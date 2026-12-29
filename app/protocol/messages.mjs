// Every message between Kural's page (ui), the host, the frame and the bridge. ONLY THE LEAD CHANGES THIS FILE.
// README.md beside it says how they work together. A message that is not here is refused: check().
//
// Types: s text, n number, b yes/no, o object, a list, any. "?" behind it: may be missing. "x|y": one of these words.
// Ids: project "p-…", chat "c-…", item "i-…". A file is always "<repo id>/<path in the repo>", with "/" on every system.

const MODE = "agent|plan|auto";

// ---------- page -> host. Each one is answered: {ok: true, ...} or {ok: false, why, t} (t = a sentence for the user)
export const ACTIONS = {
  // the app
  "app.hello": {},                                          // -> {state}: everything but the items of the chats. Then events follow
  "look.set": { set: "o" },                                 // {mode: dark|light|system, accent, hue, ui, code, size, zoom, tone, theme}
  "prefs.set": { set: "o" },
  "place.set": { set: "o" },                                // where he is: {projectId, chatId, page, right, wide}. Comes back at the next start. shown: [the chats on his screen right now], only they count as seen
  "notice.close": { id: "s" },
  "fault.act": { id: "s" },                                 // the button of a fault ("Sign in", "Try again")

  // projects
  "project.add": { folders: "a", name: "s?" },              // absolute folders -> {id}. A folder with several Git repos inside becomes several repos
  "project.set": { id: "s", set: "o" },                     // {name, color, tint: 0-8 (0: none), about, lastPage, closed, off, repos: [{id, access}]}
  "project.addRepo": { id: "s", folder: "s" },
  "project.removeRepo": { id: "s", repo: "s" },             // only out of the project. The folder stays
  "project.putBack": { id: "s", repo: "s" },                // Undo of a folder taken out: its place and access as before
  "project.look": { id: "s" },                              // Try again: are its folders there now -> {there}. At most 3 s, also when the drive doesn't answer
  "repo.find": { id: "s", repo: "s", dir: "s", force: "b?" },            // a folder that isn't where it was: its new place, only when it is the same repository. Chats and changes go on there. why "ask": branches of the chats aren't in it, force takes it anyway
  "project.close": { id: "s" },                             // off the tabs, its apps stop, its Code ends. Its chats, folders and what it remembers stay, a chat that works goes on. The list of projects still has it: opening it there clears `closed`
  "project.cloneStop": {},                                  // Cancel: what was made is taken away again, and project.clone answers {ok: false, why: "stopped"}
  "project.clone": { url: "s", into: "s" },                 // git clone into a new folder in `into` -> {folder}. How far: state.clone. https and ssh addresses, no other
  "project.trust": { id: "s", yes: "b", repo: "s?" },                   // "Do you trust the authors?" for every folder of the project that has no answer yet, or again from Manage project
  "project.tabs": { ids: "a" },                             // the order of the tabs on top

  // chats
  "chat.new": { project: "s", mode: MODE + "?", draft: "o?", role: "s?" },   // -> {id}. role: "New chat as ..."
  "chat.open": { id: "s" },                                 // -> {chat, n}: with all items. n = number of its last event
  "chat.set": { id: "s", set: "o" },                        // {title, folder, pinned, closed, seen, mode, model, effort: low | medium | high | xhigh | max or one of ChatGPT's, ultra: Ultracode, draft: {text, chips, n}, device: a device's id or "", role: a role's id or "", commit: {msg: {repo: text}, branch}: what he began on the commit page}. n: the number of the host's last draft (dn) the page has seen; the newest wins
  "chat.send": { id: "s", text: "s", chips: "a?", by: "voice?", keep: "b?" },         // while it works: joins the running answer or waits in the queue
  "agents.stop": { chat: "s", agent: "s?" },                // chat: the one that leads. agent: the chat of one of them; without: all
  "agents.go": { chat: "s" },                               // Continue: all that were stopped or cut off
  "chat.queue": { id: "s", item: "s", text: "s?", chips: "a?" },         // change a waiting message. No text: take it out
  // agents who talk with each other (claude/group.js): item "group" of the chat that leads them
  "group.say": { chat: "s", item: "s", text: "s", to: "s?" },       // his words, next. to: the chat of one of them; an @name at the beginning says it too
  "group.pause": { chat: "s", item: "s" },                  // the one who speaks finishes; nobody after them
  "group.go": { chat: "s", item: "s" },                     // Go on: after a pause, a stop, or when it was done
  "group.stop": { chat: "s", item: "s" },
  "chat.stop": { id: "s" },
  "chat.page": { id: "s" },                                 // "Go on" in the chat: the page they used belongs to the AI again (host/browser)
  "chat.stopCmd": { id: "s", item: "s" },                    // ends one command that runs on in the background, with everything it started
  "chat.goOn": { id: "s" },                                 // after a stop or a cut
  "chat.answer": { id: "s", item: "s", key: "s", words: "s?", held: "b?" },  // a button of an "ask" item, or his own words. held: he held Enter for 1.5 s on a card with what: "robot"; nothing else sends such a command
  "chat.pick": { id: "s", item: "s", answers: "o" },        // a question with several parts: {question: answer | [answers]}
  "chat.build": { id: "s", item: "s" },                     // "Build it" under a plan
  "chat.backTo": { id: "s", item: "s", files: "undo|keep?", force: "b?" },    // everything from this message on goes away. Without `files` and files changed since: {ok: false, why: "ask", files}. A clash with his own lines: why "ask" with t; force: undo anyway
  "chat.resend": { id: "s", item: "s", text: "s", chips: "a?", files: "undo|keep?", force: "b?" },
  "chat.fork": { id: "s", item: "s?", files: "undo|keep?", force: "b?" },  // -> {id}. item: before his message, or up to the end of that answer; without: all. Files changed since: as chat.backTo asks
  "chat.delete": { id: "s" },
  "chat.clear": { project: "s" },                          // every chat and chat folder of the project; one that works is stopped first. -> {left: how many could not be deleted}
  "chat.undelete": { id: "s" },
  "chat.folders": { project: "s", folders: "a" },
  "chat.find": { q: "s", project: "s?" },                   // -> {list: [{id, project, title, line}]}

  // what a chat changed. Only its own lines, never those of other chats or of the user
  "changes.of": { id: "s", soon: "b?" },                    // -> {files: [Change], mine: [paths he changed himself]}. soon: what is known already; then the answer has soon: true (ask again without), or part: how many files there are (these were looked at, ask again). Change.his: true when it holds a correction of his. Change.went: lines of his that went with the file. Change.out: why it can never be in a commit here (ignored by Git, keys, a repository of its own)
  "changes.diff": { id: "s", path: "s", mine: "b?" },       // -> {path, before, after, isNew, gone, binary}: without the chat's lines, and with them. mine: his own lines in the file instead
  "changes.undo": { id: "s", paths: "a?", item: "s?", force: "b?" },  // nothing given: all. Somebody changed a line since: {ok: false, why: "ask", t, path}
  "changes.redo": { id: "s", paths: "a?", item: "s?", force: "b?" },             // a Redo that would take away his own words asks too: why "ask", lost: true
  "changes.viewed": { id: "s", path: "s", on: "b" },
  "changes.note": { id: "s", note: "o" },                   // {id, path, line, old, t}. t "" takes it out
  "changes.sendNotes": { id: "s" },

  // commit, push, pull request: the repos one after another. Progress comes as the "prs" item of the chat
  "commit.plan": { id: "s" },                               // -> {branch, what: commit|push|pr, repos: [{repo, files, msg, base, behind, remote, why, stop: can't be committed (why says it), pr: a pull request is possible, need: what is missing for one, where the server knows them, left: [{path, t}] what stays out}]}
  "commit.run": { id: "s", branch: "s", what: "commit|push|pr", msgs: "o", repos: "a?", typed: "s?" },   // typed: the name of the default branch, as he typed it himself. Without it a commit to main answers {why: "ask"}
  "commit.again": { id: "s", item: "s", repo: "s", what: "push|pr?" },        // one row that was refused, after the reason is gone
  "commit.takeBack": { id: "s", item: "s", repo: "s" },     // the last commit, only while it is not pushed

  // the app of the project, for the preview
  "app.start": { project: "s", app: "s" },
  "app.stop": { project: "s", app: "s" },
  "app.set": { project: "s", app: "s", set: "o" },          // {cmd, url}

  // roles: who answers in a chat, or what an agent is (host/roles). S.roles has all of them
  "role.look": {},                                          // reads the files of the projects again (.kural/roles/*.md)
  "role.save": { id: "s?", role: "o" },                     // -> {id}. role: {name, sign, color, does, instructions, model?}. Without an id a new one
  "role.delete": { id: "s" },                               // one of his own
  "role.putBack": { id: "s" },                              // Undo of that
  "role.hide": { id: "s", on: "b" },                        // one that came with Kural
  "role.reset": { id: "s" },                                // and its text as it came
  "role.accept": { id: "s", sum: "s" },                     // a project's: he has read it. sum: of the text he saw
  "role.keep": { chat: "s" },                               // -> {id}. The one that was made up for this agent becomes his
  "role.share": { id: "s", project: "s", repo: "s" },       // -> {file}. One of his is written into the project: .kural/roles/<name>.md
  "role.write": { words: "s" },                             // -> {role, t?}: "What should it do?", written by the light model. t: it couldn't, these are his own words

  // files of a project
  "files.find": { project: "s", q: "s", max: "n?" },        // -> {list: [path]}, for @ and Ctrl P
  "files.read": { project: "s", path: "s" },                // -> {text} | {binary, size}. A secret file is refused
  "code.run": { project: "s", cmd: "s" },                    // Run beside a command in an answer: in the terminal at the bottom of its Code, a new one only when none is free -> {wait?: it reaches another machine, so it only stands there and his Enter starts it}
  "files.open": { project: "s", path: "s", line: "n?", to: "n?", col: "n?", len: "n?", words: "s?" },  // in Code (through the bridge). col, len: the words to select in that line. words: for the paths "kural:settings" (searched there) and "kural:commands"

  // voice. Off until he turns it on; sound stays on this computer and is never saved. What deletes, commits, runs or allows something needs a spoken yes. Nothing for a machine: that is a held key
  "voice.set": { set: "o" },                                // {on, mic, name, speed}. on: true the first time fetches the files (state.voice says how far)
  "voice.cancel": {},                                       // stops fetching. What is there stays for the next time
  "voice.remove": {},                                       // the files go away (about 1 GB), voice is off
  "voice.start": { id: "s", chat: "s?", project: "s?" },    // a conversation begins: id is the page's. The microphone stays open and every sentence is answered under this id
  "voice.at": { chat: "s?", project: "s?" },                // the chat and the project he is in now, while a conversation goes on
  "voice.done": { r: "n", ok: "b", v: "any?" },             // the page's answer to a "voice.do" with r
  "voice.sound": { id: "s", n: "n", pcm: "any" },           // Int16Array, 16 kHz, mono, 32 ms each, and behind every sample the one the loudspeaker plays
  "voice.end": { id: "s" },                                 // the conversation is over, Kural is quiet
  "voice.pick": { id: "s", n: "n" },                        // one of the numbered choices of "voice.words"
  "voice.sample": { name: "s?", speed: "n?" },              // "Listen" in Settings: one sentence in this voice
  "voice.hush": {},                                         // Kural is quiet at once
  "voice.played": { say: "s", n: "n" },                     // the page has played this piece

  // other computers over SSH: with Kural's own key. The password is used once, to put the key there, and is never kept
  "device.look": { host: "s", port: "n?", name: "s?" },                // -> {print}: the fingerprint it shows, before a password goes anywhere
  "device.add": { name: "s", host: "s", port: "n?", user: "s", password: "s?", print: "s?", moves: "b" },     // -> {id}. No password: a key of his own ssh is used. moves: it can move something (a robot): every command needs the held key
  "device.set": { id: "s", set: "o" },                      // {name, moves}
  "device.setUp": { id: "s", password: "s", print: "s?" },  // puts the key there again
  "device.check": { id: "s" },                              // is it there now -> state.devices
  "device.forget": { id: "s" },                             // its old identity (it was installed new). Then device.look again
  "device.remove": { id: "s" },                             // takes Kural's key off it, too, when it can be reached
  "device.terminal": { id: "s", project: "s?" },            // a terminal on it, in Code
  "device.desktop": { id: "s" },                            // its screen, with the program for remote desktops this computer has. {ok: false, why: "none", t} when it has none

  // new versions of Kural (host/update). They return at once: state.update says how it goes
  "update.check": {},                                       // look now
  "update.install": {},                                     // fetch it, check it, close Kural with the usual questions, put it in place, start again
  "update.stop": {},                                        // stops fetching

  // his own shortcuts for messages (host/shortcuts): state.shortcuts. In a message one is a chip {k: "shortcut", t: name, in: true, data: its text for this message, fill?} whose "/name" stands in the words
  "shortcut.save": { name: "s", text: "s", fill: "b?", was: "s?" },   // -> {name}: as it is kept. was: the name of the one that is changed. fill: {words} in it are places to fill in
  "shortcut.remove": { name: "s" },
  "shortcut.seen": {},                                      // the line about those that came over from 1.x is closed

  // plugins of Claude Code and Codex (host/plugins): the programs' own commands do the work. ai: claude | codex. project: its trusted folder may have its own (Claude only)
  "plugins.list": { ai: "s", project: "s?", anew: "b?" },   // -> {installed, parts (of Claude Code itself), markets: [{name, label, source, own: it can be taken out, n}], can: {turn, update, where}}. A plugin: {key, id, name, market, version, about, by, brings, here, on, scope, fixed, kept, may, web, from}
  "plugins.find": { ai: "s", project: "s?", q: "s", market: "s?", n: "n?" },   // -> {list: the best n, of: how many there are}
  "plugins.look": { ai: "s", project: "s?", key: "s" },     // -> {p: the plugin, parts: [{kind, items: [{name, about, runs}]}], runs: b, always: words it adds to every chat, cut: it holds more than is shown, why: its files couldn't be read}
  "plugins.do": { ai: "s", project: "s?", key: "s", what: "install|remove|on|off|update", scope: "user|project|local?", accept: "s?" },   // -> {t} | {confirm: {command, sha}}: its marketplace wants to run this. The same again with accept: sha
  "plugins.market": { ai: "s", project: "s?", what: "add|remove|update", at: "s" },   // at: what he wrote (owner/repo, a Git address, a folder), or the name of the one to take out

  // what Kural 1.x left on this computer. It is only read, never changed
  "import.look": {},                                        // -> {have, version, chats, folders: [{dir, name, chats, fresh: how many of them are new}], settings, keys, texts: how many shortcuts for messages, extensions: [names], devices: [names], roles: [names of his preferences that can become roles], done: when it was brought over last, or 0, fresh: {chats, settings, extensions, devices, roles}: how many of each didn't come along yet}, lost: how many chats couldn't be brought over, unread: {chats, settings, keys, extensions, database}: true when it is there but can't be read}
  "import.run": { what: "a" },                              // any of chats, settings, extensions, devices, roles. How far: state.import. A second time brings only what is new
  "import.do": { what: "later|done" },                      // later: "Not now". done: he has read what came along

  // the chat box: how full the conversation is, and Enhance prompt (the wand). Progress of the latter comes as "enhance"
  "chat.context": { id: "s" },                              // ask the running program again (the card is open)
  "chat.compact": { id: "s" },                              // Claude Code summarises the conversation so that far
  "enhance.start": { project: "s", chat: "s?", text: "s", chips: "a?", answers: "o?" },   // answers: {question: answer} after "ask". Nothing is ever sent to the chat
  "enhance.stop": { project: "s", chat: "s?" },

  // skills and connectors of Claude Code (host/skills). The files are the list, so nothing of it stands in the state: "skills" says when to ask again
  "skills.list": { project: "s?", look: "b?" },                  // -> {list: [{id: its file, name, say, hint, from: own|project|plugin, repo?, plugin?, at: where, off?, hand: he may call it with "/", self: Claude may use it by itself, cmds?: commands it wants to start, twin?: one of his own has the name}], built: [the same, from: "built"], repos: [trusted folders], strange: a folder isn't trusted, so nothing of the project counts, home}
  "skills.set": { name: "s", on: "b" },                     // in Kural only, for every chat and agent
  "skills.read": { project: "s?", id: "s" },                // -> {say, text}
  "skills.write": { t: "s" },                               // Kural writes one from a sentence -> {name, say, text}. Nothing is saved
  "skills.save": { project: "s?", repo: "s?", id: "s?", name: "s?", say: "s", text: "s" },      // id: changes that one. Else a new one, in the folder `repo` or for him -> {id}
  "skills.remove": { project: "s?", id: "s" },              // -> {undo}
  "skills.undo": { id: "s" },
  // skills from other places (host/skills/bring.js). One in the list that came from there has src: {t: from, news?: there is something newer}; look: ask for that, once a day
  "skills.shelf": { anew: "b?" },                           // -> {groups: [{t, l: [{name, say, at: owner/repo, dir, by}]}], old: today's look is due, t: why it failed}. anew: after the look
  "skills.fetch": { project: "s?", at: "s?", dir: "s?", name: "s?", id: "s?" },      // at: owner/repo or an address; dir or name: that one of it. id: one he has, again. Nothing is added -> {got, t, web, more, repos: [trusted folders], mine?: [files of it he changed], list: [{dir, name, say, n: files, scripts, why: it can't be added, have: ["" his own | repo]}]}
  "skills.peek": { project: "s?", got: "s", dir: "s", id: "s?" },      // one in full -> {name, say, text, files: [{n, size, script, news: new|changed|""}], out: left out, drops: hooks|allowed-tools, cmds, why}
  "skills.add": { project: "s?", repo: "s?", got: "s", pick: "a", id: "s?" },        // pick: their dirs. repo: into this folder, else for him. id: in its place -> {names, ids} or {undo}
  "connectors.list": { project: "s?", look: "now|again?" }, // look: Claude Code is asked how they are -> {list: [{name, t: to read, what: runs or is contacted, from: own|project|plugin|claude, plugin?, file?, state: look|ok|login|wait: he signs in|bad|off|stop: switched off in Claude Code|none: Claude Code doesn't know it, "": nobody could say, tools?, why?}], busy, strange, t: why nobody could say}
  "connectors.set": { project: "s?", name: "s", on: "b" },
  "connectors.login": { project: "s?", name: "s" },         // -> {url}: his browser shows it. Claude Code gets the answer; "skills" {signed, ok} says when
  "connectors.cancel": {},
  "connectors.search": { q: "s" },                          // -> {list: known ones, more: from the public registry, t: why there are none of those}. Each {id, name, say, by, what: runs or is contacted, web, sign: he signs in afterwards, asks: [{key, t, secret, folder, link}]}
  "connectors.add": { project: "s?", item: "s?", values: "o?", own: "o?" },      // item: an id of connectors.search, values: {key: text}. own: {name, at: address or command, sse, keys: [[name, value]]} -> {name}
  "connectors.remove": { project: "s?", name: "s" },

  // the search box (Ctrl+Space, ui/core/QuickBox.vue): text in the project's files, and a question to Kural. n: the page's number, it comes back with the events
  "search.text": { project: "s", q: "s", n: "n" },          // -> events "search.hits". A new one ends the one before
  "search.ask": { project: "s?", n: "n", words: "s", talk: "a?" },   // -> events "search.answer"
  "search.stop": {},

  // rules: what always holds for a project (host/rules). project missing: those for every project. A rule: {id, who: every|me|team, repo: "" or a repository's id, name, t, when: always|files|fits|named, globs: [], about, on, file?: "repo/path", from?: kural|cursor, sum?: of its file, state?: new|changed: not used until he has seen it}
  "rules.list": { project: "s?" },                          // -> {list, closed: [{repo, n}] folders he doesn't trust, files: [{repo, f}] CLAUDE.md and AGENTS.md, long: letters told with every chat, when they are many, cut: b}
  "rules.add": { project: "s?", t: "s", who: "every|me|team?", repo: "s?", when: "always|files|fits|named?", globs: "any?", about: "s?" },   // -> {id, had?: it was there already}
  "rules.set": { project: "s?", id: "s", set: "o" },        // {t, when, globs, about, on, who, repo, sum: of the text he saw} -> {id}: another one when it moved
  "rules.remove": { project: "s?", id: "s" }, "rules.back": { id: "s" },      // back: Undo
  "rules.seen": { project: "s", list: "a", use: "b" },      // new or changed ones he has read: [{id, sum}]. use false: turned off
  "rules.order": { id: "s", to: "n" },                      // Kural Rules, those for every project: this one goes to that place
  "rules.answer": { chat: "s", item: "s", yes: "b", who: "every|me?" },      // the card of a rule in a chat. who: all projects or this one, when it is a new one

  "claude.check": {},                                       // look again: installed, signed in, models

  // Code: his answer to a menu or question the bridge asked for ("bridge.ui"). No v: he closed it
  "bridge.answer": { project: "s", a: "n", v: "any?" },

  // the other AIs, ChatGPT (codex) and Gemini (agy). ai: codex | agy (signIn, signOut: also claude). They return at once: state.ais says how it goes
  "tab.do": { what: "auto|local|claude|off|offer|no|check|start|stop|download", model: "s?" },   // Tab completion: who answers; the model on this computer
  "ai.check": {},                                           // looks again: who is signed in, how much is used
  "ai.add": { ai: "s" },                                    // what is missing: its program (the maker's own installer), then his account
  "ai.signIn": { ai: "s" }, "ai.signOut": { ai: "s" },      // out: the program in his terminal is signed out, too
  "ai.cancel": { ai: "s" },                                 // stops that, or puts away what went wrong
  "ai.code": { ai: "s", code: "s" },                        // the code Google showed him
  "ai.stop": { id: "s", item: "s" },                        // the AI that works for this chat ("ai" item)
  "ai.picture": { id: "s", item: "s", n: "n" },             // -> {url: a data: address, name}: a picture of that item
  "ai.save": { id: "s", item: "s", n: "n", folder: "s" },   // -> {path}: a copy there
  // pictures in the chat (host/claude/pictures.js)
  "chat.picture": { id: "s?", project: "s?", path: "s" },    // a file (of the project, the chat's folder, attached) or, after his click, a web address -> {url: a data: address, name}
  "picture.save": { data: "s", name: "s", folder: "s" },     // -> {path}: the picture he sees, as a file there
};

// ---------- host -> page
export const EVENTS = {
  "state": { set: "o" },                                    // whole values of the app state (STATE below): {projects: [...]} replaces projects
  "chat.meta": { id: "s", set: "o" },                       // fields of a chat in the list. A new id: a new chat
  "chat.metas": { list: "a" },                              // the same for many chats at once: [META], when they come over from 1.x
  "chat.gone": { id: "s" },
  "changes": { project: "s" },                              // something in the files changed (a tool, a save, an undo, Git): an open Changes page asks changes.of again
  "chat.event": { id: "s", n: "n", e: "o" },                // one event of a chat (chat.mjs applies it). A gap in n: ask chat.open again
  "skills": { project: "s?", signed: "s?", ok: "b?" },      // look at the lists again. signed: the sign-in of this connector is over
  "enhance": { project: "s", chat: "s?", k: "s", t: "s?", questions: "a?" },   // look (t: what it looks at) | ask | done (t: the new text) | clear | bad (t)
  "tell": { chat: "s?", project: "s?", kind: "done|ask|bad", t: "s" },   // something he should know. The page or the frame decides how it is shown
  "voice.words": { id: "s", t: "s", done: "b?", what: "none|talk|did|pick|bad|ask?", say: "s?", list: "a?", over: "b?" },     // talk: Kural answers aloud. ask: a yes or a no is waited for. over: this conversation has ended
      // what he said so far. done with what: did = Kural did it itself, say = one short line about it;
      // pick = several fit, list [{n, t, sub}], he says or clicks a number; none = nothing was said; bad = say is the reason
  "voice.hears": { id: "s", on: "maybe|yes|no" },            // a conversation, while Kural speaks: perhaps he begins (quieter), he does (silent), it was nothing (it goes on)
  "voice.thinks": { id: "s", on: "b", says: "b?" },         // Kural is about to answer what they said. says: it isn't any more, the sound of its answer comes in a moment
  "voice.do": { name: "chat|code|board|settings|project|back|theme|stop|changes|list|act|scroll|job|send|clear|new|key|off", args: "o?", r: "n?" },   // the page does it: the words he said mean this. ui/src/voice/does.js says what each one is. With r it answers "voice.done"
  "voice.speak": { say: "s", n: "n", pcm: "any", rate: "n", last: "b?", chat: "s?", t: "s?" },    // Int16Array mono: the next piece of what Kural says, t its words. A new `say` ends the old one
  "voice.quiet": { say: "s?" },                             // stop playing at once
  "do": { name: "addFolder|removeFolder|devices|look|welcome|close|access", project: "s?", repo: "s?", access: "s?" },   // the page does it: chosen in a menu of Code. access: a folder without trust, the page asks first
  "code.open": { project: "s" },                            // show Code of this project (a file was opened there)
  "search.hits": { n: "n", hits: "a", done: "b?" },         // [{path, line, col, len, text, at}]: at = where the words are in text
  "search.answer": { n: "n", t: "s?", at: "s?", done: "b?", bad: "s?" },    // t: the answer so far, at: what it looks at, bad: why there is none
  "editor": { project: "s", path: "s?", from: "n?", to: "n?", off: "b?" },   // the file he has open in Code, and the lines he marked: the thin grey chip at the box. No path: none. off: a secret file, only its name
  "go": { project: "s", chat: "s?", to: "box|review", path: "s?" },      // the bridge asks: the keyboard into the chat box, or the changes of the chat (at this file)
  // the bridge's own menu, question or message, drawn by the page above the workbench. at: {x, y, w, h} in the workbench of what he clicked
  "bridge.ui": { project: "s", a: "n", kind: "menu|ask|say", t: "s", items: "a?", at: "o?", calm: "b?" },      // calm: a question that comes by itself. A key he was typing is no answer
  "bridge.ui.end": { project: "s", a: "n" },                // that question isn't asked any more
};

// ---------- page <-> frame (window.kural.frame.call(name, args) and .on(fn), made by the frame's preload)
export const FRAME = {
  "win.do": { what: "min|max|close|full" },
  "win.close": { how: "finish|stop|keep" },                 // his answer to close.ask. finish: the window goes away, the app ends when the last chat is done
  "win.zoom": { level: "n", bar: "n?" },                    // bar: how high the title bar is now without this zoom (a Mac's buttons stand in the middle of it). The whole window, as VS Code counts: 1.2 ^ level. The page, every Code and the preview get the same
  "win.theme": { bg: "s", dark: "b" },                      // the window's own colour, so nothing flashes
  "code.show": { project: "s", file: "s", rect: "o", trust: "a?" },   // trust: the folders with repos[].trust "yes". The others open in VS Code's Restricted Mode
      // file = the project's .code-workspace (state.projects[].workspace). Starts it the first time
  "code.trust": { project: "s", trust: "a" },               // his answer changed while the project's workbench is there: it counts at once, also when another page shows
  "code.place": { rect: "o" },                              // {x, y, w, h} in CSS pixels of the page
  "code.hide": {},
  "code.do": { what: "side|panel|open|focus|keys" },        // of the workbench that shows: its side bar, its panel (open <-> closed), its Ctrl+P box, the keyboard into its editor, its page of shortcuts
  "code.foot": { w: "n?", words: "s?", tip: "s?" },         // the page goes on with the editor's bar to the end of the window and keeps w CSS pixels there for itself (the limits). Without w the bar ends with the editor and has these words in it as its last item
  "code.item": { id: "s", what: "click|menu|pick|tip", n: "n?" },   // an item of that bar (code.bar items[].id): what a click on it does; menu -> {items: [{t, on?}]}, what a right click offers, and pick takes the n-th of it; tip -> {t}, what VS Code says about it
  "code.asked": { id: "s" },                                // the page has the question of code.ask: it shows, or waits until he is in that project. Not said within 2 s: VS Code shows its own box
  "code.answer": { id: "s", button: "n", checked: "b?", values: "a?" },   // button: which of ask.buttons, or ask.cancel after Esc
  "code.bell": { what: "hide|clear|quiet|close|do|link", id: "n?", n: "n?" },   // his click in the list of the bell. quiet: "Do not disturb" on or off. id: the message, n: which of does[], or which piece of t (link)
  "code.link": { id: "s", n: "n" },                         // he clicked a link in it
  "code.unload": { project: "s" },                          // -> {ok: false, why: "dirty"} while something is unsaved
  "win.mic": { on: "b", busy: "b?" },                                   // -> {mic: "granted|denied|restricted|not-determined"} when on: what macOS says, which is asked here the first time. Voice is on: Kural's own page may use the microphone (never the preview, never the workbench). Off: nobody may
  "ui.focus": {},                                           // the keyboard comes from the workbench or the preview to the page: before the page puts the cursor into its box ("Add to chat", an element he picked). A focus() in the page alone doesn't move it
  "ui.keep": {},                                            // what the page has stored itself goes to the disk now, not in a while: Kural may be ended by force
  "ui.typed": {},                                           // -> {ms}: how long ago he pressed a key in an editor, a terminal or the preview. A question that comes by itself waits until he doesn't type
  "ui.lift": { on: "b", back: "b?", at: "o?" },            // the page lies above everything while a menu, a list or Settings is open. back: closed with Esc, and the press that opened it took the keyboard from the editor: it goes back there. at: closed with a click on the native view at this place: that one gets it
  "preview.show": { url: "s", rect: "o", device: "o?", page: "s?" },       // page: the chat whose AI has a page of its own: that one, instead of the app (url "" then). {ok: false, why: "gone"} when it is closed. device: {w, h} of a tablet or a phone, made small enough to fit
  "preview.place": { rect: "o" },
  "preview.hide": {},
  "preview.do": { what: "reload|back|forward|tools|goon|full|tablet|phone", page: "s?" },      // goon: they give the AI's page back. A width: of the AI's page. page: this one ("": the app) and by Kural itself, not by a press of theirs
  "preview.pages": {},                                      // -> {list}: the pages of the AIs that are open, each as preview.state says it. Asked once at the start of the page
  // Design Mode in the preview and in the AI's page (frame/design.js). The page of Kural lies above it meanwhile. Ctrl+Shift+D in the page is an event "key" {name: "design"}
  "design.on": {},                                          // -> {url}: this page is worked on now. Events design.state follow
  "design.off": {},
  "design.track": { ids: "a" },                             // the elements whose place design.state tells
  "design.ask": { what: "s", args: "a?" },                  // -> {v}: one of the questions of frame/design-page.js (at, info, set, move, write, clear ...)
  "design.component": { steps: "a" },                       // -> {v: {by, stack, file, line}}: what React, Vue or Svelte say about an element. The page's words, not ours
  "design.shot": { rect: "o" },                             // -> {v}: a picture of this part of the page as a data address
  "ask.folder": { title: "s?", many: "b?" },                // the system's folder dialog -> {folders}
  "app.info": {},                                           // -> {data: the folder with Kural's data}
  "app.open": { what: "data|log|mic" },                     // shows that folder or the log with the system's own program. mic: macOS' settings for the microphone, only there
  "os.open": { url: "s" },                                  // http(s) only
  "os.notify": { id: "s", title: "s", body: "s", chat: "s?", project: "s?" },
  "os.clear": { id: "s" },
  "clip.write": { text: "s" },
};
export const FRAME_EVENTS = {
  "host.state": { ok: "b", t: "s?", slow: "b?" },           // Kural's host can't start (t = why, in his words) or is there again. slow: it only doesn't answer now, the line to it stays
  "win.state": { focused: "b", max: "b", full: "b", w: "n", h: "n" },
  "code.state": { project: "s", state: "starting|ready|gone", ms: "n?" },
  "code.bar": { project: "s", h: "n", bg: "s", fg: "s", line: "s", hov: "s?", row: "n?", items: "a?" },   // the bar at the foot of its Code: height in CSS pixels (0: hidden) and colours as they are drawn. Under the chat beside the code it goes on
      // items: [{id, end: from its right edge to the end of the row, w, bg, t: its words for a screen reader, on: a click does something, a: [x, w] of the part that lights up, font, p: [{t, x, y, w, h, s: size of the letters, c: colour, f?: font of an icon, spin?}]}], hov: the ground under the mouse, row: how long the row is
  "code.limits": {},                                        // he clicked those words in the editor's own bar (code.foot)
  "code.room": { project: "s", part: "b?" },                // something of the editor was asked for that may have no room to be seen beside the chat. part: its side bar or its panel
  "code.ask": { id: "s", project: "s", ask: "o" },          // a question of VS Code. ask: {type: warning|error|info|question|none, message, more: [[{t, b?: bold, c?: code, a?: link n}]], buttons, about?: a line for each, cancel: the button Esc means (-1: none of them), stay?: Esc does nothing, checkbox?: {label, checked}, inputs?: [{type, value, placeholder}]}
  "code.ask.end": { id: "s" },                              // it isn't asked any more
  "code.bell": { project: "s", bell: "o?" },                // the list of the bell, while the bell is in the page's part of the bar: the page draws it right above the bell. None: it closed. bell: {quiet, items: [{id, kind: bad|wait|"", from, run, t: [words | {t: a link}], does: [{t, main}]}]}
  "code.dim": { project: "s", on: "quick|box|" },           // a small box or a box of VS Code's own stands in the middle: the page dims its parts of the window too
  "code.layout": { project: "s", side: "b", panel: "b" },   // which parts are open: the buttons in the title bar are filled
  "preview.state": { url: "s", title: "s?", loading: "b", error: "s?", errors: "a?", page: "s?", hand: "s?", gone: "b?", width: "s?", app: "b?" },      // width: of the AI's page. app: it is the project's app, not a website: Design may work on it. page: of the AI's page of this chat, also while nobody sees it. hand: ai | person | "" whose turn it is. gone: it closed
  "design.state": { url: "s", page: "o?", fresh: "b?", gone: "b?" },    // gone: Design ended, the page is another's now (Kural works in it, or it is a website). page: {x, y: how far it is scrolled, w, h: its size, at: {element: [x, y, w, h] or null when it isn't seen}}. fresh: the page is a new one, nothing tried on it is there
  "key": { name: "s" },                                              // also from the menu bar of a Mac (frame/menu.js), with names of its own (ui/src/core/keys.js run). A Kural shortcut that was pressed inside the workbench or the preview (KEYS)
  "trust.ask": { project: "s" },                            // "Manage" in Restricted Mode: Kural's own answer is the only one, the page opens Manage project
  "notify.click": { chat: "s?", project: "s?" },
  "close.ask": { chats: "a", unsaved: "b?" },                              // he closes the window while these chats (ids) work: the page asks "Let them finish" or "Stop and close". unsaved: the disk is full and the last part of the chats is only in memory
  "open.ask": { folders: "a", files: "a?", workspaces: "a?", missing: "a?" },   // something in VS Code or the command line wants a folder that is no project: the page offers to make one. missing: what isn't there
};
/** The Board: every chat of every project, in columns. Off since the twelfth round (28 Dec 2026). true brings it back everywhere: title bar, key, menus, search
 *  box, voice, help. Without it "board" is no page: whoever asks for it, also what was saved, gets Chat. */
export const BOARD = false;
// Kural's own keys. The frame takes them out of the workbench and the preview; in the page the page handles them itself.
// ctrl+tab stays VS Code's in a workbench (the files he had last). In the preview ctrl+p comes as "search".
export const KEYS = { "ctrl+1": "chat", "ctrl+2": "code", ...(BOARD ? { "ctrl+3": "board" } : {}), "ctrl+,": "settings", "ctrl+space": "search", "ctrl+p": "search", "ctrl+alt+n": "new", "ctrl+alt+p": "projects", "ctrl+tab": "next", "ctrl+shift+tab": "prev", "alt+k": "talk",
  "ctrl+=": "zoomIn", "ctrl+shift+=": "zoomIn", "ctrl+-": "zoomOut", "ctrl+0": "zoomReset" };     // also on the number pad
// alt+k ("talk"): voice mode begins, and ends.

// ---------- bridge (in each project's workbench) <-> host: one JSON object per line over a private socket.
// The bridge can never answer a permission or send a message: everything on this computer could reach the socket.
export const BRIDGE_UP = {
  "hello": { token: "s", project: "s", pid: "n" },
  "editor": { path: "s?", line: "n?", from: "n?", to: "n?", text: "s?" },     // where he is, for "this file" and "these lines"
  "dirty": { paths: "a" },                                  // files with unsaved text
  "saved": { path: "s", before: "s?", at: "n?" },           // before: his text, when VS Code tidied it on the way (format on save). at: when that save began
  "moved": { list: "a" },                                   // the tabs of these folders show the new place
  "draft": { text: "s?", chips: "a?" },                     // "Add to chat": into the box of the project's chat. He sends it himself
  "focusChat": {},
  "review": { path: "s?" },
  "do": { name: "addFolder|removeFolder|devices|look|welcome|close", dir: "s?" },   // a menu of Code: goes on to the page as "do". dir: the folder that is to leave the project
  "ai.edit": { a: "n", path: "s", text: "s", before: "s", after: "s", words: "s", say: "b?" },   // Ctrl K: -> "answer" {a, ok, v: {text}}. say: a question about the lines, v: {t}
  "ai.tab": { a: "n", path: "s", before: "s", after: "s", top: "s?", others: "a?", calm: "b?" }, // Tab completion (calm: he put the cursor there and types nothing): -> "answer" {a, ok, v: {text}}. No tools, no files, only what stands here; secret files never
  "access": { dir: "s", access: "edit|context|ask" },     // "Access" at a folder in the Explorer. A folder without trust is asked about on the page first
  "place": { a: "n", path: "s", key: "s?", what: "undo|keep", force: "b?" },   // his click at such a place, no key: the whole file. -> "answer" {a, ok, t}, then "marks" again. It can only take back lines Kural wrote (three-way, Redo works); keep only takes the colour away
  "ai.line": { a: "n", line: "s", cwd: "s", shell: "s?", last: "a?", words: "b?" },   // the terminal: the rest of the line he types, or (words) the command for his plain words -> "answer" {a, ok, v: {text}}: the whole line, "" for none. Never one that may hold a password. last: his last commands there
  "ai.stop": { a: "n" },
  "ui.end": { a: "n" },                                     // this question of "ui" is over: nobody waits for its answer
  "ai.warm": { path: "s", before: "s", after: "s", top: "s?", others: "a?" },   // a code file is in front: the model on this computer reads it before the first key
  "tab.way": { by: "auto|local|claude|off|offer" },            // chosen at the sparkle. offer: the card that fetches the model
  "done": { r: "n", ok: "b", v: "any?" },                   // the answer to a message with r
  "ui": { a: "n", kind: "menu|ask|say", t: "s", items: "a?", at: "o?", calm: "b?" },   // shown by the page in Kural's look -> "answer" {a, ok, v}. ok false: no page is there, the bridge shows it itself
  "ai.find": { a: "n", words: "s", talk: "a?" },            // Ask in Search: -> "found" while it looks, then "answer" {a, ok, v: {t}}. talk: the questions before [{q, a}]
  "ai.commit": { a: "n", root: "s", not: "s?" },             // the sparkle in Source Control: -> "answer" {a, ok, v: {text}}. root: the repository; not: the last suggestion, for another wording
};
export const BRIDGE_DOWN = {
  "open": { path: "s", line: "n?", to: "n?", col: "n?", len: "n?", words: "s?", self: "b?" },      // self: it comes by itself (the change of an answer). Not over what he chose or typed a moment ago
  "diff": { path: "s", before: "s", title: "s" },
  "moved": { list: "a" },                                   // folders he found again: [{from, to}], the oldest first. Open file tabs follow -> "moved"
  "save": { r: "n", paths: "a" },                           // save these if they are open and unsaved, before Kural writes them
  "problems": { r: "n", paths: "a?" },
  "marks": { files: "o" },                                  // what chats changed in the project, not committed yet, whole each time: {path: {add: [[from, to]], rem: [line], places: [{key, chat, from, to, old, two?}]}}
      // add, rem: for the margin. places: green (lines from..to; to < from: only gone ones) and red (old: the removed text) with Undo and Keep; kept ones and lines he changed himself are none. two: two chats changed it
  "access": { folders: "a" },                               // the sign at each folder in the Explorer: [{dir, access: edit|context|ask, trusted}]
  "tab": { on: "b", term: "b?", by: "auto|local|claude", engine: "local|claude", local: "s" },   // Tab completion: on in Kural's Settings, who is chosen, who answers, and how the model on this computer is (ready|nomodel|stopped|missing|""). term: in the terminal, too
  "look": { mode: "dark|light", colors: "o", ui: "s", code: "s", size: "n", tint: "o?" },      // tint: {dark, light}, the colour of the project; none when it has none
  "shell": { name: "s", file: "s", args: "a", env: "o?", moves: "b" },      // a terminal that runs this program and nothing else: ssh to a device. moves: amber, with the sentence that something can move
  "terminal": { repo: "s", cmd: "s", run: "b" },            // into the terminal he has, or a new one in this repository when none is free. run: false = it only stands there
  "nav": { r: "n", what: "back|forward|lastEdit|nextError|prevError|down|up|top|end|closeTab|nextTab|prevTab|save|definition|references|sidebar|panel|terminal|explorer|scm|nextChange|prevChange|keep|undo|search|command", q: "s?" },   // by voice -> "done" {v: {t}}: the error in short. q: what to search for, or the command (bridge/voice.js says which it may run)
  "commands": { r: "n", q: "s" },                           // by voice -> "done" {v: [{id, t, yes}]}: the commands of the editor that fit these words; yes: he is asked first
  "names": { r: "n", q: "s?" },                             // by voice -> "done" {v: {path, list: [{t, path, line, to, kind}], lines}}: the names in the open file, with q in the whole project
  "git": {},                                                // Source Control should look again
  "answer": { a: "n", ok: "b", v: "any?", t: "s?", never: "b?" },        // to ai.edit and ai.tab. never: to ask once more would say the same
  "found": { a: "n", t: "s?", at: "s?" },                   // to ai.find: the answer so far; what Claude looks at
};

/** The app state the host keeps and "state" events change. `chats` has no items: chat.open brings them. */
export const STATE = () => ({
  projects: [],     // {id, name, color 1-8, tint 0-8, closed: he closed it (no tab, not started), off: taken off the list of closed ones until he opens the folder again, about, workspace, folders: [chat folders], lastChat, lastPage, repos: [{id, dir, kind, access: edit|context|ask, git, branch, ahead, behind, remote, changed, missing, trust: "yes"|"no"|"" (not asked yet: nothing of the folder may run)}]}
  tabs: [],
  chats: {},        // id -> META of chat.mjs
  apps: {},         // project -> [{id, repo ("shop", or "shop/web" for a folder in it when it has no app at its top), cmd, url, state: off|start|run|crash, out: [last lines], note, at: the address he gave, n: counts the changes of a page Kural serves itself}]
  look: { mode: "dark", accent: "peacock", hue: null, ui: "Hanken Grotesk", code: "JetBrains Mono", size: 13, zoom: 0, tone: "" },
                    // zoom: -3 to 5, half steps. tone: the greys of the surfaces, "" = neutral (colors.js has the list)
  shortcuts: { list: [], say: "", at: "" },      // list: [{name, text, fill?}]. say: the one line about what came from 1.x by itself (shortcuts, and roles), until he closes it. at: the page of the settings that shows it
  plugins: {},      // claude, codex -> {n: counts up when something changed, busy: {key: "Installing"}}
  roles: [],        // {id, name, sign, color: 1-6, does, instructions, model?, effort?: low|medium|high, mode?: agent|plan, from: kural|mine|project, changed?, hidden?: one that came with Kural, project?, file?, sum?, ask?: a project's that he has not read yet, it can't be used}
  devices: [],      // {id, name, host, port, user, moves, state: ""|look|ok|off|changed|setup, t, at: last seen}
  import: null,     // what Kural 1.x left here: null = nothing. {state, page: is there something to do, so that Settings, the menu and Welcome have it, raise: the wizard comes by itself}. state: new (he hasn't decided; found: the answer of import.look), later ("Not now"; found),
                    // run (all: the parts, what: the one it is at, n, of, t, done: {chats, settings, texts?: shortcuts for messages, extensions, devices, roles}), done (all, done, hands: [{k: device|ai|again, id?, what?, t, s}] what needs him, renamed: [[was, is]], named: a sentence about what has another name here, left: [sentences] what stayed), over (all decided)
  update: null,     // {state: ""|look|none|new|load|pass|close|bad, version: the new one, url: its page, can: Kural can install it itself, checked: when it last asked, t: a sentence (why not, what is new about it), got, total: bytes, say?: {n, t}: shown once, wherever he is}
                    // none: this is the newest. new: "Kural <version> is ready". pass: Ubuntu asks for the password. close: Kural closes now
  clone: null,      // {url, state: run|bad, pct, t}
  prefs: { mode: "agent" /* agent | auto: how a new chat starts, as he chose it last */, notify: "always", tab: true, updates: true },                   // notify: always (a chat he is not looking at) | away (only when the window is not in front) | off. tab: Tab completion; tabBy: auto|local|claude. tabTerm: false = not in the terminal. updates: Kural looks once a day whether there is a new version
  tab: null,        // {engine: local|claude, local: ready|nomodel|stopped|missing|"", model, ask: the card is up, n: counts the offers he asked for, tried: the model last fetched, big: room for the larger model, job: null | {model, percent}, error, done: n}
  place: { projectId: "", chatId: "", page: "chat", right: null, wide: false },
  claude: { state: "look", version: "", who: "", plan: "", models: [], more: [], t: "", had: false },     // models, more (older ones, "More models"): {id, name, s, efforts, usual} (efforts.mjs). state: look | ok | missing | old | out. had: it was signed in here before, and he didn’t sign out himself
  voice: { on: false, have: false, state: "off", load: 0, got: 0, total: 0, t: "", mic: "", name: "", speed: 1, names: [] },
                    // state: off | load (being fetched, load 0-100, got/total bytes) | start | ready | bad (t = why). names: [{id, t, about}] the voices to choose from. mic: "" = the system's
  ais: {},          // codex, agy -> {state: look | missing | old | out | ok | bad, who, plan, version, t, limits: {session, week, month: {used, resets}}, full: null | {until}: its limit is used up, models: [{id: "codex:...", name, s, efforts, usual}] a chat can run on (ChatGPT only), more: further ones its program lists, job: null | {what: add | in | out, t, cmd, lines, url, code, terminal, bad}}
  usage: null,      // {session: {used 0-100, resets}, week: {used, resets}}
  faults: [],       // {id, tone: grey|wait|bad, t, button?, chat?, project?, raw?: Claude's own words, until?: time, self?: it goes on by itself then, ai?: codex: only for chats that run on ChatGPT}
  notices: [],      // {id, t, at, chat?, project?}
  rules: { n: 0, wait: {} },      // n: counts changes, the page asks for the list again. wait: project -> how many rules came with its folder that he has not seen
  bridge: {},       // project -> true while its Code is connected
});

// ---------- check
const one = (type, v) => type === "any" ? true : type === "s" ? typeof v === "string" : type === "n" ? typeof v === "number" && Number.isFinite(v) : type === "b" ? typeof v === "boolean"
  : type === "a" ? Array.isArray(v) : type === "o" ? !!v && typeof v === "object" && !Array.isArray(v) : typeof v === "string" && type.split("|").includes(v);
/** "" when the message is right, else what is wrong with it. table: one of the lists above. */
export function check(table, name, args = {}) {
  const spec = Object.hasOwn(table, name) ? table[name] : null; if (!spec) return `no message "${name}"`;
  if (!args || typeof args !== "object") return `${name}: no arguments`;
  for (const [k, t] of Object.entries(spec)) { const maybe = t.endsWith("?"), type = maybe ? t.slice(0, -1) : t; if (args[k] === undefined || args[k] === null) { if (!maybe) return `${name}: ${k} is missing`; } else if (!one(type, args[k])) return `${name}: ${k} is not ${type}`; }
  for (const k of Object.keys(args)) if (!Object.hasOwn(spec, k)) return `${name}: ${k} is unknown`;
  return "";
}
