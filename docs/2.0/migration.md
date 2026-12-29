# Moving from Kural 1.3 to 2.0 (24 Dec 2026)
Code read: `main` at d25ed0d (1.3.0-beta.1), the voice and remote branches, VS Code 1.140.0 and 1.151.1. Paths are in the Kural repo; `lib/` = `extension/lib/`.
**Tested** = I ran it here on Linux with stand-ins. Everything else is read from the code. Nothing was run on a Mac or on Windows.
**UD** = user data: Mac `~/Library/Application Support/Kural`, Windows `%APPDATA%\Kural`, Ubuntu `~/.config/Kural`. **KS** = Kural's own storage: `UD/User/globalStorage/kural.kural`.

**Answer:** yes, today's updater can install 2.0 with one click. 2.0 must keep today's names and work in today's folders. No bridge release is needed, and none could be enforced: the updater always jumps to the newest version, so a 1.2 user goes straight to 2.0 (updates.js:45-53). So **2.0 does the move itself at its first start**. A few faults in 1.3's updater should be fixed before 1.3 ships (section 1c).
## 0. What is built: the wizard (twelfth round, 28 Dec 2026)
Code: `app/host/import/` (index.js the states and the run, old.js reads 1.x, write.js and convert.js), `app/ui/src/core/move.js` (when it is there, its words), `app/ui/src/views/Bring.vue`. It wins over sections 3 and 4 where they differ.
- **At the start** the program looks for 1.x (`first()`). Something there and nothing decided yet: the wizard raises itself over any page, also with a project open. Nothing there: nothing is shown. Three steps: what was found, with ticks; the work, which can go on in the background; what came along and what still needs a hand, each with its button.
- **What was decided counts, not what is left there.** `state.import` is `null | new | later | run | done | over`, and `page` alone says whether Settings, the K menu and Welcome have it. Once a run went through, `page` is false in the same moment and stays so. Only a full disk or chats that couldn't be brought at all leave it open.
- **Why the page stayed on the Mac in alpha.5** (tried with Mac folders): it was shown while there was any sentence to read about the import, and there nearly always is one; and after a restart again as soon as 1.x had anything Kural 2 didn't have: an extension that can't be copied, a part they had taken off, a chat written in 1.3 since.
- **Not now**: the entry stays in Settings, the K menu and Welcome; the wizard doesn't come by itself again. After "Done" the search box still has "Bring over from Kural 1.3...", for a chat written there since.
- **Who imported with alpha.5** never sees the wizard. With every chat here (or none in 1.x) the page is gone too; with chats still to come it stays in Settings.
- **A click that wasn't meant** (they typed as it came up, a double click, a held Return) presses nothing: the buttons wait a moment after each step.
- **What stays behind is named**: a preference without a name or text, also out of a damaged settings.json (`old.moods`, `old.halfMoods`).
- **Closed in the middle**: the next start goes on with it, at most three times.
- **Never doubled**: `<data>/import.json` keeps what came (chats, versions of extensions, names of roles), and each chat says where it came from. Something deleted in Kural 2 doesn't come back.
- **Preferences of 1.3** go to `ctx.areas.roles.fromMoods([{id, name, hint, instructions}])`, **shortcuts for messages** to `ctx.areas.shortcuts.fromOld(list)`. Who brought everything over with alpha.5 gets both at the first start after, with one line.
- **Trying it**: `KURAL_TEST_OLD=<folder>` with `config/` and `dotkural/` stands for 1.x. A test copy without it finds nothing: it never reads the real data.

## 1. How the update works, and what 2.0 must look like
Once a day (or Help > Check for Updates) Kural asks GitHub for the last 30 releases, takes the highest version, downloads one file, checks it, closes, installs, starts again (updates.js:181-366).
### 1a. What the 2.0 release must look like (1.1.0 and 1.2.0 have the same checks)
| Thing | Must be | Checked where | If not |
|---|---|---|---|
| Place | releases of `adithyakumarcr/kural`, public | updates.js:20, 73 | renamed repo or other host: refused |
| Tag | `v2.0.0`, not marked as pre-release | version-compare.js:6, updates.js:48-49 | 1.3 users never see it |
| Mac file | `Kural-2.0.0-macos-arm64.zip` | release-verify.js:50-57 (tested) | "universal" or .dmg: refused. No Intel Mac |
| Windows file | `Kural-2.0.0-windows-x64-setup.exe` | same (tested) | refused |
| Ubuntu file | `kural_2.0.0+1.151.1_amd64.deb` | same (tested) | `kural2_…`: refused |
| Signed list | `SHA256SUMS` + `SHA256SUMS.sig`, at most 64 KB, names the file | release-verify.js:33-46 | "isn't signed by Kural's key" |
| Key | key #0 or key #1, both already inside 1.3. One signature only | release-keys.js:3-13 | a third key is unknown to 1.3: refused. 1.1.0-rc.1 and older know only key #0 |
| Size, time | under 2 GiB, done in 30 minutes, no pause over 60 s | update-net.js:9 | download stops. 225 MB needs about 1 Mbit/s |
| Mac app | `Kural.app` in the zip root, program `Kural`, the 4 `Kural Helper…` apps, Electron Framework; id `com.kural` | updates.js:334, mac-swap.sh:19-31, build-mac.sh:63 | refused, 1.3 stays (tested). Other id: works, but microphone right and keychain item are new |
| Windows setup | NSIS, silent with `/S`, exit code 0, folder from `HKCU\Software\Kural`, folder named `Kural` | updates.js:345-349, kural.nsi:17-18, 52 | another installer type may show a wizard or hang |
| Windows program | same place: `…\Programs\Kural\Kural.exe`; taskbar id `Kural.Kural`; Uninstall key `Kural` (no AppId is checked) | updates.js:349, rebrand.py:43, kural.nsi:38 | does not start again; second entry in Apps |
| Ubuntu package | `Package: kural`, version `1:2.0.0+…`, program `/usr/share/kural/kural` | install-deb.sh:18-20, make-deb.sh:52, updates.js:323 | exit 6, "didn't pass the final check" |
| Ubuntu needs | **no new required package** | install-deb.sh:20 uses `dpkg -i`, which fetches nothing | fails half way, 2.0's files already in place (tested) |
| Data names | `Kural`, `.kural`, `.kural-shared`, link type `kural`, built-in extension id `kural.kural`, its version 2.0.0 | rebrand.py:35-49, 74 | the user starts with an empty app |

The Ubuntu trap is real: VS Code 1.151.1 newly requires `libx11-xcb1` (`build/linux/debian/dep-lists.ts`). List new packages as "Recommends", or fix 1.3 (1c).
### 1b. What the updater does not do
| Gap | Effect |
|---|---|
| No slow rollout | everyone is offered 2.0 within about a day. Emergency brake: mark the release as pre-release, final 1.x versions then skip it |
| Test versions follow test versions (updates.js:42) | anyone on 1.3.0-beta.x is offered `v2.0.0-alpha.1` at once (tested). Tag 2.0 test builds `next-2.0.0-alpha.1`: 1.x ignores that (tested). The release workflow only runs on `v*` tags, so it needs a small change |
| Only the newest counts | once `v2.0.0` is out, a 1.3.6 fix reaches nobody through the updater (tested) |
### 1c. Put this into 1.3.0 before it ships
| # | What | Why | Size |
|---|---|---|---|
| 1 | Handle a full disk: check free space, catch write errors | update-net.js:55, 69. **Tested: the download hangs for ever** and an error is thrown outside Kural's handling | small |
| 2 | Ubuntu: ask to save and stop work **before** installing | dpkg swaps the files while 1.3 still runs (updates.js:306-323, quit at 356). If the user then cancels the quit, 1.3 runs on 2.0's files | small |
| 3 | Ubuntu: check required packages, or install with `apt-get install` | see 1a | small |
| 4 | Say when a chat or agents still work | updates.js never asks; the answer is killed (chat/index.js:313). Profiles already have such a check (profiles/index.js:99) | small |
| 5 | Signing keys: follow `docs/release-signing.md` before 1.3.0 | 2.0 must be signed with a key that 1.3 knows | small |
| 6 | Own words for a big step: "Kural 2.0 is ready. Your chats and settings come along." | today's text is fixed in 1.3 (updates.js:229-231) | small |
| 7 | Portable zip on Windows: show the download instead | the setup installs elsewhere, then the old portable 1.3 starts again (updates.js:343-349) | small |
| 8 | Bring everybody from beta to 1.3.0 final; keep the 1.3.0 files online for ever | 1b, and the way back | none |
## 2. What a 1.x user has on disk
Rule: **2.0 works in the same folders, nothing is moved.** New 2.0 data goes to its own folder (`UD/v2`). VS Code's storage format is the same in 1.140.0 and 1.151.1 (compared in source: `user_version = 1`, same folder ids).

| What | Where and format | 2.0 | The user sees |
|---|---|---|---|
| Chats | `KS/chats/<id>.json` + `.meta.json` + `.deleted` (archive.js:3-9); separate profiles: `KS/profiles/<id>/chats` | **Converts a copy**: titles at first start, a chat when opened. Originals stay as they are. Test: 214 cards, 52 MB: 6 ms; all in full: 60 ms | all chats, per project, pins kept |
| Going on in a chat | `sessionId` in the chat, Claude's record in `~/.claude/projects`; open chats per window: `UD/User/workspaceStorage/<id>/state.vscdb`, `kural.chat.v4` (index.js:108) | same id and folder, else hands over the text; reads once which were open | the last chat is open and goes on. Unsent text is lost (1.x never saves it) |
| Old file versions, pictures | `KS/checkpoints` (30 days), `images`, `handoffs`, `lessons` | reads in place | "Restore code" still works |
| Logins | Claude Code's own (Mac keychain or `~/.claude`); other profiles: `KS/profiles/<id>/claude`, `/codex` (profiles/env.js:34) | **uses them, never reads or copies them.** On a Mac a profile's login is tied to this exact path: moved = logged out | logged in, both accounts there |
| Settings, shortcuts, snippets | `UD/User/settings.json`, `keybindings.json`, `snippets/` | in place. Maps the 47 `kural.*` settings; keep the theme name "Kural Dark" or the editor's theme falls back. Shortcuts on dropped `kural.*` commands: listed | same editor, same keys |
| Extensions | `~/.kural/extensions` + `extensions.json` | in place, no download | same list, still switched on or off |
| Rules, skills, commands, memory | project: `.kural/rules`, `.cursor/rules`, `CLAUDE.md`; own: `~/.claude`; preferences and "/" texts: settings `kural.chat.moods`, `kural.chat.shortcuts` | in place; the two settings become rules | all under Rules and memory |
| Connectors | Claude's and Codex's own settings; keys in `KS/connector-keys` | in place. Claude's settings name the key file by full path (connector-catalog.js:194-219), so this folder must **never** move | connectors work |
| Devices | list `kural.devices.v1` in `UD/User/globalStorage/state.vscdb`; key `KS/ssh/id_ed25519` | in place, key not copied. **Each device comes in as Machine** (no start by voice) until the user says otherwise | devices, with one question each |
| Recent folders, windows | same database, and `storage.json` | reads: one folder = one project, a `.code-workspace` = one project with several repos | his projects; Kural asks which belong together |
| Unsaved files | `UD/Backups` | in place (kept without asking, VS Code's default) | still open, still marked unsaved |
| Agents' copies (split) | temp folder `kural-…/split` (paths.js:155, index.js:1411) | not taken along. Looks once with `git worktree list` and offers to save changes. The user's own worktrees: never touched, never pruned | "Unfinished agent work" only if any |
| Remote (branch only) | `~/.kural/remote/*.json`, with the bot's token | in place if 2.0 has Remote | still paired |
| Voice files | `KS/voice` 58 MB, `KS/listen` 415 MB, voice branch: `KS/voice-mode` (own Python, cannot be moved) | in place if 2.0 uses the same files, else offers to delete | no second download |
| Dropped | Model Router data, search history, what Tab learned, crash reports; Gemini's `kural-gate` in `~/.gemini/config/hooks.json` | left on disk, not read; the gate entry is taken out if 2.0 has no Gemini (remove-data/core.js:27) | nothing |
## 3. The transition, step by step
| When | What happens | Extra care |
|---|---|---|
| Before | 1.3 shows the message. Checks: space, running answers, unsaved files | Agents working: wait. Terminals and dev servers end with 1.3 |
| During, Mac | waits until Kural is closed, copies 2.0 beside 1.3, checks, swaps, deletes 1.3 (mac-swap.sh:41-108) | needs about 1.5 GB free (my estimate: the app is about 600 MB unpacked); only the last copy is checked |
| During, Windows | silent setup deletes the folder, then unpacks (kural.nsi:129-131) | **stopped here = no Kural.** 2.0's setup must unpack beside, check, then swap |
| During, Ubuntu | password window, `dpkg -i`, then quit | see 1c, 2 and 3 |
| First start | 1. wait for a running 1.3 to end. 2. small copy to `UD/before-2.0`: settings, shortcuts, storage without the `secret://` rows, list of extension versions. 3. read chat titles. 4. open the folders that were open. 5. show what came along | 1.3 and 2.0 can run on the same data at once: the lock name holds VS Code's version (`ipc.net.ts:773-795`). 2.0 needs its own check. Each step writes a mark, so a stopped start goes on where it was |
| First 2 weeks | extensions that do not fit are switched off by VS Code; 2.0 lists them. No automatic extension updates until "Keep 2.0" | a newer extension may refuse 1.3's older editor |
| Way back | Settings > About > "Go back to 1.3": 2.0 downloads 1.3.0, checks it against a fingerprint built into 2.0 (the normal check refuses older versions), puts the settings copy back (merged in, so saved logins stay), installs | By hand works too: install 1.3.0 again, its data was never changed. Ubuntu accepts the older version (tested) |
| Chats made in 2.0 | stay in `UD/v2`. "Go back" also writes them as text copies into `KS/chats`, so 1.3's History lists them | without this extra work 1.3 does not show them; they return with the next 2.0 |

Side by side is not possible under the same name (same app, folder, package, link type). For testers: a separate "Kural Next" with its own names and a **copy** of the data, installed by hand.

| Failure | Today | For 2.0 |
|---|---|---|
| Disk full | download hangs (tested); Mac copy refuses and keeps 1.3; Windows may be left half installed | 1c no. 1; setup checks space first |
| Stopped half way | Mac: in the short gap between two renames the app is called `Kural.app.kural-old`: rename it back. Ubuntu: `sudo dpkg --configure -a`. Windows: run the setup again. Data is safe in all three | 2.0's first start continues |
| PC without admin rights | Windows: fine, installs per user (kural.nsi:7, 17). Mac: "Kural can't replace itself in /Applications (no permission)." and the download is shown. Ubuntu: needs the password, as every 1.x update does | keep all three |
| Windows, no certificate | the update should show no SmartScreen warning, because Kural downloads it itself (docs/windows-signing.md:10-11). Smart App Control or a company rule can still block it | buy a certificate before wider use |
| Mac, not notarised | the update does not ask again (quarantine mark removed, mac-swap.sh:112). macOS may ask once more for the microphone and "Kural Safe Storage" | Apple certificate: then this was the last time |
## 4. What the user sees
1. Bottom right in 1.3: **"Kural 2.0 is ready. Your chats and settings come along."** Buttons: Install and restart, What's new, Later.
2. Only if something runs: **"One chat is still answering. Update when it is done?"** Buttons: When it is done, Update now.
3. **"Downloading Kural 2.0"**, "120 of 210 MB", Cancel. Ubuntu asks for the password.
4. **"Kural closes now and opens again as 2.0."**
5. 2.0 opens: **"Welcome to Kural 2.0. Everything came along."** The list below, button: Continue. If something failed, say so instead: "2 things need you."
6. **"Which of these folders belong together?"** weld-module, cell-api, cell-panel, cell-deploy. Buttons: Make one project, Keep apart.
7. The last chat is open: **"You were here: Gas pre-flow time."** Small link: Go back to 1.3.

**What comes along** (made-up but realistic numbers, for the demo): 214 chats from 6 folders, 3 pinned. 17 extensions. 38 settings and 6 shortcuts. 5 rules, 3 skills, 2 commands. 2 connectors (Jira, GitHub). 1 device (cell-robot, Machine). 2 unsaved files. Claude login: "Uses your Claude Code login. Nothing was copied." Voice: 473 MB, not downloaded again.

| What changes | Where it went |
|---|---|
| Several windows | one window, projects in the drop-down at the top |
| Chat panel on the right | the Chat form; the Code form keeps the Explorer |
| Search & Ask | the Kural line at the bottom: type or talk |
| Model Router, Auto model | out of the way; Claude Opus is the default |
| Usage, account, profile icons at the bottom right | title bar and Settings |
| Purple | peacock; pick your own colour in Settings |
## 5. Proof and risks
| # | Test (real 1.3.0, installed from its release file, on all 3 systems) |
|---|---|
| 1 | One click from 1.3.0 to 2.0.0; also from 1.2.0 and 1.1.0 straight to 2.0.0 |
| 2 | 300 chats, 3 folders, 2 profiles: same number, titles, pins, order; an old Claude chat goes on |
| 3 | Fingerprints of `KS/chats`, `ssh`, `connector-keys`, `profiles` are the same before and right after the first start |
| 4 | 2 unsaved files, one without a name: both back with their text |
| 5 | Kill the computer in each phase (download, swap, first start): Kural starts and loses nothing |
| 6 | Disk full in each phase: a clear message, a Kural that starts |
| 7 | Clean Ubuntu 22.04 and 24.04 with only 1.3's packages: installs and starts |
| 8 | 20 common extensions (Python, clangd, GitLens, ROS…) work in 2.0, and in 1.3 again after "Go back" |
| 9 | Go back, use 1.3, update again: no chat twice, none lost |
| 10 | Windows standard user, company PC, path with ö and a space; a Mac where Kural is not in /Applications |

| Risk | Honest view |
|---|---|
| 1. Everyone gets 2.0 within a day, no slow start | biggest. Two weeks with "Kural Next" for testers first; keep the pre-release switch ready |
| 2. Windows without a rollback | a stop during unpacking leaves no Kural. Must be solved in 2.0's setup |
| 3. Same folders for both versions | simple and safe for logins, but a 2.0 fault can damage settings 1.3 needs. The copy at first start is not optional |
| 4. Signing | prove the new key with 1.3.0, not with 2.0.0 |
| 5. Shift from many windows to one | old chats and folders become projects by a guess. A wrong guess feels like lost chats, so ask, and keep "All chats" |

**Open for Adithya:** what happens with Gemini and Ollama chats (his AI list names only Claude, API key and ChatGPT)? My suggestion: readable, "Go on with Claude".
## 6. How 1.3 looks (to draw it small)
- Four columns, about 4 / 23 / 50 / 23 % of the width: activity bar, Explorer, editor, chat. Everything nearly black, thin lines, very little purple. Font: the system's, 14 px.
- **Dark:** side areas, title and status bar `#181818`, editor `#1f1f1f`, lines `#2b2b2b`, text `#cccccc`, quiet text `#9d9d9d`, inputs `#313131`, buttons `#7c5ce6`, chat accent `#8b6cef`, links `#a68af9`.
- **Light:** side areas `#f2f2f2`, editor `#ffffff`, lines `#d0d0d0`, text `#3b3b3b`, buttons `#6447d6`. Files: `extension/themes/*.json`, `extension/media/chat.css`.
- Title bar: back and forward arrows, a wide search field in the middle with the folder name, 4 small layout icons on the right.
- Activity bar, top to bottom: Explorer (white, with a purple line at its left when active), Source Control, Extensions, a magnifier with a small spark (Search & Ask). At the bottom: person, gear. Others are grey `#868686`. Explorer: "EXPLORER", folder name in bold capitals, files; the chosen file has a grey row `#37373d`; "OUTLINE" and "TIMELINE" folded at the bottom.
- Editor: one tab with a purple line on top (`#7c5ce6`), code in VS Code's Dark+ colours, green bar beside new lines.
- Chat: heading "KURAL". Tab line: chat title, then +, split, clock, gear. Messages you wrote sit in a box `#313131` with round corners (10 px); answers are plain text.
- Empty chat: `{K}`, "Kural", "AI-powered code editor", "A weapon, a voice for your ideas." After a change, a card "2 files changed": file names, +3 −0, Review, Undo, and Keep with a purple outline.
- Message box at the bottom, round corners: "Ask Kural something"; below it +, "Agent", the model name; right: a small ring, microphone, wand, and a round purple button with a white arrow up.
- Icon: rounded purple square (`#ae96fc` to `#7356e3`), white `{K}`. Status bar: branch and problems on the left; right: profile, "Usage 50% · resets 42m", account name, a spark, the router icon, bell.
- **Update message:** a VS Code notification, bottom right above the status bar, box `#202020`, line `#2b2b2b`, blue info icon. Today's exact words: **"Kural 2.0.0 is available. You have 1.3.0. Install it now? Kural restarts afterwards."** Buttons: **Install and restart** (purple), **What's new**, **Later** (updates.js:229-231). From Help > Check for Updates it is a window in the middle, without "Later". Then "Downloading Kural 2.0.0", "120 of 210 MB", Cancel; then "Kural 2.0.0 is ready. Kural closes and starts again…" (updates.js:260, 63, 354).
- Pictures in the repo (they show an older 1.x: two extra buttons in the chat heading, other hint text): `docs/screenshots/hero.gif` (whole window, best), `history.gif`, `get-started.png`, `inline-edit.gif`, `rename.gif`, `tab-completion.gif`, `tab-panel.gif`, `terminal-tab.gif`; icon `assets/icon.png`, `docs/logo.png`. No picture of the update message exists.
