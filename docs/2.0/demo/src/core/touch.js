// Files light up in the Explorer while Kural reads (blue) or changes (yellow) them, as in Kural 1.x. Owner: code-side
//   touching(path, "read" | "change", ms)   for everyone. It goes out by itself. A step names the files it reads: {k: "step", t, f: [paths]}
import { watch } from "vue"; import { S, files, base } from "./store.js"; import * as A from "./actions.js";
let n = 0;
export function touching(path, kind = "read", ms = 2200) { if (!path) return; const me = ++n; S.touch[path] = { kind: kind === "read" ? "read" : "change", n: me }; setTimeout(() => { if (S.touch[path]?.n === me) delete S.touch[path]; }, Math.max(250, ms * A.FAST.v)); }
// what the chats of this project do right now
const works = () => S.chats.filter((c) => c.project === S.projectId && c.status === "run");
const named = (i) => { if (i.f?.length || i.paths?.length) return i.f || i.paths; const w = [...String(i.t || "").matchAll(/`([^`]+)`/g)].map((m) => m[1]); return Object.keys(files.value).filter((p) => w.some((x) => p === x || base(p) === x || p.endsWith("/" + x))); };
watch(() => works().map((c) => c.id + ":" + c.items.length), (now, old) => { const was = Object.fromEntries((old || []).map((x) => x.split(":"))); for (const c of works()) { const from = was[c.id] === undefined ? (old ? Math.max(0, c.items.findLastIndex((i) => i.k === "me")) : c.items.length) : +was[c.id]; for (const i of c.items.slice(from)) if (i.k === "step") named(i).forEach((p, k) => setTimeout(() => touching(p, /edit|write|replace/.test(i.i || "") ? "change" : "read"), k * 160 * A.FAST.v)); } });
watch(() => Object.entries(S.pending).map(([p, q]) => [p, q?.after ?? files.value[p]?.text]), (now, old) => { const was = new Map(old || []); for (const [p, t] of now) if (was.get(p) !== t && files.value[p] && S.chats.some((c) => c.id === S.pending[p].chat && c.status === "run")) touching(p, "change"); });
