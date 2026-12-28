// Code always follows Kural's own theme. The bridge writes it into VS Code's settings, but only once it runs: a workbench that starts
// after a change would show the old theme until then. So the frame writes it before it starts one.
const fs = require("fs"), path = require("path");

/** The text of settings.json with Kural's theme, also in place of another one, or null when nothing is to be done. system: the computer is dark. */
function dress(text, dark, system) {
  const name = `"Kural ${dark ? "Dark" : "Light"}"`; if (!text.trim()) return `{\n    "workbench.colorTheme": ${name}\n}\n`;
  let out = text.replace(/("workbench\.colorTheme"\s*:\s*)"(?:[^"\\\n]|\\.)*"/, `$1${name}`);
  if (!/"workbench\.colorTheme"\s*:/.test(out)) { if (!/^\s*\{/.test(out)) return null; out = out.replace(/^\s*\{(\s*\})?/, (_, end) => `{\n    "workbench.colorTheme": ${name}${end ? "\n}" : ","}`); }
  if (dark !== system) out = out.replace(/("window\.autoDetectColorScheme"\s*:\s*)true/, "$1false");                    // he no longer follows the computer
  return out === text ? null : out;
}
// (a settings file can be a link into his dotfiles)
function write(file, text) { fs.mkdirSync(path.dirname(file), { recursive: true }); const to = fs.existsSync(file) ? fs.realpathSync(file) : file; fs.writeFileSync(to + ".kural", text); fs.renameSync(to + ".kural", to); }
/** -> true: the workbench will wear one of Kural's two themes */
function prepare(file, dark, system) {
  let text = ""; try { text = fs.readFileSync(file, "utf8"); } catch (e) { if (e.code !== "ENOENT") return false; }
  const out = dress(text, dark, system);
  if (out !== null) write(file, out);
  return /"workbench\.colorTheme"\s*:\s*"Kural (Dark|Light)"/.test(out ?? text);
}
/** VS Code draws the areas of its last window while it starts, in the colours from then, and begins its work in them. If they are the other
 *  brightness, it is shown only when it wears the right one, without those areas; the page says there that the editor starts. ready(): since when it is ready (0: not yet);
 *  ms after that it is shown in any case. */
/** Is this it: the areas of the last window in the right brightness, or a workbench with Kural's own theme on. Before the bridge's themes are read, at the very first start, it
 *  wears VS Code's bare "vs-dark" for a moment: grey, with a bright blue bar at the foot, which then fades into Kural's (open waits for that, too). */
const wears = (splash, cls, dark) => /(^|\s)vs-dark(\s|$)/.test(cls) === !!dark && (splash || /(^|\s)kural-/.test(cls));
async function open(wc, dark, show, ready, ms = 1500) {
  for (let i = 0; !wc.isDestroyed(); i++) {
    const what = i < 12 ? "#monaco-parts-splash,.monaco-workbench" : ".monaco-workbench", look = `(()=>{const e=document.querySelector("${what}"),s=document.getElementById("monaco-parts-splash");if(!e||!(${wears})(e===s,e.className,${!!dark}))return false;const f=e!==s&&e.querySelector(".part.statusbar");if(f&&f.style.backgroundColor&&getComputedStyle(f).backgroundColor!==f.style.backgroundColor)return false;if(s&&e!==s)s.style.display="none";return true})()`;
    if (await Promise.race([wc.executeJavaScript(look).catch(() => false), new Promise((r) => setTimeout(r, 200, false))])) return show();
    const at = ready(); if (at && Date.now() - at > ms) return show(); await new Promise((r) => setTimeout(r, 30));
  }
}
/** VS Code keeps its own idea of the zoom (menus, hovers and every new workbench go by it): window.zoomLevel is Kural's level. -> the new text, or null */
function zoomed(text, level) {
  const has = /("window\.zoomLevel"\s*:\s*)-?[\d.]+/; let out;
  if (has.test(text)) out = text.replace(has, `$1${level}`);
  else if (!level) return null;
  else if (!text.trim()) out = `{\n    "window.zoomLevel": ${level}\n}\n`;
  else if (/^\s*\{/.test(text)) out = text.replace(/^\s*\{(\s*\})?/, (_, end) => `{\n    "window.zoomLevel": ${level}${end ? "\n}" : ","}`);
  else return null;
  return out === text ? null : out;
}
function zoom(file, level) {
  let text = ""; try { text = fs.readFileSync(file, "utf8"); } catch (e) { if (e.code !== "ENOENT") return; }
  const out = zoomed(text, level); if (out !== null) write(file, out);
}
module.exports = { dress, prepare, wears, open, zoomed, zoom };
