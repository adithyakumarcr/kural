// What a stand-in says when it takes part in a conversation (../group.js): the lines of the file "talk-<name>" in its folder, one for each turn, in the words of
// fake-claude.js ("say Hello;;…", "crash"). Without the file, or when they are used up: "<name> says <n>".
const fs = require("fs"), path = require("path");
module.exports = (dir, last) => {
  const name = /^It is your turn, (.+)\.$/.exec(last)?.[1]; if (!name) return last; const at = path.join(dir, `talk-${name}`), count = `${at}.n`, n = (() => { try { return +fs.readFileSync(count, "utf8"); } catch { return 0; } })() + 1; fs.writeFileSync(count, String(n));
  let l = []; try { l = fs.readFileSync(at, "utf8").split("\n").filter(Boolean); } catch { /* it just talks */ } return l[n - 1] || `say ${name} says ${n}`;
};
