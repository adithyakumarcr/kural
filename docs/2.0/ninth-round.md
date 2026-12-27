# Ninth round (26 Dec 2026, evening): 11 points after the first look at alpha.2

This file wins over every older one in docs/2.0. His numbers are kept; 12 and 13 come from his pictures.
The rules at the top of [eighth-round.md](eighth-round.md) ("Rules for every area") stay in force word for word.

## chatgpt: points 1, 12
1. **ChatGPT's models are in the model menu.** The menu has a small heading per AI that is signed in: *Claude* with its models, *ChatGPT* with the models of his account (`model/list` of `codex app-server`, not the hidden ones, names as OpenAI writes them but calm: "GPT-6 Luna"). Under each heading its own limit line. Without ChatGPT the menu is as now, without headings.
   Choosing one makes **the chat run on ChatGPT**, with everything a chat can do: read, search, change files, commands, questions, plan, Stop, messages while it works, undo, the list of changes, cards for permissions, context size.
   - `app/host/chatgpt/`: a class with the same outside as `app/host/claude/process.js` (`Claude`), which turns `codex app-server` into the same messages. `chat.js` chooses by the model's id (`codex:<id>`) and else knows no difference.
   - **Permissions stay in one place.** Codex's own shell, unified_exec, view_image, apply_patch, web, connectors, browser and helpers are off, its sandbox is read only and it asks nobody. It works only with Kural's tools (`dynamicTools` of `thread/start`, answered in `item/tool/call`): Read, Glob, Grep, Edit, Write, Bash, AskUserQuestion, with Claude Code's names and inputs. Every call goes through the same `pre` / `permission` / `post` as Claude's, so secret files, machines, checkpoints and cards work the same. Lessons: `extension/lib/ai/tools.js`, `engine.js`, `codex.js`.
   - Changing the AI in the middle of a chat takes the conversation along, as Kural does when Claude can't open an old one, and one quiet line says so.
   - Only what Claude alone can do (skills, connectors, helpers) is missing; the chat says so when he asks for it. A chat of ChatGPT uses ChatGPT's limit.
   - Modes work the same. The quick things (names of chats, Enhance, Ask, commit messages) stay with Claude.
12. **Pictures: say the truth.** OpenAI's program gives no picture tool to a **free** ChatGPT account (checked in its source, `image_generation_available`). So `can(codex, picture)` is false on the free plan. The card then offers another AI that can, and says in one sentence: "ChatGPT makes pictures here only with a paid plan." Settings > AI says it, too. If no AI can, Claude is told so and says it, without a card that promises something.

## projects: points 2, 3, 4, 9
2. **The title bar has no project colour any more**: as before the eighth round. The bar at the left in Code keeps it, and so does the thin line of a tab.
3. **Folders in Manage project**: no "..." menu. At the end of the row stands one red bin: it takes the folder out of the project. Tooltip: "Take out of the project. The folder stays on your computer." It goes at once, with *Undo* in the message. "Find it..." stays where a folder is missing.
4. **Manage chats** has only one row: "4 chats, 1 folder" and *Clear chats*. No list of folders and no field for a new one. (Folders are made in the list of chats.)
9. **Projects are tabs, like in Chrome.** Every open project has its tab, always, also a single one. Opening or adding a project adds a tab and never takes another away. x or a middle click closes it. Tabs can be dragged to another place; the order stays after a restart. Many tabs get narrower, then the rest is in the arrow's list. Pins are gone everywhere (menu, words, keys, voice). Ctrl+1..3 stay Chat, Code, Board.

## codepage: points 7, 8, 13
7. **The chat beside the code can be pulled to any width**, also with one chat: from 270 pixels up to the whole window except the strip of icons at the left (48). The code gets what is left; nothing jumps back. The width stays after a restart and follows the window's size. A double click on the edge brings the normal width back.
8. **One bar at the bottom, to the very end of the window.** What stands at the right of VS Code's bar (who wrote the line, line and column, spaces, language, bell ...) stands at the right end of the **window**, under the chat, with the AI's limits as the last thing. It is one row: the editor and the page each draw their part of the same row, so nothing is missing or double at the seam at any width. A click there does the same as in the editor, tooltips and colours, too.
13. **No bright line at the left edge of the chat.** It stays there after he pulled it (the edge has the keyboard focus). Only somebody who gets there with Tab sees it.

## answers: points 10, 11
10. **Colour in the answers.** Numbers of lists and bullets in the accent colour; the head of a table in the accent colour on a soft ground of it, with a line; rows easy to tell apart; `code` in the text in the colour a string or a name has in the editor; numbers, yes/no and true/false in cells coloured like in code. Bold words and links stay calm. Measured contrast (4.5 : 1) in dark, light and every accent.
11. **Pictures in the chat.** `![words](path)` shows the picture, for files of the project, the chat's own folder and what he attached. A click opens it large. A picture Claude reads or makes can be seen in its step; pictures he attaches are seen in his message. Pictures from the web are loaded only after a click. Kural's instructions tell the AI that it can show pictures this way. Secret files and files outside stay closed, and only real pictures (by their first bytes) are shown.

## lead: points 5, 6
5. **Ask**: heading, switch, box and answer start at the same left edge and end at the same right edge as Search.
6. **Source Control**: the same edges for headings, message box, button and files, and Kural's letters in the message box.
