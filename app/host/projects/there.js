// Is a folder there? On a network disk whose connection dropped, a call for it may not come back for minutes, so it is asked
// without stopping the host, with a time limit, and never a second time while the first question is still open (each one
// holds one of Node's four file threads).
const fs = require("fs");

module.exports = (stat = fs.promises.stat, ms = 3000) => {
  const open = new Map();
  /** The entry's stats, or null when it is not there or does not answer. */
  return async (file) => {
    let p = open.get(file);
    if (!p) { p = stat(file).catch(() => null).finally(() => open.delete(file)); open.set(file, p); }
    let t; const late = new Promise((r) => { t = setTimeout(r, ms, null); });
    try { return await Promise.race([p, late]); } finally { clearTimeout(t); }
  };
};
