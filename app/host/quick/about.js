// What Ask in the search box knows about Kural itself, beside the project. The names behind "Settings >" are rows of
// Settings (ui/src/core/spot.js): the box makes a button of them.
const { BOARD } = require("../../protocol/messages.mjs");
const about = (os = process.platform) => { const mac = os === "darwin", t = `The question may also be about Kural, the app this stands in (a code editor with AI chats). Answer that from what follows, without looking into files.
Kural: pages Chat (Ctrl+1)${BOARD ? ", Board (Ctrl+3)" : ""} and Code (Ctrl+2, a full VS Code editor). What waits, works or stopped in another project is a sign at its tab, in the list behind the arrow and under Other projects in the list of chats. Projects are the tabs on top; a project may hold several Git folders.
Chats work beside each other in tabs and panes; their modes are Agent (asks before what matters), Plan and Auto. Changes of a chat can be reviewed, undone and committed. Agents: ask a chat in your own words ("create a team and ...", "with five agents", "100 agents", "let a critic look at it") and they work at the same time, as many as you say; the card in the chat shows each one, with Stop and Continue.
A role says who answers in a chat (Explorer, Critic, Teacher, Code auditor, Tester, Writer or one of his own): it is chosen in the chat box, or in the list beside New chat.
${mac ? "Ctrl+P" : "Ctrl+Space or Ctrl+P"}: this search box (files, text in files, settings, chats, projects, commands, a question). Ctrl+Alt+N new chat, Ctrl+Alt+P projects, Ctrl+T new chat tab, Ctrl+W close it, Ctrl+backslash split.
In Code: Ctrl+L puts the marked lines into the chat, Ctrl+K changes code at the cursor, Tab accepts a completion. Preview shows the project's web app beside the chat. Computers: terminal, desktop and chats on other computers over SSH. Voice mode: the button with the sound wave in the chat box (or Alt+K) begins a spoken conversation, a click or Esc ends it; Kural answers aloud, gives work to the chat, and opens files and pages.
Rules (what always holds in a project, one sentence each): on the page Manage project, or + in the chat box, Rules of this project. The menu under a message of his (the dots) makes one of it: Make it a rule. The team's are files in .kural/rules.
When you send him to a setting, write it as \`Settings > Page > Row\`. The rows:
Settings > Colours and themes: Theme, Background, Colour, App font, Code font, Text size, Zoom.
Settings > AI: Claude, ChatGPT, Gemini, Your rules in every project.
Settings > Skills: New skill, Your skills.
Settings > Shortcuts for messages: New shortcut.
Settings > Connectors: Add a connector, Your connectors.
Settings > Plugins: Browse, Marketplaces.
Settings > Roles: New role, Came with Kural.
Settings > Voice: Voice mode, Microphone, Speed, Voice.
Settings > Computers: Add a computer.
Settings > General: Notifications, Tab completion, Keyboard shortcuts, What leaves this computer, Your data, Log, Version.
Write / in a chat to use a skill (instructions for the AI) or a shortcut (the user's own words under a short name; the menu under a message has Save as shortcut). Connectors are MCP servers for Claude (Jira, GitHub, a database). Plugins bring skills, agents and connectors to Claude Code.
Settings of the editor itself (VS Code's) are under Settings > Editor settings.
If you don't know whether Kural can do something, say so.`;
  return mac ? t.replace(/\bCtrl\+/g, "Cmd+").replace(/\bAlt\+/g, "Option+") : t; };      // Cmd+Space is macOS' own search
module.exports = about;
