# Getting Started

This page is about Kural 1.x. For versions `2.0.0-…` read [Kural 2](#kural-2) at the end.

## 1. Install Kural

Two ways: if you're comfortable with a terminal, install with `./install.sh` from the repository (Mac with Apple Silicon
or Ubuntu: it builds Kural on your computer; see the end of this section). If not, install with the `.dmg`, `.exe` or
`.deb` file below, but be aware of the warnings and permission questions from your operating system: Kural isn't signed
with a paid Apple or Microsoft certificate yet, so macOS and Windows warn before its first start (the table says how to
get past them), and Ubuntu asks for your password to install it.

Download the file for your computer from [Releases](https://github.com/adithyakumarcr/kural/releases). Versions marked
**Pre-release** (like `1.1.0-alpha.3`) are test versions.

| Your computer | File | How |
|---|---|---|
| Mac with Apple Silicon (M1–M5) | `Kural-…-macos-arm64.dmg` | Open it, drag **Kural** into **Applications**. Kural isn't signed with a paid Apple ID: the first time, open it, then System Settings → Privacy & Security → **Open Anyway**. (Verify the download first: see `docs/release-signing.md`.) |
| Ubuntu 22.04 / 24.04 (x64) | `kural_…_amd64.deb` | `sudo apt install ./kural_*_amd64.deb`, then open **Kural Code Editor**, or type `kural .` in a folder. |
| Windows 10 / 11 (x64) | `Kural-…-windows-x64-setup.exe` | Run it. No admin rights needed. Windows will probably say **"Windows protected your PC"** with only **Don't run**: the installer isn't code-signed yet. Click the small **More info** link, then **Run anyway**. Kural's own updates don't ask again. |

Building from the source instead: `./install.sh` in the repository (Mac or Ubuntu). `./install.sh --fresh` installs like
a brand-new user (your Kural settings and chats move to a backup folder first). `./install.sh --from-scratch-install`
goes further, for testing a first start: Kural's data is deleted (no backup), Claude Code, Codex and Antigravity are
logged out on the computer, the macOS permissions you gave Kural are reset, and, if you say so, those programs are
removed too. It asks before changing anything; Ollama and its models stay.

## 2. Welcome to Kural

Kural opens the editor's **Welcome** page when there are no editors to restore. Under the title it shows your Kural
version ("Unreleased version · branch (commit)" for a build from the code). **Start** has New File, Open File,
Open Folder and Clone Git Repository; **Recent** reopens projects; **Walkthroughs** includes **Get started with Kural**,
the editor's **Learn the Fundamentals** and guides from your installed extensions. There's no VSCodium content on it
(its "Get started with VSCodium" walkthrough and "VSCodium Announcements" are gone, and Kural fetches nothing from
VSCodium's GitHub); the editor's own texts say Kural, and Help → Report Issue opens Kural's issues.

Open it again with **Kural: Welcome** in the Command Palette or **Help → Welcome**. The checkbox at the bottom controls
whether it appears on startup; an existing startup preference is respected. It also comes back when you close the last
editor tab (not when that tab was Welcome itself); setting `kural.welcomeWhenEmpty` turns that off.

In **Get started with Kural**, choose **Set up your AI** to open the setup page. Pick Claude, Google Gemini,
ChatGPT (Codex) or your own model. Any one is enough; you can add others later.
Kural checks every step and helps with it. Until one way passes, nothing runs in the background, so there are no errors.

### Claude

1. **Claude Code installed.** **Install for me** runs Anthropic's official installer in a terminal. Installed somewhere
   Kural can't find? **Choose the claude file…** (setting `kural.claudePath`).
2. **Logged in.** **Log in** opens your browser. You need a Claude Pro, Max, Team or Enterprise plan, or an Anthropic
   Console account (the free plan doesn't include Claude Code).
3. **A test.** One tiny request to Claude. If it fails, the page shows the error and what it means.

### Your own model

1. **Ollama.** **Install Ollama**: Kural downloads Ollama from ollama.com, installs it and starts it (progress in a
   notification; on Ubuntu the system asks for your password). If it fails, the message offers ollama.com instead.
2. **A model.** Pick one you have, or download one that fits your computer's memory (the page suggests a few).
3. **A test.** One request to that model, the way Kural will use it.

### Google Gemini or ChatGPT (Codex)

The same three steps for Google's Antigravity CLI (Gemini) or OpenAI's Codex CLI: installed (**Install for
me** installs in the background and shows what it's doing), logged in (**Log in** opens the login page in your browser),
and a test. See [[Google Gemini and ChatGPT]].

### Optional

- **Git**: lets Kural see what changed in your project, and write commit messages.
- **A Tab Completion model** (a small code model, about 1 GB): suggestions in a few hundred milliseconds, offline. See
  [[Tab Completion]].

Open the page again any time: Command Palette → **Kural: Get Started**, or the [[Account|Account and Updates]] menu.
If Claude stops working later (Claude Code removed, logged out), Kural notices and opens the page at that step.

## 3. Your first change

Open a project folder (**File → Open Folder…**). In the chat on the right (**Ctrl+L**, **Cmd+L** on a Mac), ask for a
change in plain words: "add a function that returns the items low on stock, with a test". Kural reads your project,
edits the files and shows each change; keep it or undo it. See [[Chat]].

## Kural 2

Kural 2 is a new program that takes the place of 1.x. Install it like 1.x (the table above; close Kural first).

1. **Your AI.** Kural 2 works with Claude Code and your login. If it is missing, a line above the chat box offers
   **Install**, then **Sign in**. ChatGPT is added under **Settings**, **AI**. On Windows install
   [Git for Windows](https://git-scm.com/download/win) first: Claude Code runs its commands in its bash.
2. **From 1.x.** The first page offers **Bring over from Kural 1.3**: chats, settings, extensions and computers. It is
   copied, and nothing in 1.x is changed. You can do it later too, in **Settings**.
3. **Your project.** **Open folder...** on the first page. Each project is a tab: **Chat** to say what should change,
   **Code** for the editor. What works or waits for you in another project is a sign at its tab and a line under your chats.

Kural 2 keeps its data in folders of its own:

| | Settings and chats | Extensions |
|---|---|---|
| **Mac** | `~/Library/Application Support/Kural 2` | `~/.kural-2` |
| **Ubuntu** | `~/.config/Kural 2` | `~/.kural-2` |
| **Windows** | `%APPDATA%\Kural 2` | `%USERPROFILE%\.kural-2` |

**Settings**, **General** shows which version you have (on Ubuntu also `kural --version`). To go back to 1.x, see the end of the
[release notes](https://github.com/adithyakumarcr/kural/releases).
