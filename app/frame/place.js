// Where the window was, or a place where all of it is seen: the monitor it stood on may be gone, or smaller now.
const SLACK = 12;      // Windows counts an unseen edge of about 8 with a window that fills half a screen
/** b: its bounds at the end. areas: the work areas of the monitors that are there. -> bounds, or undefined when there were none */
module.exports = (b, areas) => {
  if (!b || !["x", "y", "width", "height"].every((k) => Number.isFinite(b[k])) || !areas.length) return undefined;
  const cut = (d, s = 0) => Math.max(0, Math.min(b.x + b.width, d.x + d.width + s) - Math.max(b.x, d.x - s)) * Math.max(0, Math.min(b.y + b.height, d.y + d.height + s) - Math.max(b.y, d.y - s));
  if (areas.reduce((n, d) => n + cut(d, SLACK), 0) >= b.width * b.height) return b;      // also one that lies over two monitors
  const best = areas.reduce((a, d) => (cut(d) > cut(a) ? d : a)); if (!cut(best)) return undefined;      // nothing of it would be seen: the usual place
  const width = Math.min(b.width, best.width), height = Math.min(b.height, best.height), into = (v, from, room) => Math.max(from, Math.min(v, from + room));
  return { x: into(b.x, best.x, best.width - width), y: into(b.y, best.y, best.height - height), width, height };
};
