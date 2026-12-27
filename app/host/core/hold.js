// A test copy of Kural (scripts/app/dev.sh, start-check.js, dev.js) runs with the home folder and the accounts of whoever tests. KURAL_TEST_COPY holds back what would
// change them: no installer, no download of a program or a model, no signing in or out. Only a stand-in may do that. It can only take away: no value of it
// allows anything, and in a normal copy it isn't there.
const fs = require("fs"), real = (f) => { try { return fs.realpathSync(f); } catch { return f || ""; } };
/** given: the stand-in, if there is one. his: the program that is really his: naming that one makes it no stand-in. */
const held = (given, his) => !!process.env.KURAL_TEST_COPY && (!given || real(given) === real(his));
module.exports = { held, HELD: "This is a test copy of Kural: it installs nothing and signs in nowhere." };
