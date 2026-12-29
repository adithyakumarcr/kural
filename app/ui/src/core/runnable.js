// Is this piece of code a command for the terminal? Then what Run sends there, else "". Pure: no store, no page.
const SHELL = /^(bash|sh|zsh|shell|console|terminal|shellsession|shell-session)$/i, NONE = /^(|text|txt|plain|plaintext)$/i;
// Without a language only lines that all begin with a program one knows count: a log or a text never gets a Run
const KNOWN = /^(?:sudo\s+)?(?:git|gh|glab|npm|npx|pnpm|yarn|bun|bunx|node|deno|python3?|pip3?|pipx|uv|uvx|poetry|pytest|conda|mamba|cargo|rustup|rustc|go|make|cmake|ctest|ninja|docker|docker-compose|podman|kubectl|helm|terraform|brew|apt|apt-get|dnf|pacman|snap|systemctl|journalctl|cd|ls|mkdir|rmdir|cp|mv|rm|cat|echo|touch|chmod|chown|ln|tar|unzip|zip|curl|wget|ssh|scp|rsync|export|source|ros2|colcon|rosdep|catkin_make|mvn|gradle|dotnet|php|composer|ruby|bundle|java|javac|tsc|vite|az|aws|gcloud|ollama|code|claude|codex|\.{1,2}\/[\w./-]+)(?=\s|$)/;
export function runnable(code, lang) {
  const sh = SHELL.test(lang || ""); if (!sh && !NONE.test(lang || "")) return ""; let l = String(code || "").replace(/\r\n?/g, "\n").split("\n").map((x) => x.trimEnd());
  // "$ git status" and what it said below: only the commands
  if (l.some((x) => /^\s*\$\s+\S/.test(x))) l = l.filter((x, i) => /^\s*\$\s+\S/.test(x) || /^\s*\$\s.*\\$/.test(l[i - 1] || "")).map((x) => x.replace(/^\s*\$\s+/, ""));
  // zsh knows no comments in a line that is typed. (Not where a "#" can be part of a text)
  if (!/<<|["'`]/.test(l.join("\n"))) l = l.map((x) => x.replace(/(^|\s)#(\s.*)?$/, "").trimEnd()); else if (!l.some((x) => x.includes("<<"))) l = l.filter((x) => !/^\s*#/.test(x));
  while (l.length && !l[0].trim()) l.shift(); while (l.length && !l.at(-1).trim()) l.pop(); if (!l.length || /[\x00-\x08\x0b-\x1f\x7f]/.test(l.join(""))) return "";
  if (!sh && !l.every((x, i) => !x.trim() || KNOWN.test(x.trim()) || /(\\|&&|\|\|?)$/.test(l[i - 1] || ""))) return ""; return l.filter((x, i) => x || l.some((y) => y.includes("<<"))).join("\n");
}
