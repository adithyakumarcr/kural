// The colours and fonts of this workbench follow Kural's. Written to the user's settings only when Kural's side changed:
// what he changes in VS Code's own settings stays until then. The colour theme is the exception: Code always wears Kural's,
// also after he picked another one there. The project's colour is in its workspace file, which only the host writes.
const vscode = require("vscode");

const KEY = "look";
const THEME = ["workbench.colorTheme", "workbench.preferredDarkColorTheme", "workbench.preferredLightColorTheme"];      // compared with what stands there, not with what Kural wrote last
// Tamil on Linux: another font (Noto Sans Grantha) says that it has these letters and draws boxes, so the right one stands by name (as in app/ui/src/fonts.css)
const TAMIL = process.platform === "linux" ? "'Noto Sans Tamil', 'Lohit Tamil', " : "";
module.exports = (context) => {
  async function look({ mode, colors = {}, ui, code, size }) {
    const was = { ...context.globalState.get(KEY, {}) }, now = {};
    now["workbench.colorTheme"] = mode === "light" ? "Kural Light" : "Kural Dark";
    now["window.autoDetectColorScheme"] = !!colors.system;
    // with "System" VS Code wears the preferred one: Kural's defaults (package.json), not one he picked
    now["workbench.preferredDarkColorTheme"] = now["workbench.preferredLightColorTheme"] = undefined;
    const blocks = { "[Kural Dark]": colors.dark, "[Kural Light]": colors.light };
    now["workbench.colorCustomizations"] = blocks;
    if (code) now["editor.fontFamily"] = now["terminal.integrated.fontFamily"] = `'${String(code).replace(/['"]/g, "")}', ${TAMIL}monospace`;
    if (size) now["editor.fontSize"] = now["terminal.integrated.fontSize"] = now["workbench.experimental.fontSize"] = size;
    // the Explorer, the tabs and the status bar follow the app's own font and size too
    if (ui) now["workbench.experimental.fontFamily"] = `'${String(ui).replace(/['"]/g, "")}', ${TAMIL}system-ui, sans-serif`;
    const config = vscode.workspace.getConfiguration();
    for (const [k, value] of Object.entries(now)) {
      if (!THEME.includes(k) && JSON.stringify(was[k]) === JSON.stringify(value)) continue;
      let v = value;
      if (k === "workbench.colorCustomizations") {
        // only Kural's two blocks; his own colours beside them stay
        v = { ...config.inspect(k)?.globalValue };
        for (const [name, c] of Object.entries(blocks)) if (c && Object.keys(c).length) v[name] = c; else delete v[name];
        if (!Object.keys(v).length) v = undefined;
      }
      try { if (JSON.stringify(config.inspect(k)?.globalValue) !== JSON.stringify(v)) await config.update(k, v, vscode.ConfigurationTarget.Global); was[k] = value; } catch { /* another window writes just now: the next look tries again */ }
    }
    await context.globalState.update(KEY, was);
  }
  let last = Promise.resolve(), said = null;
  const then = (f) => (last = last.then(f).catch(() => {}));
  const picked = vscode.workspace.onDidChangeConfiguration?.((e) => said && THEME.some((k) => e.affectsConfiguration(k)) && then(() => look(said)));
  if (picked) context.subscriptions?.push(picked);
  return { messages: { look: (a) => { said = a; return then(() => look(a)); } } };
};
