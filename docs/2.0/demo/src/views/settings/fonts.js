// The fonts he can choose, and: is a font on this computer? Its letters are then not as wide as the letters of the fallback.
export const UI = ["Hanken Grotesk", "IBM Plex Sans", "Geist", "Fira Sans"], CODE = ["JetBrains Mono", "IBM Plex Mono", "Geist Mono", "Fira Code"];
export const nice = (n) => n.replace(/[^\p{L}\p{N} _.-]/gu, "").trim().slice(0, 40);
export function hasFont(n) { if ([...UI, ...CODE].includes(n)) return true; const c = document.createElement("canvas").getContext("2d"), w = (f) => { c.font = `72px ${f}`; return c.measureText("mmMWli10Ogé@").width; }; return ["monospace", "serif"].some((b) => w(`"${n}",${b}`) !== w(b)); }
