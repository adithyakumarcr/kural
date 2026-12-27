// The other computers (state.devices), for the page: their state in words, and what their buttons do. Settings calls them "Computers".
import { S } from "./store.js"; import * as A from "./actions.js";

export const WORDS = { look: "looking", ok: "reachable", off: "doesn’t answer", changed: "looks like another computer", setup: "needs its password once" };
export const at = (d) => `${d.user}@${d.host}${d.port && d.port !== 22 ? `:${d.port}` : ""}`;
export const find = (id) => S.devices.find((d) => d.id === id) || null;
export const add = () => { S.dialog = null; A.settingsPage("Devices"); S.addComputer = true; };
/** In the Code of a project: the host opens it there and says so. */
export const terminal = (d, project) => A.act("device.terminal", { id: d.id, ...(project || S.projectId ? { project: project || S.projectId } : {}) });
export const desktop = async (d) => { const r = await A.act("device.desktop", { id: d.id }); if (r.ok && r.program) A.toast(`The desktop of ${d.name} opens in ${r.program}`); return r; };
/** The rows of the "+" menu: the chat may work there. */
export const rows = (c, then) => [...S.devices.map((d) => ({ t: `Work on ${d.name}`, on: c.device === d.id, off: d.state === "setup", s: d.state === "setup" ? "Needs its password once: Settings, Computers" : "", run: () => { A.setChat(c.id, { device: c.device === d.id ? "" : d.id }); then?.(); } })), { t: "Add a computer...", run: add }];
