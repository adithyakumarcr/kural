// Does the text of a Python, Node, Perl … program reach another computer? It counts when the program starts others or opens connections:
// "ssh" in a label, a pattern or a test's name does neither. What it starts by a plain name, the guard sees; the connections it doesn't.
const { FARS, where, urls, ips, DEV, OPEN } = require("./hosts");
const LIBS = new Set("paramiko fabric asyncssh serial serial_asyncio pymodbus minimalmodbus umodbus pymodbustcp ur_rtde rtde rtde_control rtde_receive rtde_io dashboard_client urx rclpy rospy roslibpy opcua asyncua snap7 pycomm3 cpppo pylogix can canopen cantools pyads pysoem telnetlib ftplib netmiko napalm frankx franky fanucpy robodk robolink pymycobot xarm dobot kortex_api paho aiomqtt gpiozero smbus smbus2 spidev pylibmodbus ssh2 node-ssh simple-ssh serialport modbus-serial jsmodbus node-opcua node-opcua-client nodes7 ads-client mqtt roslib rclnodejs socketcan ethernet-ip onoff net/ssh net/scp net-ssh rubyserial".split(" "));
const OPENS = /\.(?:connect|connect_ex|sendto)\s{0,20}\(|\b(?:create_connection|open_connection|create_datagram_endpoint)\s{0,20}\(|\bnet\s{0,20}\.\s{0,20}(?:connect|createConnection)\s{0,20}\(|\b(?:TCPSocket|UDPSocket|IO::Socket\S*)\b|\bp?fsockopen\s{0,20}\(|\b(?:Deno|Bun)\s{0,20}\.\s{0,20}connect\w*\s{0,20}\(|\bcreateSocket\s{0,20}\(|\bnet\.Dial\w*\s{0,20}\(|\bTcpStream::connect\w*\s{0,20}\(|\bnew\s+Socket\s{0,20}\(|(?<![\w.])connect\s{0,20}\(\s{0,20}\w+\s{0,20},\s{0,20}\(/g, SOCK = /\b(?:socket|asyncio)\b|["'`](?:node:)?(?:net|dgram)["'`]|TCPSocket|UDPSocket|IO::Socket|fsockopen|(?:Deno|Bun)\s{0,20}\.\s{0,20}connect|net\.Dial|TcpStream|java\.net|sys\/socket\.h/;
const LISTED = FARS.filter((n) => n.length > 2).join("|"), PROG = `(?:[^"'\`\\s]{0,200}/)?(${LISTED})`;
/** It starts programs. */
const RUNS = /\bsubprocess\b|\bos\s?\.\s?(?:system|popen|exec\w|spawn\w|posix_spawn)|\bpty\b|child_process|\b(?:execa|shelljs|zx|pexpect|plumbum|Popen|shell_exec|proc_open|passthru|ProcessBuilder|getRuntime)\b|\bos\/exec\b|\bexec\.Command|\bCommand::new|\b(?:Deno|Bun)\s?\.\s?(?:run|Command|spawn|\$)|\bdo (?:shell )?script\b|\bwrite text\b|(?<![.\w])(?:system|popen|exec\w{0,8}|spawn\w{0,8}|qx|sh)\s{0,4}[("'\[{`]|%x\W|\$`/;
const QUOTED = new RegExp([
  `\\b(?:run|Popen|call|check_call|check_output|system|popen|spawn|spawnSync|exec\\w{0,12}|execa|getoutput|create_subprocess_\\w{1,8}|Command|new|script|write text)\\s?\\(?\\s{0,20}\\[?\\s{0,20}[fr]?["'\`]${PROG}(?=["'\`\\s])`, `\\$\`\\s?${PROG}\\s`,
  `\\[\\s{0,20}["'\`]${PROG}["'\`]\\s?,`, `=\\s{0,4}f?["'\`]${PROG}(?=\\s\\S)`, `["'\`](?:/[\\w.-]{1,60}){1,8}/(${LISTED})(?=["'\`\\s])`, `(?:\\bqx|%x)\\s?[\\W_]\\s?${PROG}\\b`].join("|"));
const TICKS = new RegExp(`\`\\s?${PROG}\\s`), SPAWN = new RegExp(`\\b(?:spawn|exec|system)\\s{1,8}(?:-\\w{1,20}\\s{1,8}){0,4}["{]?(?:[^\\s"']{0,200}/)?(${LISTED})(?=["\\s])`), PIPE = new RegExp(`\\|\\s{0,4}"${PROG}\\s|"${PROG}\\s[^"\\n]{0,300}"\\s{0,4}\\|`);
/** Something in it can open a connection to an address. */
const WEB = /\b(?:sockets?|asyncio|requests|urllib\d?|urlopen|http\.client|httplib2?|httpx|aiohttp|pycurl|axios|undici|superagent|XMLHttpRequest|WebSocket|websockets?|curl_init|file_get_contents|fsockopen|LWP|HTTP::\w|Net::HTTP|open-uri|grpc|net\/http|reqwest|ureq|hyper)\b|\b(?:fetch|got|ky|needle|connect|createConnection|create_connection)\s?\(|["'`](?:node:)?(?:https?|http2|net|dgram|tls|ws)["'`]/;
const SERIAL_IN = /["'`](?:\/dev\/(?:tty(?:\.[a-zA-Z]|(?:USB|ACM|AMA|THS)\d)|cu\.|rfcomm|can\d)|(?:[\\/]{2,4}\.[\\/]{1,2})?COM\d{1,3}["'`])/;
const loaded = (t) => [...[...t.matchAll(/(?:require\s?\(|from\s{0,8}|import\s{0,8}\(?|import_module\s?\(|__import__\s?\()\s{0,8}["'`]([^"'`\n]{1,200})["'`]/g)].map((m) => m[1]), ...[...t.matchAll(/(?:^|[;\n])[ \t]{0,80}(?:from[ \t]{1,8}([\w.]{1,200})[ \t]{1,8}import\b|import[ \t]{1,8}([^\n;#"'`]{1,400}))/g)].flatMap((m) => (m[1] ? [m[1]] : m[2].split(",").map((x) => x.trim().split(/\s+/)[0])))];
/** It gives the programs it starts a PATH of its own, with the system's folders before the guard's: then the guard sees none of them (tester 2D13).
 *  Only a PATH that is written out. One from a variable, or a folder in front of the old PATH, is ordinary work. */
const PATHS = /\bPATH["'\]}]{0,3}\s{0,4}(?:=>|=(?!=)|:|,)\s{0,4}[fr]?(["'`])([^"'`\n]{1,500})\1?/g, ownPath = (t) => [...t.matchAll(PATHS)].some((m) => { for (const d of m[2].split(":")) { if (/[${]/.test(d)) return false; if (/^\/(usr\/)?s?bin\/?$/.test(d)) return true; } return false; });
/** A host that stands in the code itself. A bare name in a file is mostly another container. */
const nearIn = (h, by) => !OPEN(h) && where(h) === "near" && (!!by || /\.(local|lan|invalid)$/i.test(h) || /^[\d.]+$/.test(h));
/** The reason, or "". by: the program that runs it, when it stands in the command itself ("" for a file). own: Python and JavaScript, whose connections
 *  net.js follows from the library to the address: there a word or an address in a text says nothing. */
function code(t, by = "", own = false) {
  const say = (x) => `It works on another computer (${x}).`, near = (h) => nearIn(h, by);
  const hit = RUNS.test(t) ? QUOTED.exec(t) : /^(perl|ruby|php)/.test(by) ? TICKS.exec(t) : /^(expect|tclsh)$/.test(by) ? SPAWN.exec(t) : /awk$/.test(by) ? PIPE.exec(t) : null; if (hit) return say(hit.slice(1).find(Boolean));
  if (!own && WEB.test(t) && [...ips(t), ...urls(t)].some(near)) return say(by || "network"); if (/\bwebbrowser\b/.test(t) && [...ips(t), ...urls(t)].some(near)) return say("a browser"); const lib = !own && loaded(t).find((x) => LIBS.has(x) || LIBS.has(x.split(".")[0].toLowerCase()) || LIBS.has(x.split("/")[0])); if (lib) return say(lib); if (SERIAL_IN.test(t)) return "It uses a device.";
  if (RUNS.test(t) && /["'`]\/(?:usr\/)?(?:local\/)?s?bin\/\w{0,40}["'`]\s?[+%]/.test(t)) return "Kural can’t read which program it runs."; if (RUNS.test(t) && ownPath(t)) return "It sets its own PATH, so Kural can’t see which programs it starts."; for (const m of t.matchAll(DEV)) if (where(m[1]) !== "here") return say("/dev/tcp");
  if (!own && SOCK.test(t)) for (const m of t.matchAll(OPENS)) if (!/^[^;\n]{0,80}?(["'`](?:localhost|127\.[\d.]+|::1|[^"'`]{0,100}\.sock)["'`]|AF_UNIX|gethostname)/.test(t.slice(m.index + m[0].length - 1, m.index + 120))) return say("network");
  return "";
}
module.exports = { code, nearIn, RUNS, LISTED };
