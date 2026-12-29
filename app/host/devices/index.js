// Other computers over SSH: a robot's board, a Raspberry Pi, a PC in the lab. Saved once, then a terminal on it, its desktop, and a chat that
// works there. ssh.js talks to them, bridge.js is where Claude's calls come in, desktop.js opens their screen. What may run without a question
// decides claude/policy/computer.js, never this folder.
//   ctx.areas.devices.get(id) -> {id, name, host, port, user, moves, auth, system, at} | null, .open(...) (bridge.js), .bring(list) (from Kural 1.x)
// <data>/devices.json holds them, without anything secret. auth: "key" (Kural's), "own" (a key of his own ssh), "" (needs its password once).
const path = require("path"), crypto = require("crypto"), files = require("../core/files"), { Ssh, address } = require("./ssh"), { desktop } = require("./desktop");

module.exports = (ctx) => {
  const opt = ctx.options.devices || {}, file = path.join(ctx.data, "devices.json"), ssh = new Ssh({ dir: path.join(ctx.data, "ssh"), bin: opt.bin || process.env.KURAL_TEST_SSH, config: opt.config || process.env.KURAL_TEST_SSH_CONFIG });
  const no = (t, why = "wrong") => ctx.no(why, t), now = new Map(), wait = new Map();
  let list = (files.readJson(file) || []).filter((d) => d && typeof d.id === "string" && !address(d).bad);
  const get = (id) => list.find((d) => d.id === id) || null, need = (id) => get(id) || (() => { throw no("This computer is not there any more.", "gone"); })();
  const shown = () => list.map(({ id, name, host, port, user, moves, auth, system, at }) => ({ id, name, host, port, user, moves, state: auth ? "" : "setup", t: auth ? system || "" : "It needs its password once.", at: at || 0, ...now.get(id) }));
  const show = () => ctx.set("devices", shown()), save = () => { files.writeJson(file, list); show(); };
  const put = (id, set) => { list = list.map((d) => (d.id === id ? { ...d, ...set } : d)); save(); };
  function state(id, { state: s, t }) { const d = get(id); if (!d) return; const old = now.get(id); if (s === "ok") { now.set(id, { state: "ok", t: d.system || "" }); if (old?.state !== "ok" || Date.now() - (d.at || 0) > 60000) put(id, { at: Date.now() }); return; } now.set(id, { state: s, t }); if (JSON.stringify(old) !== JSON.stringify(now.get(id))) show(); }
  const clean = (n) => String(n || "").replace(/[\x00-\x1f\x7f]+/g, " ").trim().slice(0, 40);
  const free = (name, id = "") => { if (!name) throw no("Give it a name."); if (list.some((d) => d.id !== id && d.name.toLowerCase() === name.toLowerCase())) throw no(`There is already a computer with the name ${name}.`); return name; };
  /** Who answers there now, and is it the one whose fingerprint he saw? The password goes nowhere before that. */
  async function same(dev, print, must) { const l = await ssh.look(dev); if (!l.print) throw no(l.t, l.state); if (print ? l.print !== print : must) throw print ? no("Another computer answers now: its fingerprint is not the one you saw. Kural sent nothing.", "changed") : no("Look at its fingerprint first.", "look"); return l; }
  /** The key goes there with the password, or a key that he has already is used. */
  async function enter(dev, password) { if (password) return { ...(await ssh.installKey({ ...dev, auth: "key" }, password)), auth: "key" }; const a = dev.auth === "key" ? "key" : "own", r = await ssh.test({ ...dev, auth: a }); return { ...r, auth: a, ...(!r.ok && r.state === "setup" ? { t: "None of your own SSH keys fits. Give its password: it is used once." } : {}) }; }
  async function check(id) { const d = need(id); if (!d.auth) return; now.set(id, { state: "look", t: "" }); show(); const r = ssh.seen(id) ? await ssh.test(d) : { state: "setup", t: "Look at its fingerprint again, then it works." }; if (!get(id)) return; if (r.ok) { if (r.system !== d.system) put(id, { system: r.system }); state(id, { state: "ok" }); } else state(id, r); }
  const once = (id, f) => { const p = (wait.get(id) || Promise.resolve()).catch(() => {}).then(f); wait.set(id, p); p.catch(() => {}).finally(() => wait.get(id) === p && wait.delete(id)); return p; };

  // ---------- a terminal on it, in the project's Code
  const later = new Map(); ctx.on("bridge:connected", ({ project }) => { const l = later.get(project); later.delete(project); if (l && get(l.id) /* taken out since */ && Date.now() - l.at < 120000) ctx.areas.projects.bridge.send(project, "shell", l.shell); });
  function terminal({ id, project }) {
    const d = need(id), p = ctx.S.projects.find((x) => x.id === (project || ctx.S.place.projectId) && !x.closed); if (!p) throw no("Open a project first. The terminal opens in its Code.", "project"); if (!d.auth || !ssh.seen(id)) throw no(`${d.name} needs to be set up again first: Settings, Computers.`, "setup");
    const shell = { name: d.name, file: ssh.bin, args: ssh.args(d, { tty: true }), moves: d.moves }, b = ctx.areas.projects.bridge; if (!b.send(p.id, "shell", shell)) later.set(p.id, { id, shell, at: Date.now() }); ctx.emit("code.open", { project: p.id }); return {};
  }

  const bridge = require("./bridge")(ssh, { find: (id) => { const d = get(id); return d?.auth ? d : null; }, state, log: ctx.log });
  ctx.S.devices = shown();
  const handlers = {
    "device.look": async ({ host, port, name }) => { if (name !== undefined) free(clean(name)); const a = address({ host, port }); if (a.bad) throw no(a.bad); const l = await ssh.look({ ...a, user: a.user || "" }); if (!l.print) throw no(l.t, l.state); return { print: l.print, kind: l.kind }; },
    "device.add": async ({ name, host, port, user, password, print, moves }) => {
      const a = address({ host, port, user }); if (a.bad || !a.user) throw no(a.bad || "Give the name of the user there."); const n = free(clean(name)), dev = { id: `d-${crypto.randomBytes(6).toString("hex")}`, name: n, host: a.host, port: a.port, user: a.user, moves: moves !== false }, l = await same(dev, print, !!password);
      ssh.pin(dev.id, l.lines); let r; try { r = await enter(dev, password); } catch (e) { ctx.log(`device: ${e.message}`); r = { state: "off", t: e.message }; } if (!r.ok) { ssh.forget(dev); throw no(r.t, r.state); } try { free(n); } catch (e) { ssh.forget(dev); throw e; }      // (the same button twice)
      now.set(dev.id, { state: "ok", t: r.system }); list = [...list, { ...dev, auth: r.auth, system: r.system, at: Date.now() }]; save(); ctx.log(`device: ${dev.id} added`); return { id: dev.id };
    },
    "device.set": ({ id, set }) => { need(id); const s = {}; for (const [k, v] of Object.entries(set)) { if (k === "name" && typeof v === "string") s.name = free(clean(v), id); else if (k === "moves" && typeof v === "boolean") s.moves = v; else throw no(`Kural can’t change ${k}.`); } put(id, s); return {}; },
    "device.setUp": ({ id, password, print }) => once(id, async () => {
      const d = need(id), was = ssh.seen(id), l = await same(d, print, true); if (was && was !== l.print) { state(id, { state: "changed", t: "It looks like another computer." }); throw no("It looks like another computer than before. If you installed it new, forget its identity first.", "changed"); }
      await ssh.close(d); ssh.pin(id, l.lines); const r = await enter(d, password); if (!r.ok) { if (!was) ssh.forget(d); state(id, r); throw no(r.t, r.state); } if (!get(id)) return {}; put(id, { auth: r.auth, system: r.system }); state(id, { state: "ok" }); return {};
    }),
    "device.check": ({ id }) => once(id, () => check(id)).then(() => ({})),
    "device.forget": ({ id }) => { ssh.forget(need(id)); now.set(id, { state: "setup", t: "Its identity is forgotten. Look at the new fingerprint." }); show(); return {}; },
    "device.remove": async ({ id }) => {
      const d = need(id), twin = list.some((x) => x.id !== id && x.auth === "key" && x.host === d.host && x.user === d.user && x.port === d.port); for (const c of ctx.chats.all()) if (c.device === id) ctx.areas.claude?.handlers["chat.set"]({ id: c.id, set: { device: "" } });      // first nobody works there any more
      let off = true; if (d.auth === "key" && !twin && ssh.seen(id)) off = await ssh.removeKey(d).catch(() => false); else if (d.auth === "key" && !twin) off = false; ssh.forget(d); list = list.filter((x) => x.id !== id); now.delete(id); save(); return off ? {} : { t: `Kural’s key is still on ${d.name}: it could not be reached. It is the line that ends with kural@… in ~/.ssh/authorized_keys there.` };
    },
    "device.terminal": terminal,
    "device.desktop": async ({ id }) => { const d = need(id), r = await desktop(d, opt.desktop); if (r.why) throw no(r.t, r.why); return r; },
  };
  return {
    handlers, get, ssh, open: bridge.open,
    /** From Kural 1.x: [{name, host, port, user}]. They need their password once. What is there already is left alone. -> how many are new */
    bring(l) { let n = 0; for (const x of l || []) { const a = address(x), name = clean(x.name); if (a.bad || !a.user || !name || list.some((d) => d.name.toLowerCase() === name.toLowerCase() || (d.host === a.host && d.user === a.user && d.port === a.port))) continue; list = [...list, { id: `d-${crypto.randomBytes(6).toString("hex")}`, name, host: a.host, port: a.port, user: a.user, moves: true, auth: "", system: "", at: 0 }]; n++; } if (n) save(); return n; },
    async stop() { bridge.stop(); await ssh.stop(); },
  };
};
