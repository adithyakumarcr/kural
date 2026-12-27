// "Do you trust the authors?": his answer for each folder, by its real path, in Kural's own data. The same folder in another
// project is not asked again. Without a "yes" nothing of a folder may run.
const path = require("path"), { real } = require("./paths"), files = require("../core/files");

module.exports = (ctx) => {
  const file = path.join(ctx.data, "trust.json"), known = files.readJson(file) || {}, once = files.breath(), at = (dir) => once(dir, () => real(dir));      // asked before every git program and every tool
  return {
    of: (dir) => (["yes", "no"].includes(known[at(dir)]) ? known[at(dir)] : ""),
    set(dirs, yes) { for (const d of dirs) known[real(d)] = yes ? "yes" : "no"; files.writeJson(file, known); },
  };
};
