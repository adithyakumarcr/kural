// Tab completion in words: who answers, and the card that offers the model on this computer and shows its download.
export const WAY = { auto: "Automatic", local: "This computer", claude: "Claude", off: "Off" };
export const way = (prefs) => (prefs.tab === false ? "off" : prefs.tabBy === "local" || prefs.tabBy === "claude" ? prefs.tabBy : "auto");
const named = (model) => (/:1\.5b/.test(model) ? "Qwen 1.5B" : /:3b/.test(model) ? "Qwen 3B" : model);
export function how(prefs, tab) {
  if (way(prefs) === "off" || !tab) return "";
  if (tab.job) return `Downloading the model, ${tab.job.percent}%`;
  if (tab.engine === "claude") return "Claude, over the internet";
  if (tab.local === "ready") return `On this computer, ${named(tab.model)}`;
  return tab.local === "stopped" ? "Ollama isn’t running" : tab.local === "missing" ? "Ollama isn’t on this computer" : tab.local === "nomodel" ? "The model isn’t downloaded" : "";
}
const WHY = "Tab completion can be about ten times faster with a small model on this computer.";
const INSTALL = "curl -fsSL https://ollama.com/install.sh | sh";
const no = { t: "Not now", what: "no" };

/** -> {text, short, buttons: [{t, what?, model?, copy?, main?}]} or null. */
export function card(tab, platform = "") {
  if (!tab) return null;
  if (tab.job) return { text: `Downloading the model for Tab completion… ${tab.job.percent}%`, short: `Downloading… ${tab.job.percent}%`, buttons: [{ t: "Stop", what: "stop" }] };
  if (!tab.ask) return null;
  if (tab.error) return { text: tab.error, short: "Tab completion: it didn’t work", buttons: [tab.local === "stopped" ? { t: "Try again", what: "start", main: true } : { t: "Try again", what: "download", model: tab.tried || "qwen2.5-coder:1.5b-base", main: true }, { t: "Close", what: "no" }] };
  const short = "Faster Tab completion...";
  if (tab.local === "ready") return { text: "Tab completion now runs on this computer.", short: "Tab completion is ready", buttons: [{ t: "Close", what: "no" }] };
  if (tab.local === "stopped") return { text: `${WHY} Ollama is installed here but not running.`, short, buttons: [{ t: "Start Ollama", what: "start", main: true }, no] };
  if (tab.local === "missing") {
    const linux = /linux/i.test(platform);
    return { text: `${WHY} It needs Ollama, a free program. ${linux ? "Run the command from ollama.com in a terminal" : "Install it from ollama.com/download"}, then check again.`, short,
      buttons: [{ t: linux ? "Copy command" : "Copy address", copy: linux ? INSTALL : "https://ollama.com/download" }, { t: "Check again", what: "check", main: true }, no] };
  }
  if (tab.local !== "nomodel") return null;
  return { text: `${WHY} ${tab.big ? "1 GB, or a smarter one with 2 GB," : "1 GB"} from ollama.com.`, short,
    buttons: [{ t: "Download", what: "download", model: "qwen2.5-coder:1.5b-base", main: true }, ...(tab.big ? [{ t: "Smarter, 2 GB", what: "download", model: "qwen2.5-coder:3b-base" }] : []), no] };
}
