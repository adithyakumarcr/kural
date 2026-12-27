// New versions of Kural in words (state.update, from host/update): the line at Settings > General > Version and its buttons.
const MB = (n) => Math.round(n / 1e6);
/** -> {t: the line under "Version", buttons: [{t, act?: an action, web?: an address, main?}], fresh: "Kural X is ready" for the Welcome page, or ""} */
export function lineOf(u) {
  const s = u?.state || "", name = `Kural ${u?.version || ""}`, look = { t: "Look for new versions", act: "update.check" }, page = u?.url ? [{ t: "What’s new", web: u.url }] : [], out = (t, buttons, fresh = "") => ({ t, buttons, fresh });
  if (s === "look") return out("Looking...", []);
  if (s === "load") return out(u.total ? `Fetching ${name}: ${MB(u.got)} of ${MB(u.total)} MB` : `Fetching ${name}`, [{ t: "Stop", act: "update.stop" }]);
  if (s === "pass") return out(`${name} is fetched and checked. Ubuntu asks for your password.`, []);
  if (s === "close") return out(u.t === "Unpacking" ? "Unpacking..." : `Kural closes, is replaced by ${name} and starts again.`, []);
  if (s === "new") return out([`${name} is ready.`, u.t].filter(Boolean).join(" "), [...page, ...(u.can ? [{ t: "Install and restart", act: "update.install", main: true }] : [])], `${name} is ready`);
  if (s === "bad") return out(u.t, [...page, look]);
  return out(s === "none" ? u.t : "", [look]);
}
