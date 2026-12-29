// Kural 2.0 colours. One accent in, every colour of the app out. No dependencies, works in the browser and in Node.
//
//   ACCENTS                       the 10 colours to choose from, Peacock first
//   makeTokens(accent, mode, tone)   all CSS variables for "dark" or "light"; tone: the greys of the surfaces (TONES), "" = neutral
//   toneSwatch(tone, mode)        the colour to show a tone in a picker
//   projectTints(mode)            the 8 colours a project can have in Code
//   applyTokens(root, accent, mode)
//   swatch(accent, mode)          the colour to show in a picker (also good for painting the hue slider)
//   hueToAccent(hue)              the free choice: any hue from 0 to 360
//   editorColors(accent, mode)    plain colours for a code editor theme
//
// `accent` is an id ("copper"), a hue in degrees (0 to 360, OKLCH) or an accent object.
// How it works: BASE holds today's Peacock values. Another accent moves the accent colours to its own lightness,
// chroma and hue, tints the greys softly in the same direction, and leaves status, agent and code colours alone.
// So Peacock is a move by zero and gives BASE back exactly.

const BASE = {
  dark: {
    "--surface-0": "#0E1112", "--surface-1": "#0E1112", "--surface-2": "#151819", "--surface-3": "#1D2122", "--surface-4": "#272C2E",
    "--border-subtle": "#25292B", "--border-strong": "#3B4244",
    "--text-primary": "#E6E9EA", "--text-secondary": "#AAB2B3", "--text-muted": "#8D9698", "--text-faint": "#646D6F",
    "--accent-text": "#58D8DF", "--accent-fill": "#47CFD6", "--accent-fill-hover": "#6DE1E6", "--accent-on-fill": "#021D23", "--accent-focus": "#3CC1CA",
    "--added-text": "#8EDA74", "--removed-text": "#F46E6F", "--warning-text": "#F9C75D", "--info-text": "#87B4F0",
    "--agent-1": "#65AFF4", "--agent-2": "#F99DC6", "--agent-3": "#EEDFB3", "--agent-4": "#979189",
    "--syntax-keyword": "#87B8F3", "--syntax-function": "#EADA99", "--syntax-string": "#E8B187", "--syntax-type": "#EAA5CC",
    "--syntax-number": "#C2D79E", "--syntax-comment": "#8D9698", "--syntax-variable": "#DFE5E6",
    "--added-line": "#1B2F1F", "--added-word": "#2A5231", "--removed-line": "#361D1D", "--removed-word": "#6A2C2D",
    "--accent-soft": "#18302F", "--warning-soft": "#2E2A1C", "--running": "#58D8DF",
    "--added-line-alpha": "#6AAA3933", "--added-word-alpha": "#79F86B4C", "--removed-line-alpha": "#9708004C", "--removed-word-alpha": "#FA323169",
    "--selection-alpha": "#3CC1CA38", "--selection-idle-alpha": "#3CC1CA21", "--find-alpha": "#F9C75D4D",
  },
  light: {
    "--surface-0": "#F5F7F7", "--surface-1": "#F5F7F7", "--surface-2": "#FFFFFF", "--surface-3": "#FFFFFF", "--surface-4": "#EDF0F0",
    "--border-subtle": "#E3E7E7", "--border-strong": "#C7CECF",
    "--text-primary": "#15191A", "--text-secondary": "#4B5254", "--text-muted": "#626A6C", "--text-faint": "#879092",
    "--accent-text": "#005F6D", "--accent-fill": "#035763", "--accent-fill-hover": "#00444F", "--accent-on-fill": "#F4FCFC", "--accent-focus": "#09848F",
    "--added-text": "#2E6B20", "--removed-text": "#B71F2A", "--warning-text": "#8A5E06", "--info-text": "#295CA5",
    "--agent-1": "#0C68C2", "--agent-2": "#C84C8B", "--agent-3": "#9C8B56", "--agent-4": "#4B463D",
    "--syntax-keyword": "#1351A6", "--syntax-function": "#6F5516", "--syntax-string": "#984418", "--syntax-type": "#96306C",
    "--syntax-number": "#425E20", "--syntax-comment": "#5B6365", "--syntax-variable": "#1D2425",
    "--added-line": "#E2F8E5", "--added-word": "#B5E8BD", "--removed-line": "#FBD6D2", "--removed-word": "#F8B0AB",
    "--accent-soft": "#CDDEE0", "--warning-soft": "#E8E6DC", "--running": "#005F6D",
    "--added-line-alpha": "#96F89533", "--added-word-alpha": "#08BD1B45", "--removed-line-alpha": "#FFBDB694", "--removed-word-alpha": "#FE170552",
    "--selection-alpha": "#09848F2E", "--selection-idle-alpha": "#09848F1A", "--find-alpha": "#8A5E064D",
  },
};

const SURFACES = ["--surface-0", "--surface-1", "--surface-2", "--surface-3", "--surface-4"];
/** Greys: same lightness for every accent, only the tint turns. */
const NEUTRAL = [...SURFACES, "--border-subtle", "--border-strong", "--text-primary", "--text-secondary", "--text-muted", "--text-faint", "--syntax-comment", "--syntax-variable"];
/** How much accent is laid over surface-1 for --accent-soft. */
const SOFT = { dark: 0.16, light: 0.12 };

// ---- colour maths: hex, OKLCH, WCAG contrast -------------------------------------------------------------
const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gamma = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const hexOf = (rgb) => "#" + rgb.map((v) => Math.round(clamp01(v) * 255).toString(16).padStart(2, "0")).join("").toUpperCase();
const mod360 = (h) => ((h % 360) + 360) % 360;

export function hexToOklab(hex) {
  const [r, g, b] = rgbOf(hex).map(linear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
export function hexToOklch(hex) {
  const [L, a, b] = hexToOklab(hex);
  return { l: L, c: Math.hypot(a, b), h: mod360((Math.atan2(b, a) * 180) / Math.PI) };
}
function oklchToLinear(l, c, h) {
  const a = c * Math.cos((h * Math.PI) / 180), b = c * Math.sin((h * Math.PI) / 180);
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3, M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3, S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S, -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S, -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S];
}
/** OKLCH to hex. Colours a screen cannot show lose chroma, never lightness or hue. */
export function oklchToHex(l, c, h) {
  const fits = (x) => oklchToLinear(l, x, h).every((v) => v >= -0.0005 && v <= 1.0005);
  let lo = 0, hi = c;
  if (fits(c)) lo = c;
  else for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid; }
  return hexOf(oklchToLinear(l, lo, h).map((v) => gamma(clamp01(v))));
}
const luminance = (hex) => { const [r, g, b] = rgbOf(hex).map(linear); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** WCAG 2 contrast, 1 to 21. */
export function contrast(a, b) {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
/** Straight-line distance in OKLab. About 0.02 is just visible side by side. */
export function distance(a, b) {
  const p = hexToOklab(a), q = hexToOklab(b);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}
const over = (top, alpha, bottom) => { const t = rgbOf(top), b = rgbOf(bottom); return hexOf(t.map((v, i) => v * alpha + b[i] * (1 - alpha))); };

/** Hue of today's greys. */
const GREY_HOME = 211;
const HOME = { dark: hexToOklch(BASE.dark["--accent-fill"]), light: hexToOklch(BASE.light["--accent-fill"]) };

// ---- the ten ---------------------------------------------------------------------------------------------
// hue and chroma name the colour; dark and light hold the filled button in that mode as [lightness, chroma, hue].
// grey: hue and strength of the greys, 1 = as strong as today. Warm greys look dirty sooner than cool ones, so they get less.
const lch = ([l, c, h]) => ({ l, c, h });
// ring: how far the focus ring moves away from the fill, 1 = as in Peacock. Near red it stays close, or it would look like an error.
const make = (id, name, dark, light, grey, ring = 1) => ({ id, name, hue: dark[2], chroma: dark[1], dark: lch(dark), light: lch(light), grey: { h: grey[0], c: grey[1] }, ring });
export const ACCENTS = [
  { id: "peacock", name: "Peacock", hue: 200, chroma: 0.115, dark: HOME.dark, light: HOME.light, grey: { h: GREY_HOME, c: 1 }, ring: 1 },
  make("arc", "Arc light", [0.88, 0.078, 228], [0.5, 0.11, 240], [235, 0.8]),
  make("ocean", "Ocean", [0.68, 0.16, 264], [0.42, 0.175, 263], [264, 0.8]),
  make("steel", "Steel", [0.77, 0.05, 247], [0.47, 0.05, 257], [252, 0.55]),
  make("cardamom", "Cardamom", [0.85, 0.075, 165], [0.49, 0.05, 172], [165, 0.75]),
  make("coffee", "Coffee", [0.85, 0.048, 75], [0.36, 0.05, 63], [65, 0.42], 0.6),
  make("copper", "Copper", [0.76, 0.092, 60], [0.42, 0.1, 46], [55, 0.35], 0.25),
  make("rosewood", "Rosewood", [0.8, 0.073, 10], [0.37, 0.105, 8], [10, 0.4], 0.25),
  make("lotus", "Lotus", [0.72, 0.165, 346], [0.47, 0.165, 348], [345, 0.45], 0.4),
  make("indigo", "Indigo", [0.72, 0.1, 285], [0.4, 0.11, 286], [280, 0.7]),
];

// ---- the free choice -------------------------------------------------------------------------------------
// Any hue is allowed. Near red, yellow and green the colour gets quieter, so it can never be mistaken for
// "error", "needs you" or "passed". Near the blue and pink agents it changes lightness.
// One row per anchor hue; hues in between are blended smoothly, so the slider never jumps.
// hue, dark lightness and chroma, light lightness and chroma, grey hue, grey strength, ring
const FREE = [
  [0, 0.75, 0.085, 0.4, 0.12, 0, 0.42, 0.3],
  [22, 0.8, 0.06, 0.38, 0.08, 20, 0.4, 0.2],
  [50, 0.77, 0.09, 0.4, 0.08, 45, 0.42, 0.25],
  [84, 0.8, 0.05, 0.415, 0.065, 70, 0.42, 0],
  [110, 0.81, 0.055, 0.443, 0.046, 100, 0.5, 0],
  [138, 0.83, 0.05, 0.47, 0.04, 140, 0.65, 0.7],
  [165, 0.84, 0.075, 0.46, 0.045, 170, 0.8, 1],
  [200, HOME.dark.l, HOME.dark.c, HOME.light.l, HOME.light.c, 211, 1, 1],
  [235, 0.83, 0.095, 0.46, 0.1, 238, 0.85, 1],
  [254, 0.85, 0.08, 0.43, 0.13, 252, 0.8, 1],
  [282, 0.71, 0.14, 0.42, 0.16, 274, 0.8, 1],
  [295, 0.73, 0.12, 0.41, 0.14, 288, 0.7, 1],
  [320, 0.73, 0.14, 0.43, 0.14, 315, 0.5, 0.7],
  [345, 0.72, 0.16, 0.44, 0.15, 342, 0.45, 0.4],
];
export function hueToAccent(hue) {
  const h = mod360(Number(hue) || 0);
  let i = FREE.length - 1;
  while (FREE[i][0] > h) i--;
  const a = FREE[i], b = FREE[(i + 1) % FREE.length], span = mod360(b[0] - a[0]);
  const t = (h - a[0]) / span, s = t * t * (3 - 2 * t);
  const v = (k) => a[k] + (b[k] - a[k]) * s;
  const greyHue = mod360(a[5] + (mod360(b[5] - a[5] + 180) - 180) * t);
  const turn = 11 * Math.max(0, 1 - Math.abs(h - 200) / 35); // Peacock's light mode sits 11 degrees bluer
  return { id: "free", name: "Your colour", hue: h, chroma: v(2), dark: { l: v(1), c: v(2), h }, light: { l: v(3), c: v(4), h: mod360(h + turn) }, grey: { h: greyHue, c: v(6) }, ring: v(7) };
}

/** A colour he typed. The filled button gets exactly this colour, unless nobody could see it on the surfaces; only text and the focus ring move until they are readable. */
function exact(hex) { const x = hexToOklch(hex), at = { l: x.l, c: x.c, h: x.h }; return { id: "own", name: "Your colour", hue: x.h, chroma: x.c, dark: at, light: at, grey: { h: x.h, c: Math.min(0.45, x.c * 4) }, ring: 0.3, exact: hex }; }
function resolve(accent) {
  if (/^#[0-9a-f]{6}$/i.test(accent)) return exact(accent.toUpperCase());                                          // a company colour: used as it is
  if (accent && typeof accent === "object") return accent.dark ? accent : hueToAccent(accent.hue); // a saved { hue } is enough
  const known = ACCENTS.find((a) => a.id === accent);
  if (known) return known;
  if (accent !== "" && accent != null && Number.isFinite(Number(accent))) return hueToAccent(Number(accent));
  return ACCENTS[0];
}
const modeOf = (mode) => (mode === "light" ? "light" : "dark");

// ---- tones of the surfaces -------------------------------------------------------------------------------
// A tone gives the greys another hue: [hue, chroma] for dark and for light. Lightness stays, so every contrast holds;
// only white surfaces give a little up (a colour can't be both white and tinted), and black pushes the dark ones down.
export const TONES = [
  { id: "", name: "Neutral" },
  { id: "midnight", name: "Midnight", dark: [262, 0.038], light: [255, 0.02] },
  { id: "forest", name: "Forest", dark: [155, 0.024], light: [145, 0.02] },
  { id: "warm", name: "Warm", dark: [60, 0.018], light: [82, 0.02] },
  { id: "plum", name: "Plum", dark: [325, 0.032], light: [325, 0.02] },
  { id: "black", name: "Black", dark: [0, 0] },
];
const toneOf = (tone, mode) => TONES.find((t) => t.id === tone)?.[mode];
const BLACK = { "--surface-0": 0, "--surface-1": 0, "--surface-2": 0, "--surface-3": 0.165, "--surface-4": 0.23, "--border-subtle": 0.24, "--border-strong": 0.36 };
function toned(out, tone, mode) {
  const t = toneOf(tone, mode); if (!t) return;
  for (const k of NEUTRAL) {
    const n = hexToOklch(out[k]), text = k.startsWith("--text") || k.startsWith("--syntax"), black = tone === "black";
    if (black) { out[k] = oklchToHex(BLACK[k] ?? n.l, 0, 0); continue; }
    const top = mode === "light" && !text ? (k === "--surface-2" || k === "--surface-3" ? 0.985 : 0.965) : 1;
    out[k] = oklchToHex(Math.min(n.l, top), text ? Math.min(t[1], 0.015) : t[1], t[0]);
  }
  const backs = SURFACES.map((k) => out[k]), away = mode === "dark" ? 0.002 : -0.002;
  for (const k of ["--text-primary", "--text-secondary", "--text-muted", "--added-text", "--removed-text", "--warning-text", "--info-text"]) out[k] = readable(hexToOklch(out[k]), backs, 4.5, away);
}
export const toneSwatch = (tone, mode) => { const m = modeOf(mode), t = toneOf(tone, m); return !t ? makeTokens("peacock", m)["--surface-4"] : tone === "black" ? "#000000" : oklchToHex(m === "dark" ? 0.38 : 0.9, t[1] * 2, t[0]); };

/** The colour of a project in Code (the activity bar): deep in dark, pastel in light. projects[].tint is 1-8. */
const TINT_HUES = [255, 200, 155, 110, 75, 25, 350, 300];
export const TINT_NAMES = ["Blue", "Teal", "Green", "Olive", "Amber", "Red", "Rose", "Violet"];
export const projectTints = (mode) => TINT_HUES.map((h) => (modeOf(mode) === "light" ? oklchToHex(0.89, 0.065, h) : oklchToHex(0.34, 0.085, h)));
/** The same eight as a thin line or a dot on Kural's own surfaces: bright enough to be told apart there. */
export const projectLines = (mode) => TINT_HUES.map((h) => (modeOf(mode) === "light" ? oklchToHex(0.6, 0.13, h) : oklchToHex(0.72, 0.12, h)));

// ---- all tokens ------------------------------------------------------------------------------------------
/** Moves lightness until the colour has `min` contrast on every background. */
function readable(col, backs, min, step) {
  let { l, c, h } = col, hex; l = Math.min(0.999, Math.max(0.001, l)); hex = oklchToHex(l, c, h);     // a very light colour can start above white
  for (let i = 0; i < 400 && l > 0 && l < 1 && backs.some((b) => contrast(hex, b) < min); i++) { l += step; hex = oklchToHex(l, c, h); }
  return hex;
}
/** Nearly white on white, or nearly black on black, a button and a tick would lose their shape: such a colour moves until it can be told from every surface. */
function seen({ l, c, h }, backs, step) {
  const from = l, lost = () => { const hex = oklchToHex(l, c, h), p = hexToOklab(hex); return backs.some((b) => { const q = hexToOklab(b); return contrast(hex, b) < 1.25 && Math.hypot(p[1] - q[1], p[2] - q[2]) < 0.1; }); };
  for (let i = 0; i < 400 && lost(); i++) l += step;
  return { l, c, h, moved: l !== from };
}
const cache = new Map();
export function makeTokens(accentIdOrHue, mode, tone = "") {
  const m = modeOf(mode), a = resolve(accentIdOrHue), key = m + JSON.stringify([a.dark, a.light, a.grey, a.ring, a.exact, tone]);
  if (cache.has(key)) return { ...cache.get(key) };
  const base = BASE[m], home = HOME[m], to = a[m], out = { ...base };
  for (const k of NEUTRAL) { const n = hexToOklch(base[k]); out[k] = oklchToHex(n.l, n.c * a.grey.c, n.h + a.grey.h - GREY_HOME); }
  toned(out, tone, m);
  const backs = SURFACES.map((k) => out[k]), away = m === "dark" ? 0.002 : -0.002;
  // Every accent token keeps the place it has around Peacock's fill, now around the new fill. part < 1 pulls it closer.
  const moved = (k, part = 1) => { const n = hexToOklch(base[k]); return { l: to.l + (n.l - home.l) * part, c: to.c * (1 + (n.c / home.c - 1) * part), h: to.h + (n.h - home.h) * part }; };
  // Text first against the surfaces, then against its own soft background (which is made from it).
  let text = readable(moved("--accent-text"), backs, 4.5, away);
  const soft = (t) => {
    // A highlighted line must not look like an added or removed one, so green and red accents mix a little stronger.
    for (let mix = SOFT[m]; ; mix += 0.01) {
      const s = over(t, mix, out["--surface-1"]);
      if (mix > 0.3 || Math.min(distance(s, out["--added-line"]), distance(s, out["--removed-line"])) >= 0.035) return s;
    }
  };
  for (let i = 0; i < 100 && contrast(text, soft(text)) < 4.5; i++) { const n = hexToOklch(text); text = oklchToHex(n.l + away, n.c, n.h); }
  out["--accent-text"] = out["--running"] = text;
  out["--accent-soft"] = soft(text);
  // Comments stay as easy to read on a highlighted line as they are today (4.45).
  out["--syntax-comment"] = readable(hexToOklch(out["--syntax-comment"]), [out["--accent-soft"]], 4.45, away);
  out["--accent-fill"] = readable(moved("--accent-fill"), backs, 3, away);
  out["--accent-fill-hover"] = oklchToHex(...Object.values(moved("--accent-fill-hover")));
  const on = hexToOklch(base["--accent-on-fill"]);
  out["--accent-on-fill"] = readable({ l: on.l, c: Math.min(0.04, moved("--accent-on-fill").c), h: moved("--accent-on-fill").h }, [out["--accent-fill"], out["--accent-fill-hover"]], 4.5, -away);
  if (a.exact) { const f = seen(hexToOklch(a.exact), backs, away), fill = f.moved ? oklchToHex(f.l, f.c, f.h) : a.exact; out["--accent-fill"] = fill; out["--accent-fill-hover"] = oklchToHex(f.l + (f.l > 0.6 ? -0.05 : 0.05), f.c, f.h); out["--accent-on-fill"] = contrast("#FFFFFF", fill) >= contrast("#0E1112", fill) ? "#FFFFFF" : "#0E1112"; }
  out["--accent-focus"] = readable(moved("--accent-focus", a.ring), backs, 3, away);
  for (const k of ["--selection-alpha", "--selection-idle-alpha"]) out[k] = out["--accent-focus"] + base[k].slice(7);
  cache.set(key, out);
  return { ...out };
}

/** Puts all variables on an element, usually document.documentElement. */
export function applyTokens(root, accent, mode, tone = "") {
  const m = modeOf(mode), tokens = makeTokens(accent, m, tone);
  for (const k in tokens) root.style.setProperty(k, tokens[k]);
  root.dataset.theme = m;
  root.style.colorScheme = m;
  return tokens;
}

/** The one colour that stands for an accent in a picker: the filled button. */
export const swatch = (accent, mode) => makeTokens(accent, mode)["--accent-fill"];

/** Colours for a code editor theme. The ones ending in 8 digits are see-through on purpose. */
export function editorColors(accent, mode) {
  const t = makeTokens(accent, mode), v = (k) => t["--" + k];
  return {
    background: v("surface-2"), foreground: v("text-primary"), gutterBackground: v("surface-2"),
    lineNumber: v("text-faint"), lineNumberActive: v("text-secondary"),
    currentLine: over(v("border-subtle"), 0.35, v("surface-2")),
    selection: v("selection-alpha"), selectionInactive: v("selection-idle-alpha"), cursor: v("accent-text"),
    highlightedLine: v("accent-soft"), highlightedLineNumber: v("accent-text"), findMatch: v("find-alpha"),
    addedLine: v("added-line"), addedWord: v("added-word"), addedText: v("added-text"),
    removedLine: v("removed-line"), removedWord: v("removed-word"), removedText: v("removed-text"),
    keyword: v("syntax-keyword"), string: v("syntax-string"), number: v("syntax-number"), comment: v("syntax-comment"),
    function: v("syntax-function"), type: v("syntax-type"), variable: v("syntax-variable"), link: v("accent-text"),
  };
}
