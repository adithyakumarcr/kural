// Containers that need one yes in a chat, not one at every start: databases, caches and a web server from their plain image, and nothing of his own in them that
// could send something (7D1). Everything here must be understood: one word that this file doesn't know, and the container asks each time. Not eclipse-mosquitto: it
// talks to machines.
const fs = require("fs"), path = require("path"), F = require("./scripts"), { expand, follow } = require("./paths"), { where, urls, ips } = require("./hosts");
const IMAGE = /^(?:docker\.io\/)?(?:library\/)?(?:postgres|mysql|mariadb|mongo|redis|memcached|rabbitmq|nginx)(?::[\w.-]+)?(?:@sha256:[\da-f]+)?$/, DATA = /^\/(?:var\/lib\/(?:postgresql|mysql|rabbitmq|mongodb)(?:\/[\w./-]*)?|data(?:\/db|\/configdb)?|usr\/share\/nginx\/html)\/?$/;
const KEYS = /^(image|container_name|hostname|restart|ports|expose|environment|volumes|depends_on|networks|profiles|healthcheck|user|platform|init|tty|stdin_open|read_only|tmpfs|shm_size|mem_limit|cpus|stop_grace_period|labels|cap_drop)$/;
const HOSTS = /(?:^|[_\W])(?:host(?:name)?|ip|addr(?:ess)?|ur[li]|endpoint|server|broker|target|robot|plc|controller|upstream|\w+_pass|mirror|peer|node)s?\d*["']?\s*[:=\s]\s*["']?([a-z][\w-]*(?:\.[\w-]+)*)(?=[:\s;,"'/]|$)/gim;
// What makes a database or a server call somebody, or start a program.
const CALLS = /\bprogram\b|dblink|_fdw\b|\bextension\b|federat|shovel|replica|slaveof|\bmaster|\bsubscription\b|\bpublication\b|loadmodule|load_module|\bplugin|\bcluster|\bexec\b|\\!|\\copy|\bplpython|\bplperl|\blanguage\b|\binclude|\bresolver\b|\bldap|\bradius|\bjs_|_by_lua|archive_command|restore_command|shared_preload|syslog|\bsend_|\bhttp_post/i;
/** Nothing in this text leads to a machine. next: the names of the services beside it. */
const mute = (t, next) => ![...urls(t), ...ips(t)].some((h) => (where(h, true) !== "here" || (/^[a-z][\w-]*$/i.test(h) && where(h) === "near" && !next.has(h.toLowerCase()))) && h !== "0.0.0.0") && !/[$`]\{?\w+[^\n]*:\/\/|:\/\/[^/\s]*[$`{]/.test(t);
const named = (t, next) => [...t.matchAll(HOSTS)].every((m) => /^(true|false|on|off|yes|no|none|null|trust|md5|localhost|scram.*|name|_|default.*)$/i.test(m[1]) || next.has(m[1].toLowerCase()) || where(m[1]) === "here");
const env = (k, v, next) => /^\w+$/.test(k) && typeof v === "string" && !/[$`]/.test(v) && mute(v, next) && named(`${k}=${v}`, next) && !CALLS.test(k) && !/^(LD_|.*(ARGS|OPTS|OPTIONS)$)/.test(k);
/** What is mounted: a volume of docker, a folder with data, a config or .sql file in which nothing calls anybody. */
function mount(src, dst, at, next) {
  if (!dst || !/^\//.test(dst) || /[$`*]/.test(src + dst)) return false; if (!src || /^[\w][\w.-]*$/.test(src)) return true; if (!/^[.~/]/.test(src)) return false; const f = follow(at, expand(src)); let s = null; try { s = fs.statSync(f); } catch { return DATA.test(dst) && !/\.sock$/.test(f); /* (Docker on a Mac gives its own, also where the Mac shows none) */ }
  if (s.isDirectory()) return DATA.test(dst); if (!s.isFile() || !/\.(sql|conf|cnf|ini)$/.test(f) || !/\.(sql|conf|cnf|ini)$/.test(dst) || s.size > 1 << 20) return false; const t = F.text(f); return typeof t === "string" && (t !== "" || !s.size) && !CALLS.test(t) && mute(t, next) && named(t.replace(/^\s*(#|--|;).*$/gm, "").replace(/\blisten\s+[^;]*;|\bserver_name\s+[^;]*;/g, ""), next);
}
/** docker run. opts: its options, image: the last word. */
function run(opts, image, at) {
  if (!IMAGE.test(image)) return false; const none = new Set();
  for (let i = 0; i < opts.length; i++) { let [, k, v] = /^(--[\w-]+)=([^]*)$/.exec(opts[i]) || [0, opts[i]]; if (/^(-[dit]+|--rm|--detach|--interactive|--tty|--init)$/.test(k) && v === undefined) continue; const m = /^(-[epv])(.+)$/.exec(k); if (m) [, k, v] = m; if (v === undefined) v = opts[++i]; if (v === undefined) return false;
    if (/^(-p|--publish|--name|--restart|--shm-size|--memory|-m|--cpus|--platform|--hostname|-h|--pull)$/.test(k)) continue; if (/^--net(work)?$/.test(k)) { if (!/^[\w][\w.-]*$/.test(v) || v === "host") return false; continue; } if (/^(-e|--env)$/.test(k)) { const e = /^(\w+)=([^]*)$/.exec(v); if (!e || !env(e[1], e[2], none)) return false; continue; }
    if (/^(-v|--volume)$/.test(k)) { const l = v.split(":"); if (l.length > 3 || !(l.length === 1 ? mount("", l[0], at, none) : mount(l[0], l[1], at, none))) return false; continue; } return false; }
  return true;
}
/** The variables of compose, from his environment first. "$?": nobody knows it. */
const put = (t, vars, dir = ".") => t.replace(/\$\$/g, "\0").replace(/\$(?:\{(\w+)(?::?([-?+])([^}]*))?\}|(\w+))/g, (m, a, op, or, b) => { const k = a || b; if (k === "PWD") return dir; return [process.env[k], vars.get(k)?.[0], op === "-" ? or : undefined].find((x) => x !== undefined && (x !== "" || !op)) ?? "$?"; }).replace(/\0/g, "$");
/** The part of YAML that such files need. It throws at everything else. */
function yaml(t) {
  const no = () => { throw new Error("not plain"); }, L = []; for (const r of t.split(/\r?\n/)) { if (!r.trim() || (!L.length && r.trim() === "---")) continue; const m = /^( *)(\S.*?)\s*$/.exec(r); if (!m) no(); L.push([m[1].length, m[2]]); } let i = 0;
  const value = (s) => { s = s.trim(); if (/^["']/.test(s)) { const x = s.slice(1, -1); return s.length > 1 && s.at(-1) === s[0] && !x.includes(s[0]) && !x.includes("\\") ? x : no(); } if (s[0] === "[") { const x = s.slice(1, -1); if (s.at(-1) !== "]" || /[[\]{}&*]/.test(x)) no(); return (x.match(/"[^"]*"|'[^']*'|[^,"'\s][^,"']*/g) || []).map(value); } return /^[{&*!|>%@`?]|: |[{}]/.test(s) ? no() : s; };
  const block = (n) => {
    if (/^-(\s|$)/.test(L[i][1])) { const l = []; while (i < L.length && L[i][0] === n && /^-(\s|$)/.test(L[i][1])) { const m = /^-(\s*)(.*)$/.exec(L[i][1]); if (!m[2]) no(); if (/^["']?[\w.-]+["']?\s*:(\s|$)/.test(m[2])) { const k = n + 1 + m[1].length; L[i] = [k, m[2]]; l.push(block(k)); } else { l.push(value(m[2])); i++; } } if (i < L.length && L[i][0] > n) no(); return l; }
    const o = Object.create(null); while (i < L.length && L[i][0] === n && !/^-(\s|$)/.test(L[i][1])) { const m = /^(["']?)([\w./-]+)\1\s*:(?:\s+(.*))?$/.exec(L[i][1]); if (!m || m[2] in o) no(); i++; o[m[2]] = m[3] ? value(m[3]) : i < L.length && (L[i][0] > n || (L[i][0] === n && /^-(\s|$)/.test(L[i][1]))) ? block(L[i][0]) : ""; } if (i < L.length && L[i][0] > n) no(); return o;
  };
  if (!L.length) no(); const o = block(L[0][0]); return i === L.length ? o : no();
}
const map = (x) => x && typeof x === "object" && !Array.isArray(x);
/** docker compose up: every service in every one of these files. */
function compose(files) {
  try {
    if (!files.length) return false; const all = files.map((f) => { const t = F.text(f); if (!t) throw new Error("no file"); const dir = path.dirname(files[0]), vars = new Map([...(F.text(path.join(dir, ".env")) || "").matchAll(/^\s*(?:export\s+)?(\w+)\s*=\s*["']?([^"'\n#]*)/gm)].map((m) => [m[1], [m[2].trim()]])), s = put(t.replace(/^\s*#.*$|\s#.*$/gm, ""), vars); if (/\$/.test(s)) throw new Error("open"); return { o: yaml(s), dir }; }), next = new Set(all.flatMap(({ o }) => (map(o.services) ? Object.keys(o.services) : [])).map((x) => x.toLowerCase())); if (!next.size) return false;
    return all.every(({ o, dir }) => Object.keys(o).every((k) => /^(version|name|services|volumes|networks)$/.test(k)) && map(o.services) && Object.values(o.services).every((s) => service(s, dir, next)) && [o.volumes, o.networks].every((x) => !x || (map(x) && Object.values(x).every((v) => v === "" || (map(v) && Object.entries(v).every(([k, y]) => /^(name|external)$/.test(k) || (k === "driver" && /^(local|bridge)$/.test(y))))))));
  } catch { return false; }
}
function service(s, dir, next) {
  if (!map(s) || !Object.keys(s).every((k) => KEYS.test(k)) || typeof s.image !== "string" || !IMAGE.test(s.image)) return false; const l = (x) => (x === undefined || x === "" ? [] : Array.isArray(x) ? x : null);
  const e = s.environment, vars = !e ? [] : map(e) ? Object.entries(e) : Array.isArray(e) ? e.map((x) => { const m = /^(\w+)=([^]*)$/.exec(x); return m ? [m[1], m[2]] : [x, null]; }) : null, vols = l(s.volumes); if (!vars || !vols || !vars.every(([k, v]) => env(k, v, next))) return false;
  if (!vols.every((v) => { if (map(v)) return Object.keys(v).every((k) => /^(type|source|target|read_only)$/.test(k)) && /^(volume|bind|tmpfs)$/.test(v.type) && mount(v.source || "", v.target, dir, next); const m = String(v).split(":"); return m.length === 1 ? mount("", m[0], dir, next) : m.length <= 3 && mount(m[0], m[1], dir, next); })) return false;
  if (s.networks && !(Array.isArray(s.networks) || (map(s.networks) && Object.values(s.networks).every((x) => x === "")))) return false; const h = s.healthcheck; if (!h) return true; if (!map(h) || !Object.keys(h).every((k) => /^(test|interval|timeout|retries|start_period|start_interval|disable)$/.test(k))) return false;
  const t = (Array.isArray(h.test) ? h.test : [h.test || ""]).filter((x) => !/^(CMD|CMD-SHELL|NONE)$/.test(x)).join(" "); return /^(pg_isready|redis-cli|mysqladmin|mariadb-admin|healthcheck\.sh|rabbitmq-diagnostics)?(\s+[\w=./@"'-]+)*(\s*\|\|\s*exit 1)?$/.test(t) && !/\s(-h|--host)[=\s]*(?!localhost|127\.)\S/.test(t) && mute(t, next);
}
module.exports = { run, compose, put };
