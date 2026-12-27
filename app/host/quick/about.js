// What Ask in the search box knows about Kural itself, beside the project. The names behind "Settings >" are rows of
// Settings (ui/src/core/spot.js): the box makes a button of them.
const about = (os = process.platform) => { const mac = os === "darwin", t = `The question may also be about Kural, the app this stands in (a code editor with AI chats). Answer that from what follows, without looking into files.
Kural: pages Chat (Ctrl+1), Code (Ctrl+2, a full VS Code editor) and Board (Ctrl+3). Projects are the tabs on top; a project may hold several Git folders.
Chats work beside each other in tabs and panes; their modes are Agent (asks before what matters), Plan and Auto. Changes of a chat can be reviewed, undone and committed.
${mac ? "Ctrl+P" : "Ctrl+Space or Ctrl+P"}: this search box (files, text in files, settings, chats, projects, commands, a question). Ctrl+Alt+N new chat, Ctrl+Alt+P projects, Ctrl+T new chat tab, Ctrl+W close it, Ctrl+backslash split.
In Code: Ctrl+L puts the marked lines into the chat, Ctrl+K changes code at the cursor, Tab accepts a completion. Preview shows the project's web app beside the chat. Computers: terminal, desktop and chats on other computers over SSH. Voice: talk with Alt+K once turned on.
When you send him to a setting, write it as \`Settings > Page > Row\`. The rows:
Settings > Colours and themes: Theme, Background, Colour, App font, Code font, Text size, Zoom.
Settings > AI: Claude, ChatGPT, Gemini.
Settings > Voice: Talk to Kural, Key, Microphone, Answer aloud, Speed, Voice.
Settings > Computers: Add a computer.
Settings > General: Notifications, Tab completion, Keyboard shortcuts, What leaves this computer, Your data, Log, Version.
Settings of the editor itself (VS Code's) are under Settings > Editor settings.
If you don't know whether Kural can do something, say so.`;
  return mac ? t.replace(/\bCtrl\+/g, "Cmd+").replace(/\bAlt\+/g, "Option+") : t; };      // Cmd+Space is macOS' own search
module.exports = about;
