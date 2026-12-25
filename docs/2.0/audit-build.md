# Audit: build, release, security, tests, docs

Tree: `feature/voice-mode` at `2e81075` (version 1.3.0-beta.1). Paths are relative to it; `lib/` means `extension/lib/`.
"Ran" = I executed it on a scratch copy. "Read" = from the code only. Nothing in the repositories was changed.

## 0. The short version

1. Security work here is better than "vibe coded": signed updates, pinned downloads, a tested permission table. Keep it (section 3b).
3. **Upgrades are stuck.** Kural is on VS Code 1.140; the weekly bot's upgrade branch fails Kural's own test every time, because it does not update `vscode.lock`.
4. **VSCodium itself is stuck at 1.143.1**, while VS Code is at 1.149.1. From 1.146 VS Code builds with pnpm, so Kural's source build script will not work there.
6. **CLAUDE.md (about 36,600 tokens) is too big for Kural's own reader**: with "Use my Claude Code setup" off, Kural silently drops it.

## 1. scripts/rebrand.py

886 lines, 27 functions, 46 compiled patterns, 39 `::warning::` messages (counted).
**15 functions edit the minified workbench** (chain at line 803). Three more built files are edited: `webview/pre/index.html`, `out/mainImpl.js`, `out/nls.messages.json`.

Ran all 15 on the real workbench files (VSCodium's .deb, hash checked against the lock files):

| VSCodium | Applied | Result |
|---|---|---|
| 1.140.06880 | 15 of 15 | no warnings, valid JavaScript; the 13 `rebrand-*` test files pass on the real file |
| 1.143.17232 | 14 full, 1 partly | `route_browser_to_kural`: the browser's "Add to Chat" buttons stay hidden |

So the edits survive small moves better than feared. The real problem is that **a miss is only a warning**: `build.yml` never looks for
`::warning::`, so a release could ship with a feature missing. Only `upstream-check.yml:49` collects the warnings.

"Source file" = where the same change goes in a source build. All were checked to exist in 1.140; the last column is 1.149.1.

| Function (line) | What it changes | If VS Code moves | In a source build | Still in 1.149.1? |
|---|---|---|---|---|
| `add_update_menu` (157) | Help > Check for Updates | no menu item | 1 line, `browser/actions/helpActions.ts` | yes |
| `drop_vscodium_welcome` (183) | VSCodium news and walkthrough | they come back | **vanishes** without VSCodium's patches | n/a |
| `hide_builtin_views` (204) | hides Search and Output | two search views | small patch, or Kural's own layout | not checked |
| `route_browser_to_kural` (250) | browser "Add to Chat" goes to Kural | button hidden or dead | patch, `browserEditorChatFeatures.ts` | yes |
| `hide_debug_views` (307) | hides Debug, Console, Ports | they show | small patch in `addViews`, or a layout choice | not checked |
| `add_plugins_tab` (406) | Plugins and Connectors tabs, 5.9 KB of injected code | falls back to its own side bar | **vanishes** if the views are native | yes (host file) |
| `add_os_toast` (481) | system notifications | falls back to in-window ones | small contribution using `IHostService` | not checked |
| `add_workspace_color_item` (504) | activity bar menu item | command only | 1 line, `activitybarPart.ts` | yes |
| `skip_github_probe` (533) | stops a Mac keychain question at every start | question returns | 1 line, or leave the speech service out | yes |
| `terminal_suggest_prefix` (556) | terminal suggestions match from the start | old matching | few lines, `simpleCompletionModel.ts` | yes |
| `fresh_browser` (581) | browser keeps no data | the setting still says the same | **vanishes**: the setting `ephemeral` already covers it | **function name gone** |
| `webview_microphone` (605) + `patch_webview_pre_text` (622) + `patch_main_permissions_text` (640) | microphone for Kural's page only | voice input dies | **vanishes** if chat is not a webview; else 3 small patches | yes |
| `small_edit_box` (694) | Ctrl+K box 2 lines high | box 5 lines | **vanishes** with a native inline edit | yes |
| `add_design_mode_button` (743) | button in the browser bar | shortcut only | 1 menu registration | yes |
| `keep_sidebar_when_maximized` (781) | side bar stays when chat is maximized | side bar hides | 1 line in `layout.ts`, or Kural's own shell | yes |

Not minified, and simple:

| Part | What | Better place |
|---|---|---|
| `main` 33-66 | names, ids, links, trusted sites | `product.json` in a source build |
| `main` 68-75 | package name, desktop name | `package.json` / `product.json` |
| `main` 80-89 | copies the extension, licence and notes | built-in extension folder |
| `main` 93-100 | moves Git's Ctrl+K shortcuts | patch to `extensions/git/package.json` |
| `main` 104-118 | logos | `resources/` |
| `rebrand_messages` (858) | "VSCodium" to "Kural" in 100 of 25,631 messages | **vanishes**: they come from the product name |

Tally of the 15 workbench edits in a source build: about 5 vanish, about 7 become patches of a few lines, 3 depend on the new layout.
**Advice:** Kural 2.0 should not carry `rebrand.py` forward. Until then, make the release build fail on any `::warning::` from it (about 3 lines).

## 2. Release chain and supply chain

### How a release is made
Tag `v*` on main > tests on 3 systems > build 3 packages > install and open each one > sign the list `SHA256SUMS` (Ed25519) > provenance > publish.

### How an update is checked (`lib/updates.js`, `lib/release-verify.js`): sound
| Step | Where |
|---|---|
| Only files from this repository's releases, over https | updates.js:73, 252 |
| No signed list: refuses to install | updates.js:254 |
| Signature checked, then the file's SHA-256 | updates.js:255, 266 |
| An old signed file cannot be offered as new | release-verify.js:50-58 |
| Time and size limits on downloads | update-net.js:6-10 |
| Ubuntu: root copies the file and checks the hash again | install-deb.sh:13-19 |
| Mac: old app kept until the new one is in place | mac-swap.sh, updates.js:135 |

### Downloads and their pins
| Input | Pinned? | Note |
|---|---|---|
| VSCodium, Electron | SHA-256, build stops on a mismatch | good: `codium.lock`, `vendor/electron-runtime.json` |
| shell-quote | per-file SHA-256 | good |
| GitHub Actions | commit ids | good |
| resedit (Windows icon) | lockfile, no install scripts | good |
| Voice (uv, Python packages), Whisper and speech runtimes | SHA-256 / `--require-hashes` | good |
| VSCodium's **source** in `fetch.sh:100` | **tag only** | a moved tag changes the source build |
| VS Code's npm packages (source build) | its lockfile, but install scripts run | hundreds of packages run code on the build machine |
| Antigravity installer `install.js:81`; npm `@openai/codex` `install.js:92` | not pinned | run after your click, same as the makers' own instructions |
| Ollama on Linux `ollama-install.js:205-219` | not signed by Ollama | the script runs as root after a password |

## 3b. Done well (keep in 2.0)

| What | Where |
|---|---|
| The permission decision is one pure function with a table test | `permission-policy.js`, `test/permissions.test.js` |
| A repository cannot switch on Auto; Kural is off in untrusted folders | `chat/index.js:119-123`, `package.json` capabilities |
| "Allow all" covers one kind of call and ends when mode, model or chat changes | `permission-policy.js:51-58, 183-186` |
| Links are followed before a path is judged, also dangling ones | `paths.js:17-31` |
| Gemini's gate refuses on any error, and stops Gemini if a tool ran without it | `agy-gate.js:19-20`, `agy.js:737-748` |
| The AI in the browser never publishes, in any mode | `browser/guard.js`; three `test/browser-*.test.js` files |
| Strict page rules (nonce, `default-src 'none'`) on every script-enabled Kural page I found | 9 pages |
| The SSH password is used once, never saved or on a command line | `ssh.js:4-10` |
| The extension has no npm packages; releases carry an SBOM and provenance | `build.yml:373-378` |
| CI has read-only rights by default, and really installs and opens each package | `build.yml:25, 103-339` |
| The Windows uninstaller refuses to delete a folder that is not Kural's | `installer/kural.nsi:40-83` |
| The documents name their own accepted risks honestly | docs/threat-model.md:28-43 |

## 4. Tests

Ran `node test/run.js` once, on a clone, with a temporary home folder: 2 min 7 s.

| | |
|---|---|
| Test files (`*.test.js`) | 172, about 21,960 lines |
| Result | **171 pass, 1 fails** (`devices.test.js`, 13 checks: this machine has no `ssh-keygen`, not a Kural bug) |
| Lines reported "ok" | 1,749 |
| Assertions | about 5,977 |
| Assertions that only match text in Kural's own source | about 109 (2 %), in 26 files. My count by pattern, so a low estimate |
| Files that need a fake `vscode` | 67 (39 %) |
| Files using a fake page (DOM) or `vm` | 15 |
| Live tests (`*.live.js`: real accounts, models or a browser) | 14, never run by `npm test` or CI; I did not run them |

- Most tests check behaviour, with stand-in programs for Claude, Codex, Gemini, Ollama and ssh. They are **the best specification of Kural** and
  should be used to check 2.0.
- The logic files without `vscode` (permissions, danger, paths, updates, gate, router) can move to 2.0 together with their tests.
- Weak spot: with no built app present, 11 "real workbench" parts are skipped. CI runs the tests **before** building, so there the patches
  are only tested on made-up snippets.
- Weak spot: no automatic test opens the app and clicks through a chat. CI only checks that a window opens and the extension says "ready".

## 5. Docs that agents read

| File | Characters | About tokens (÷4) |
|---|---|---|
| CLAUDE.md | 146,391 | **36,600** |
| AGENTS.md | 78,918 | **19,700** |

- 93 % of CLAUDE.md is one list, "Things that are easy to break": 93 entries, the longest 6,954 characters.
- Overlap: 560 of AGENTS.md's 688 longer lines are word for word in CLAUDE.md; 88 % of its 8-word runs are too.
- AGENTS.md was last changed on 27 Oct; CLAUDE.md has 115 commits against 7. So Codex works from notes two months old.
- **Cost:** an agent re-reads the file at every step (mostly from cache). 100 steps = about 3.7 million tokens for this file alone. The Kural Core
  record says most tokens went to such re-reading (docs/kural-core/README.md, "Where the tokens went").
- **Bug (ran):** `lib/chat/project.js:12, 55` stops at 60,000 characters. A 146,000-character CLAUDE.md is dropped whole, without a word
  (59,000 works). This hits any user with a big file when "Use my Claude Code setup" is off.

**What to do:** one CLAUDE.md of at most about 8,000 characters (what Kural is, layout, how to build and test, the ten rules that matter); AGENTS.md
becomes one line pointing to it. Move each long entry to a short note beside its code, read only when that part changes. Put dates and "who asked
for it" in Git, not here. File names in it are still right: none of the named js, py, sh and css files is missing.

## 6. On VS Code 1.140 while 1.149.1 is out

| | Version | Date of the source |
|---|---|---|
| Kural | 1.140.0, Electron 43.7.11 | 30 Sep 2026 |
| Newest VSCodium tag | 1.143.17232 (VS Code 1.143.1) | 27 Oct 2026 |
| Newest VS Code tag | 1.149.1, Electron 43.8.13 | 4 Dec 2026 |
| The bot's newest branch | VSCodium 1.143.17232, Electron 43.10.1 | 21 Dec 2026 |

1. **Kural is nine versions behind after nine weeks** (VS Code now ships about one a week) and misses their editor security fixes. I did not look up which fixes those are. Newer
   VS Code extensions may also refuse to install, because they ask for a newer editor.
2. **The bot cannot succeed.** It updates `codium.lock` but not `vscode.lock` (`upstream-check.yml:72`). I ran `test/vscode-source.test.js` on its
   newest branch: it **fails** ("1.143.17232" against "1.140.06880"). Three such branches wait since 7 Dec. Fix: let the script write both.
3. **VSCodium is a dead end for speed.** It has no tag after 27 Oct. While Kural needs VSCodium, it cannot go past 1.143.
4. **pnpm.** VS Code 1.145 has `package-lock.json`; 1.146 has `pnpm-lock.yaml` instead. `build.sh:130` runs `npm ci`, which needs the old file.
5. **The code moves fast:** TypeScript files under `src` went from 9,639 to 12,414. `src/vs/sessions` still exists (824 files, now 799), so it is
   being reworked; expect its provider contract to change.
6. Fair point: Kural already replaces Electron, so its Chromium is patched separately. Between 43.7.11 and 43.10.1 the pin file shows no
   Chromium change, only Node and libraries.

**Advice for 2.0:** build from Microsoft's source directly, take over only the VSCodium patches Kural wants (telemetry off, Open VSX, product values),
and start on 1.149.x, not 1.140. Then move up once a month, as its own small job.

## 7. Building from source

`fetch.sh`: VS Code at a fixed commit > VSCodium's repository at a tag > Kural's patches (**none today**) > VSCodium's changes > stamp.
`build.sh`: the exact Node version > `npm ci` > `gulp` compile and package.

| Need | Value | Source |
|---|---|---|
| Time, first build | 30 to 60 min; about 5 min later | `install.sh:5-6`, docs/wiki/Building-from-Source.md |
| Disk | up to 20 GB; about 40 GB for Docker | `build.sh:15`, wiki |
| Memory | 8 GB (Node is given 8 GB) | `build.sh:114`, wiki |
| Mac | Xcode command line tools, Python | CLAUDE.md:940 |
| Ubuntu x64 | compiler and 4 libraries; build on 22.04 | `install.sh:183-189` |
| Windows | only on Windows: Visual Studio 2022 C++ tools, Python, NSIS | `build.sh:12-14` |
| CI | `build-from-source.yml`: 3 machines, by hand only, limit 180 min each | the workflow |

- These times are the project's own notes. **I did not build**: this machine has 2 processors and 7 GB of memory.
- CLAUDE.md:940 says a real Windows build and the CI job "have NOT run". I could not see GitHub's run history.
- Releases today never use the source build. For 2.0 it must become the main one: run it on every merge, cache the packages, and give Windows its
  own machine. VS Code's install scripts then run in the build, so the job that builds must never hold the signing key (today that is already so).
- Daily work must not need a full build: keep the AI parts loadable by themselves, as `./install.sh --ext` does now.

## 8. Order of work

| When | What | Size |
|---|---|---|
| This week | bot writes `vscode.lock`; release stops on rebrand warnings; new chats start in Agent | small |
| This week | Shorten CLAUDE.md; say it when Kural drops a big instructions file | small |
| Next | Move today's Kural to 1.143 (one rebrand fix) | medium |
| 2.0 start | Source build on 1.149.x without VSCodium, pnpm, CI on 3 systems | large |
| 2.0 | Carry over the permission table, gate, updater and their tests unchanged; add a sandbox under Auto | medium |
| Before wider use | Apple and Windows certificates | money and paperwork |

## Not checked

- GitHub itself (secrets, branch rules, open pull requests, run history, published files): this session has no access.
- Real AI programs and devices, live tests, any Mac or Windows run, a source build.
- `lib/browser/page.js`, `design*.js`, `lib/split`, `lib/learn` and `lib/voice-mode` were searched, not read in full. In `multi` and `remote` I
  looked only at the size of the two notes files and the signing line.
