# Google Gemini and ChatGPT

Besides Claude, Kural can use **Google Gemini** (with your Google account) and **ChatGPT (Codex)** (with your ChatGPT
plan). Like Claude, Kural runs the official program in the background and uses its login: there's no key to paste
into Kural.

| | Google Gemini | ChatGPT (Codex) |
|---|---|---|
| Program | Google's [Antigravity CLI](https://antigravity.google/docs/cli) (`agy`) | [Codex CLI](https://developers.openai.com/codex/cli) (`codex`) |
| Account | a Google account: free, Google AI Pro or Ultra | ChatGPT Plus, Pro, Business or Enterprise (or an OpenAI API key) |
| Install (Mac, Ubuntu) | `curl -fsSL https://antigravity.google/cli/install.sh \| bash` | `brew install codex` or `npm install -g @openai/codex` |
| Install (Windows) | `irm https://antigravity.google/cli/install.ps1 \| iex` | `npm install -g @openai/codex` |

**Why Antigravity, not Gemini CLI?** Google stopped serving personal Google accounts in its older Gemini CLI on
26 Sept 2026 ("This client is no longer supported for Gemini Code Assist for individuals") and moved them to its
Antigravity program, which runs the same Gemini models. Kural uses Antigravity and calls it Google Gemini.

## Set it up

**Get started** → **Google Gemini** or **ChatGPT (Codex)**. Three steps, like Claude:

1. **Installed.** **Install for me** installs it in the background, and the page shows what's happening: the command,
   how long it has been running, its latest output, and a warning if it has printed nothing for a minute (a big
   download can be quiet; **Stop** ends it). If it's quiet for 3 minutes, Kural also asks whether to keep waiting. If
   the installer asks something ("continue? [y/N]"), Kural asks you in a pop-up and passes your answer on.
   - Gemini: Google's own installer (one program, no Node.js needed).
   - Codex: with whatever this computer has, Homebrew on a Mac, otherwise npm. Without Homebrew and Node.js, Kural says
     so and opens Node.js's download page ([nodejs.org](https://nodejs.org): a normal installer); then click **Install
     for me** again. If npm isn't allowed to write to its shared folder, Kural installs into `~/.npm-global` instead.

   Installed somewhere Kural can't find? **Choose the … file** (settings `kural.agyPath`, `kural.codexPath`).
   **Install in a terminal instead** runs the commands above in a terminal.
2. **Logged in.**
   - Gemini: Google's program has no login command; it logs in on its own screen. **Log in** runs that screen in a
     terminal beside the Get started page (full height, so nothing is hidden below) that Kural reads: Kural opens Google's login page in your browser by itself, and when the screen asks for
     the code Google shows after you log in ("authorization code"), Kural asks you for it in a pop-up and types it in.
     (You can also type in the terminal yourself.) Kural closes the screen once you're logged in. On Windows, the screen
     opens in a plain terminal.
   - Codex: **Log in** opens the login page in your browser. Log in there; the page turns green by itself. **Cancel** in
     the progress message stops waiting.
3. **A test.** One tiny request. When it passes, its models appear in the chat's model menu.

## What works

- The chat in every mode: it reads and edits files, runs commands, and each change can be kept or undone.
  - Codex asks Kural before each command in Multi-agent mode, like Claude.
  - **Gemini asks through Kural's approval gate.** Google's program has no editor protocol, but it runs *hooks*:
    Kural adds one entry, `kural-gate`, to `~/.gemini/config/hooks.json`, where Antigravity reads its hooks (your own entries stay; the file before
    is kept as `hooks.json.kural-backup`). Before each tool call Antigravity runs it and waits for Kural: the same cards
    and rules as Claude (files outside the project or that run code later, dangerous commands in **Multi-agent**, nothing in **Auto** except a change to the gate's own files; **Plan**
    and **Ask** change nothing). Undo's copy of a file is taken before the change is allowed. Antigravity's own modes
    still apply as well: in **Multi-agent** mode it runs no commands (the answer says which it didn't run); in **Auto** it
    runs them. A mode change stops approvals for the running answer and applies from your next message.
    - Your own `agy` in a terminal isn't affected: the gate says nothing when Kural didn't start it.
    - If `hooks.json` can't be read, Kural leaves it alone and doesn't start Gemini (it says why). If a change runs
      without the gate being asked (an Antigravity version without hooks), Kural stops Gemini and says so.
    - A project's own `.agents/hooks.json` (loaded by Antigravity only in trusted folders) runs alongside Kural's: it
      can add a "no" but can't overrule Kural's. It still runs its own command, so trust only folders you trust.
    - Needs Antigravity 1.3.4 or newer. Kural doesn't start an older one (it never asks the gate): Get started shows
      the version it found and an **Update for me** button (it runs `agy update`; Google's installer leaves an
      existing agy as it is), and the chat says to update it.
    - Checked with the real Antigravity (agy 1.3.4, 13 Oct 2026): a "no" from Kural stops the step, also in Auto.
      `scripts/verify-agy-gate.sh` checks it again on a computer where `agy` is logged in (after an Antigravity update).
  - Gemini can't read attached pictures directly: Kural saves them where it can open them and tells it where.
- Ask, Ctrl+K, Apply, commit messages and plain words in the terminal use the chat's model, so these too.
- The usage meter: Codex has a Session (5-hour) and a Weekly limit, like Claude: the status bar shows its Session.
  Gemini has only weekly limits: the status bar shows its name. Hover for every limit; the AI Usage panel has them all.
- Kural Settings (person icon in the status bar): who's logged in, the usage page, switch account, log out.
- [[Multi-agent Mode]]: with ChatGPT and Gemini it works like the old Agent mode (one answer); only Claude splits a big request between agents for now.

## Connectors

- **ChatGPT (Codex)**: added the same way as Claude's (see [[Chat]]): **Extensions → Connectors**, *Connectors for*
  ChatGPT → **Add connector** (a searchable list, Popular ones first; fill in a token or folder only if it asks).
  **Sign in** opens the login in your browser when one needs your account. **Add one by hand** takes a command or a web
  address (like `codex mcp add`); **remove** is the trash icon. New ChatGPT chats use them. It can't use connectors that
  need a key header (like GitHub's) or the older SSE kind (Atlassian, Asana); the list says so.
- **Google Gemini**: Kural can't add connectors yet.
- **Claude**: its connectors are on Claude's page (see [[Chat]]).

## What needs Claude

- Claude Code's plugins, skills and hooks
- Linking Jira tickets
- [[Devices]] work with Claude and Codex, not with Gemini (it can't ask before running a command there)

## Switching between them

Switching a chat between Claude, Gemini, Codex and your own model works in every direction, in the middle of a
conversation: the new model gets the conversation so far (what you asked and sent, the answers, the steps and their
results, the files changed, the plan and to-do list, your pictures and PDFs, including attachments sent while it answered).
A long conversation gets an overview that fits the next model, with a complete local record it can read to recover
omitted details (see [[Model Router]]). The same happens when you switch an AI's account or log in again:
a Codex or Gemini chat starts a new conversation that gets the old one; a Claude chat simply goes on.

With **Auto**, Kural also moves a chat to another AI when its AI is at 80 % of a usage limit (Claude to ChatGPT (Codex)
first, then Gemini), and when an answer stops because the limit was reached it carries that request on with another AI
at once.

**Switch to another AI near a limit**, on each AI's page in Kural Settings, applies this protection to manually selected
models too. Turn it on, then set the points on that page: "Move the chat to another AI when the Session limit is [70] %
used or a Weekly limit is [70] % used" (default 70%; Gemini has Weekly only). Kural waits for active work to finish, preserves
the same chat and continues a paused request with another available service below its points. See [[Account and Updates]].
