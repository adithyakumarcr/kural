// Windows shows a notification only for a program whose id stands in its shortcut in the Start menu, and the setup can't write it there.
const fs = require("fs"), path = require("path");
/** Puts the id (product.json's win32AppUserModelId, which VS Code gives the process) into Kural's own shortcut, once. Another program's is left alone. */
module.exports = function shortcut({ shell, packed, app, exe = process.execPath, appdata = process.env.APPDATA, platform = process.platform, log = () => {} }) {
  if (platform !== "win32" || !packed || !appdata) return false;
  try {
    const id = JSON.parse(fs.readFileSync(path.join(app, "../../product.json"), "utf8")).win32AppUserModelId, lnk = path.join(appdata, "Microsoft/Windows/Start Menu/Programs/Kural.lnk");
    if (!id || !fs.existsSync(lnk)) return false; const now = shell.readShortcutLink(lnk);
    if (now.appUserModelId === id || now.target.toLowerCase() !== exe.toLowerCase()) return false;
    const ok = shell.writeShortcutLink(lnk, "update", { target: exe, appUserModelId: id }); if (!ok) log("notify: the Start menu's shortcut couldn't be changed, so Windows may not show notifications"); return ok;
  } catch (e) { log(`notify: the Start menu's shortcut: ${e.message}`); return false; }
};
