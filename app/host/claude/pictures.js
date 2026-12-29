// Pictures in the chat. The page never gets a path or a web address into an <img>: it asks here and gets a data: address, and only
// for a real picture (by its first bytes) of the project, of the chat's own folder or one he attached. Secret files stay closed.
const fs = require("fs"), path = require("path"), os = require("os"), net = require("net"), dns = require("dns"), http = require("http"), https = require("https");
const { within, real } = require("./policy/paths"), { secretAt } = require("./policy/plain"), { keptAt } = require("./added");
const MOST = 12e6, MIME = { png: "image/png", jpg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml" };
/** svg only by name and by its start: it is only ever drawn as an <img>, where nothing in it runs or loads. */
function kindOf(b, name = "") {
  if (b.length < 12) return ""; const a = b.toString("latin1", 0, 12);
  if (b.readUInt32BE(0) === 0x89504e47) return "png"; if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg"; if (/^GIF8[79]a/.test(a)) return "gif"; if (a.startsWith("RIFF") && a.slice(8) === "WEBP") return "webp";
  return /\.svg$/i.test(name) && /^\uFEFF?\s*(<\?xml|<!--|<!DOCTYPE svg|<svg)/i.test(b.toString("utf8", 0, 500)) && b.includes("<svg") ? "svg" : "";
}
/** One picture from the internet. The check is made on the address the connection really goes to. */
const near = () => Object.assign(new Error("near"), { near: true }), inside = new net.BlockList();
for (const [a, n] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3]]) inside.addSubnet(a, n, "ipv4");
const isFar = (ip) => (net.isIPv4(ip) ? !inside.check(ip, "ipv4") : /^[23][\da-f]{3}:/i.test(ip) && !/^(2002|64:ff9b):|^2001:0{0,4}:/i.test(ip));   // IPv6: only the public range, without tunnels to IPv4
const lookup = (name, o, done) => dns.lookup(name, { ...o, all: true }, (e, l) => (e ? done(e) : !l.length || !l.every((x) => isFar(x.address)) ? done(near()) : o.all ? done(null, l) : done(null, l[0].address, l[0].family)));
function fetchFar(address, left = 4) {
  return new Promise((ok, no) => {
    const u = new URL(address), host = u.hostname.replace(/^\[|\]$/g, ""); if (!/^https?:$/.test(u.protocol)) return no(new Error("kind")); if (net.isIP(host) && !isFar(host)) return no(near());
    const q = (u.protocol === "https:" ? https : http).get(u, { lookup, agent: false, signal: AbortSignal.timeout(20000), headers: { accept: "image/*", "user-agent": "Mozilla/5.0" } }, (r) => {
      if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location) { r.destroy(); if (!left) return no(new Error("redirects")); let to; try { to = new URL(r.headers.location, u).href; } catch (e) { return no(e); } return fetchFar(to, left - 1).then(ok, no); }
      if (r.statusCode !== 200) { r.destroy(); return no(new Error(String(r.statusCode))); }
      const l = []; let n = 0; r.on("data", (c) => { if ((n += c.length) > MOST) { r.destroy(); no(Object.assign(new Error("large"), { large: true })); } else l.push(c); }); r.on("error", no);
      r.on("end", () => { let name = ""; try { name = decodeURIComponent(u.pathname.split("/").pop()); } catch { /* a name with a % that is just a % */ } ok({ b: Buffer.concat(l), name: name || "picture" }); });
    }); q.on("error", no);
  });
}
const asData = (b, kind) => `data:${MIME[kind]};base64,${b.toString("base64")}`;

module.exports = (ctx, chat, get = (u) => fetchFar(u)) => {
  const none = (t = "") => ctx.no("gone", t);
  /** What may be shown to this chat (or, for Ask, to this project). */
  function place({ id, project }) {
    const x = id ? chat(id) : null, pr = x ? x.project : ctx.S.projects.find((p) => p.id === project); if (!pr) throw none();
    const repos = pr.repos.filter((r) => !r.missing), dirs = repos.map((r) => r.dir), chips = x ? x.c.items.flatMap((i) => i.chips || []).filter((c) => c.k !== "open") : [];
    const abs = (p) => { const [a, ...rest] = p.split("/"), r = pr.repos.find((y) => y.id === a || y.name === a); return r && rest.length ? path.join(r.dir, ...rest) : ""; };
    const own = x ? [ctx.areas.ai?.dir(id), ctx.data && path.join(ctx.data, "chats", id, "page") /* of the pages it used */, x.made, x.p?.o.tmp].filter(Boolean) : [], folder = x ? x.folder : "", given = chips.map((c) => c.path || c.data?.path).filter(Boolean).map((p) => (path.isAbsolute(p) ? p : abs(p))).filter(Boolean);
    return { abs, dirs, chips, given, made: x?.made || "", tmp: x?.p?.o.tmp || "", bases: [...dirs, folder, ...own].filter(Boolean), roots: [...dirs, folder, ...own, ...given].filter(Boolean) };
  }
  /** The file the AI meant: as written, or with %20 read as a space; whole, or from a repository or the project's folder. */
  const namesOf = (written) => { const l = [written]; try { const d = decodeURIComponent(written); if (d !== written) l.push(d); } catch { /* a % that is just a % */ } return l; };
  function find(written, at) {
    for (const n of namesOf(written)) {
      const p = n.replace(/^~(?=$|[\\/])/, os.homedir());
      for (const f of path.isAbsolute(p) ? [p] : [at.abs(p), ...(at.made && !/[\\/]/.test(p) ? [path.join(at.made, p)] : []) /* by its name alone: one it made */, ...at.bases.map((b) => path.join(b, p)), ...at.given.filter((g) => path.basename(g) === p)].filter(Boolean)) if (fs.existsSync(f)) return f;
    }
    // it was in the folder for temporary files, or in the one of the chat this one was copied from: a copy lies with this chat
    if (at.made) for (const n of namesOf(written)) if (path.isAbsolute(n)) for (const f of [keptAt(at.made, n), path.join(at.made, path.basename(n))]) if (fs.existsSync(f)) return f;
    return "";
  }
  function fromDisk(written, at) {
    const f = find(written, at);
    if (!f) {   // a picture he attached has no file of its own: it is meant by its name
      const c = at.chips.find((c) => c.k === "image" && namesOf(written).includes(c.t) && /^data:image\/(png|jpeg|gif|webp);base64,/.test(c.data)); if (c) return { url: c.data, name: c.t };
      throw none("There is no such picture.");
    }
    if (secretAt(f, at.dirs)) throw none("Kural keeps this file closed.");
    const to = real(f); if (!within(to, at.roots)) throw none("This file is outside the project.");
    let b; try { const s = fs.statSync(to); if (!s.isFile()) throw none(); if (s.size > MOST) throw none("This picture is too large to show."); b = fs.readFileSync(to); } catch (e) { if (e.why) throw e; throw none("This picture can’t be read."); }
    const kind = kindOf(b, to); if (!kind) throw none("This file is not a picture.");
    // (its temporary folder goes with its program, the answer stays)
    if (at.made && at.tmp && within(to, [at.tmp])) try { const k = keptAt(at.made, f); fs.mkdirSync(path.dirname(k), { recursive: true, mode: 0o700 }); fs.writeFileSync(k, b); } catch (e) { ctx.log?.(`pictures: ${e.message}`); }
    return { url: asData(b, kind), name: at.made && path.dirname(f) === path.join(at.made, ".shown") ? path.basename(written) : path.basename(f) };
  }
  /** Only after his click, and only from the internet: an address the AI wrote must never reach a machine in his network, not by a redirect or a name that points there either. */
  async function fromWeb(u) {
    let r; try { r = await get(u); } catch (e) { throw e.why ? e : none(e.near ? "This picture is on a device in your network. Kural only loads pictures from the internet." : e.large ? "This picture is too large to show." : "The picture could not be loaded."); }
    const kind = kindOf(r.b, r.name) || kindOf(r.b, "x.svg"); if (!kind) throw none("There is no picture at this address."); return { url: asData(r.b, kind), name: /\.\w{3,4}$/.test(r.name) ? r.name : `${r.name}.${kind}` };
  }
  return {
    "chat.picture": (a) => { const p = String(a.path || ""); if (/^https?:\/\//i.test(p)) return fromWeb(p); if (/^[a-z][a-z0-9+.-]+:/i.test(p)) throw none(); return fromDisk(p, place(a)); },
    /** A copy of a picture he sees, into a folder he chose. */
    "picture.save": ({ data, name, folder }) => {
      const m = /^data:image\/[\w+.-]+;base64,([A-Za-z0-9+/=]+)$/.exec(data), b = m && Buffer.from(m[1], "base64"), kind = b && (kindOf(b) || kindOf(b, "x.svg")); if (!kind) throw ctx.no("wrong", "This is not a picture.");
      const stem = path.basename(String(name || "picture")).replace(/\.\w{1,5}$/, "").replace(/[^\w. -]/g, "_").replace(/^\.+/, "") || "picture"; let n = 0, to; do to = path.join(folder, `${stem}${n ? ` (${n})` : ""}.${kind}`); while (fs.existsSync(to) && ++n);
      try { fs.writeFileSync(to, b, { flag: "wx" }); } catch (e) { throw ctx.no("write", `It could not be saved there (${e.code || e.message}).`); } return { path: to };
    },
  };
};
module.exports.fetchFar = fetchFar; module.exports.isFar = isFar;
