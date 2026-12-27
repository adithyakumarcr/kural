// What the settings pages start with. Owner: settings
// A device. machine: it can move or weld, so only his own key starts something on it. state: "reachable" or why not
export const DEVICES = [
  { id: "cell-robot", t: "Robot controller", machine: true, state: "reachable", project: "weld-cell", at: "192.168.0.10", user: "service" },
  { id: "panel-pi", t: "Shows the operator panel", machine: false, state: "reachable", project: "weld-cell", at: "panel-pi.local", user: "pi" },
  { id: "lab-pi", t: "Small computer in the lab", machine: false, state: "off since Friday", project: "line-scanner", at: "192.168.7.21", user: "pi" },
];
// A service or a set of skills. out: he has to sign in again. reads, writes: what it may do (writing always asks first). skills: [name, what it does]
export const CONNECTORS = [
  { id: "azure", kind: "service", t: "Azure DevOps", s: "Work items, pull requests, pipelines", on: true, reads: "Work items, pull requests, pipelines and their logs", writes: "Comments, new pull requests, the state of a work item" },
  { id: "github", kind: "service", t: "GitHub", s: "Issues and pull requests", on: true, reads: "Issues, pull requests, checks", writes: "Comments, new issues and pull requests" },
  { id: "figma", kind: "service", t: "Figma", s: "Read designs", on: true, out: true, reads: "Sizes, colours and texts of a design you link", writes: "" },
  { id: "skills", kind: "skill", t: "Team skills", s: "From your team’s own Git", on: true, from: "dev.azure.com/team/skills", skills: [["/prd", "Write down what we build"], ["/review", "Check a change like the team does"], ["/code-debug", "Find the cause, step by step"]] },
];
// In this order. state: "in use" | "ready" | "not set"
export const ACCOUNTS = [
  { id: "claude", t: "Claude", s: "Max plan", state: "in use", order: 1 },
  { id: "key", t: "API key", s: "", state: "not set", order: 2, perDay: 10 },
  { id: "chatgpt", t: "ChatGPT", s: "", state: "not set", order: 3 },
];
export const PREFS = {
  limit: "wait",                                         // at the 5 hour limit: wait | key | chatgpt | ask
  allowed: [{ cmd: "pytest", project: "weld-cell" }, { cmd: "npm test", project: "weld-cell" }],   // what Kural may run without asking, per project
  notify: "always", awake: true, storage: 1.2,             // always | away | never. storage in GB
  mic: "Headset microphone",
  editor: {},                                            // the settings of VS Code he changed: "editor.minimap.enabled" -> true. The list is EDITOR below
};
export const TAB_SPEEDS = ["Instant", "Fast", "Normal", "Relaxed", "Slow"];   // the same list as in the panel tab Tab Completion
// The settings of the editor, a part of the real list of VS Code and Kural 1.x. [id, start value, text, kind] kind: a list = choice, "n" number, "t" text, else switch
export const EDITOR = [
  ["editor.fontSize", 13, "Controls the font size in pixels.", "n"],
  ["editor.fontLigatures", true, "Draws >= and => as one sign, if the font can do it."],
  ["editor.tabSize", 4, "The number of spaces a tab is equal to.", "n"],
  ["editor.wordWrap", "off", "Controls how lines should wrap.", ["off", "on", "wordWrapColumn", "bounded"]],
  ["editor.minimap.enabled", false, "Controls whether the minimap is shown."],
  ["editor.lineNumbers", "on", "Controls the display of line numbers.", ["off", "on", "relative", "interval"]],
  ["editor.renderWhitespace", "selection", "Controls how the editor should render whitespace characters.", ["none", "boundary", "selection", "trailing", "all"]],
  ["editor.cursorBlinking", "blink", "Controls the cursor animation style.", ["blink", "smooth", "phase", "expand", "solid"]],
  ["editor.cursorStyle", "line", "Controls the cursor style.", ["line", "block", "underline", "line-thin"]],
  ["editor.stickyScroll.enabled", true, "Shows the nested current scopes during the scroll at the top of the editor."],
  ["editor.bracketPairColorization.enabled", true, "Controls whether bracket pair colorization is enabled or not."],
  ["editor.guides.indentation", true, "Controls whether the editor should render indent guides."],
  ["editor.renderLineHighlight", "line", "Controls how the editor should render the current line highlight.", ["none", "gutter", "line", "all"]],
  ["editor.scrollBeyondLastLine", true, "Controls whether the editor will scroll beyond the last line."],
  ["editor.formatOnSave", false, "Format a file on save. A formatter must be available."],
  ["files.autoSave", "off", "Controls auto save of editors that have unsaved changes.", ["off", "afterDelay", "onFocusChange", "onWindowChange"]],
  ["kural.tabCompletion.enabled", true, "Suggests the next words in grey while you type. Tab takes them."],
  ["kural.tabCompletion.speed", "Fast", "How soon a suggestion appears.", TAB_SPEEDS],
  ["kural.selection.buttons", true, "Shows Ask or change and Add to chat beside marked code."],
  ["kural.claude.path", "", "Path of Claude Code. Empty: Kural finds it.", "t"],
  ["kural.git.path", "", "Path of Git. Empty: Kural finds it.", "t"],
];
