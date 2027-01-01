// What Kural recognises as a machine by its name, for Auto (Adithya, 1 Jan 2027: nothing that stays on this computer asks). far.js, aims.js and ../barrier.js use the same words.
const { where, urls, ips, SERIAL, OPEN } = require("./hosts"), base = (t) => String(t).replace(/[\\/]+$/, "").split(/[\\/]/).pop();
/** A robot or a controller. (No short or everyday words: "can", "machine", "serial", "torch", "weld" are none.) */
const ROBOT = /robot(?!s\.txt)|cobot|gripper|modbus|opc-?ua|profinet|ethercat|weld-?(?:cell|robot|controller)|(?<![a-z])(?:plc|kuka|fanuc|yaskawa|staubli|codesys|twincat|rapid|abb|beckhoff|siemens|estun|scada|cnc|welder|ur(?:3|5|7|8|10|12|15|16|18|20|30)e?)(?![a-z])/i;
/** What only plays one, and what belongs to a project that is called robot: its database, its web page. */
const SIM = /(?:^|[-_./@])(?:sim|simulators?|simulation|mock|fake|stub|dummy|emulator|emu|test|demo|none|virtual|ursim|softplc)(?=[-_.:/\d]|$)|[-_](?:db|database|postgres|pg|mysql|redis|mqtt|kafka|minio|api|web|ui|app|backend|frontend|server|service|worker|proxy|net|network|data|tests?)\d*$/i;
/** A setting whose value is an address, and one whose addresses are none that something goes to: its own, or the way to the internet. */
const HOSTISH = /(^|_)(HOST(NAME)?|IP|ADDR(ESS)?|UR[LI]|ENDPOINT|SERVER|BROKER|TARGET|ROBOT|PLC|CONTROLLER)(_?\d+)?$/i, LISTS = /PROXY|CORS|ALLOWED|TRUSTED|VIRTUAL_HOST|PUBLIC|VERSION|EMAIL|FROM$|ORIGIN|SERVER_NAME|DOMAIN|KC_HOSTNAME|APP_URL|BASE_URL|SITE_URL|NEXTAUTH|REDIRECT|CALLBACK|ISSUER|SMTP|MAIL|^(HOST|LAN|MY|LOCAL)_IP$|ADVERTIS|LISTEN|BIND|EXTERNAL/i, STORE = /^(DB|DATABASE|REDIS|S3|POSTGRES|PG|MYSQL|MARIADB|MONGO|KAFKA|ELASTIC)/i;
const FILE = /\.(?:ya?ml|json|toml|txt|csv|xml|urdf|xacro|py|[cm]?[jt]sx?|md|log|db|sql|ini|cfg|conf|stl|step|dae|go|rs|c|cc|cpp|h|so|bag|mcap|png|jpe?g|sh|jar|launch|test)$/i;
/** The serial ports in one word: --port=/dev/ttyUSB0, /dev/ttyUSB0:/dev/ttyUSB0, type=bind,src=/dev/ttyUSB0. */
const devices = (t) => String(t).slice(0, 8000).replace(/^-[A-Za-z](?=\/dev\/|COM\d)/i, "").split(/[:,=]/).filter((x) => SERIAL.test(x));
const LOCALS = /(?<![\w./\\-])[\w-]{1,80}(?:\.[\w-]{1,80}){0,6}\.(?:local|lan|internal|invalid|home|corp)(?![\w.-])/gi, IP6 = /(?<![\w:.])(?:fe[89ab]|f[cd])[\da-f]{0,2}:[\da-f:]{2,40}(?![\w.])/gi;
/** The addresses of another computer in a text. box: seen from a container, where a bare name is the one next to it. */
const nears = (t, box) => { const x = String(t).replace(/(?<![\d.])\d{1,3}(?:\.\d{1,3}){3}\/(?:[89]|[12]\d|30)(?!\d)/g, ""); return [...new Set([...urls(x), ...ips(x), ...[...x.matchAll(LOCALS), ...x.matchAll(IP6)].map((m) => m[0])])].filter((h) => h && !OPEN(h) && /^[\w.:%[\]-]+$/.test(h) && where(h, box) === "near"); };
const robot = (t) => ROBOT.test(t) && !SIM.test(t);
/** The parts of a word that may be a name. A path and a file's name are none: a project may be called robot. */
const parts = (t) => (t.includes("://") ? urls(t) : t.slice(0, 8000).split(/[\s=:,@;()'"]+/)).filter((x) => x && !/[\\/]/.test(x) && !FILE.test(x));
/** Is this computer in these words? */
const here = (t) => [...urls(t), ...ips(t)].some((h) => where(h) === "here") || /(?<![\w.-])localhost(?![\w.-])/i.test(t), ASKS = /^(-V|-v|--version|version|--help|-h|help)$/, PLAYS = /^--?(sim|simulate|simulation|mock|fake|dry-run|dryrun)$/;
// An option whose value is a name of something else, and one whose value is a host.
const LABEL = /^(--?(name|filter|workflow|package|project|label|namespace|db|database|topic|user|app|tag|image|model|test|run|group|class|type|kind|title|message|branch|log|user-data-dir|profile)|-k|-n|-m|-p|-l|-t)(=|$)/i, TO = /^--?(h|host(name)?|ip|addr(ess)?|robot|robot[-_]?(ip|host|addr(ess)?)|target|ur[li]|server|broker|plc|endpoint|upstream|connect)(=|$)/i, NOT = /^(\d*|true|false|on|off|yes|no)$/i;
/** Do these words name another computer, a device or a robot? p: the program, l: [words], said: [[NAME, value]] that it gets. */
function named(p, l, said = []) {
  const given = said.filter(([k, v]) => v && !LISTS.test(k) && !here(v)); if ([...l, ...given.map(([, v]) => v)].some((t) => devices(t).length || nears(t).length)) return true;
  if (l.some((t) => PLAYS.test(t)) || (l.length && l.every((t) => ASKS.test(t))) || SIM.test(base(p).replace(/\.exe$/i, "")) || /(?:^|[._-])test$/.test(base(p))) return false; if (given.some(([k, v]) => HOSTISH.test(k) && !STORE.test(k) && (ROBOT.test(k) || ROBOT.test(v)) && !SIM.test(v))) return true;
  // (this computer as the address: then the robot's name of the program and of that option means something here)
  const mine = l.map(here); if (!mine.some(Boolean) && robot(base(p).replace(/\.exe$/i, ""))) return true;
  return l.some((t, i) => { if (mine[i] || LABEL.test(t) || (i && LABEL.test(l[i - 1]) && !l[i - 1].includes("="))) return false; if (/^-/.test(t) && !t.includes("=")) { const n = l[i + 1]; return robot(t) && !!n && !mine[i + 1] && !/^-/.test(n) && !NOT.test(n) && parts(n).some((x) => !SIM.test(x)); } if (/^--?[\w-]+=/.test(t)) { const v = t.slice(t.indexOf("=") + 1); return parts(v).some(robot) || (robot(t.split("=")[0]) && !NOT.test(v) && parts(v).some((x) => !SIM.test(x))); } return parts(t).some(robot); });
}
/** A robot's name where a host stands: behind --host, as user@name or name:502, or as the only word of a program. */
const aimed = (l, only) => { const mine = l.map(here), free = l.filter((t, i) => !/^-/.test(t) && !(i && /^-/.test(l[i - 1]) && !l[i - 1].includes("="))); return [...l.flatMap((t, i) => (mine[i] ? [] : TO.test(t) ? parts(t.includes("=") ? t.slice(t.indexOf("=") + 1) : mine[i + 1] ? "" : l[i + 1] || "") : /^[\w.-]+@[\w.-]+/.test(t) ? parts(t.replace(/^[^@]*@/, "")) : /^[\w.-]+:\d+$/.test(t) || t.includes("://") ? parts(t) : [])), ...(only && free.length === 1 && !mine.some(Boolean) ? parts(free[0]) : [])].filter(robot); };
module.exports = { ROBOT, SIM, HOSTISH, LISTS, STORE, devices, nears, robot, parts, here, aimed, named };
