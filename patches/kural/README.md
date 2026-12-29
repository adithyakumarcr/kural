# Kural's patches to VS Code

Source patches for the build from source (`scripts/vscode/`). `fetch.sh` takes VS Code at the commit in `vscode.lock`, makes
**VSCodium's changes** the way its own build does, and then applies every `*.patch` here, in name order, with `git apply`. So
these patches are made against VS Code *with* VSCodium's changes, for all three systems.

## Numbers

Kural 2.0 (the 1.x ones, 0100-0102 and 0200-0203, went with the Projects bar in Dec 2026):

- `0100-one-window`: the link to `app/frame/`, which owns the only OS window; a workbench is a view in it. Without
  `<app>/frame/main.js` VS Code is as always. On a Mac the menu bar goes through `app/frame/menu.js` before it is set, quitting
  waits for Kural's answer also without a workbench, and links and files that start Kural reach its page.
- `0105-threads`: 32 file threads instead of 4 for the main process, through which every project's editor reads and saves: a network
  drive that is gone would hold the 4, and nothing was saved in any project.
- `0110-defaults`: settings that are different in Kural 2.
- `0120-workbench`: a project's name without "(Workspace)", no account and no empty remote button, a Ctrl K box of two
  lines, no question for a GitHub login at the start; whether something runs in a workbench (before Kural closes an unused one).
  Also there: questions of VS Code go to Kural's page (`ask.contribution.ts`, `app/frame/ask.js`, `views/Asked.vue`); without an
  answer of the page within 2 s VS Code's own box appears. Small boxes and messages stand in the middle of the window.
  Small boxes are as high as Kural's search box and the whole window is dimmed with them (`KuralDim`, `code.dim`); none opens
  over the Ctrl K box while he types there. With the chat beside the code the page draws the bell's list (`bell.contribution.ts`,
  `ui/src/core/Bell.vue`). In a narrow side bar a repository shows its name and branch, buttons come with the mouse.
- `0125-look`: the text size of VS Code's interface counts at once and everywhere.
- `0127-branch`: status bar and Source Control show the repository of the open file. Every repository stands under
  the other in Changes, open with changes, folded without, until he folds one himself.
- `0128-tip`: a folder in the Explorer says in its tooltip what Kural may do there ("Can edit, has changes") also when files in it
  changed; VS Code said "Contains emphasized items" instead.
- `0130-less`: `gone.ts` lists the commands and settings Kural doesn't offer (second windows, closing a workbench, the chat); an
  editor that wants a window of its own opens in a tab; Help > About names Kural first; Run and Debug, Debug Console, Output and Ports show their tab only while they are open; no adding and removing
  of folders in the editor (that is the project's page), no commands for the makers of VS Code.
- `0140-ask`: the switch Search | Ask in the Search view, and the Ask page (`contrib/kural/browser/find.ts`; the questions
  themselves are the bridge's and the host's); `_kural.where` tells where a status bar item stands.
- `0145-terminal`: the suggestions in the terminal are only what begins with what was typed; `_kural.terminal.suggest` brings the line of
  Kural's model into the open list without changing what Enter does (`bridge/terminal.js`; without this patch it takes VS Code's Ctrl+Space).

They are written by `scripts/app/patches.sh` from `build/vscode-src`: everything that differs from the state `fetch.sh` noted before
Kural's patches. Every hunk needs a comment with the reason and Kural's name in it. The script writes nothing when a changed file
is in none of its lists, or when the patches, put on that state again, don't give exactly this source. Number a new one by topic.

Name a patch `NNNN-what-it-does.patch`. Its name goes into the app's `product.json` (`kuralSource.patches`), and
`rebrand.py` skips the patches that are already in the source when `kuralSource` is there.

## Making a patch

1. `scripts/vscode/fetch.sh [folder]`: the source, with the patches that are there. It stops when that folder was changed by hand
   since (`--force` goes on, and keeps the old state as `refs/kural/before-<date>` in it).
2. Edit there, build with `scripts/app/build.sh`, try it.
3. A file that is in no patch yet: add it to a `write` line in `scripts/app/patches.sh`.
4. `scripts/app/patches.sh` (`KURAL_VSCODE=<folder>` for another source than `build/vscode-src`; `--check` writes nothing).
5. `node scripts/app/test/patches-fit.test.js`: a fresh source for Linux, Mac and Windows from what is on this computer. GitHub does the same
   with the real addresses on every pull request.

Keep a patch small and about one thing; put the reason in a comment where the code changes. When `vscode.lock` moves to a new
VS Code, every patch is tried again on the new source: fix the ones that stop applying and keep their numbers.
