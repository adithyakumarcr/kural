// The customer's pages, read from the files. Every page is { files: the files it is made of, make(F) -> what it shows, els -> one signature per element (a changed one glows), errors(F) -> lines of the console }.
import { LOGIN } from "./login.js";
const P = "cell-panel/src/"; export const VUE = P + "WeldSettings.vue", EN = P + "i18n/en.json", DE = P + "i18n/de.json", SLIDER = P + "components/SettingSlider.vue", ROUTES = "cell-api/src/routes/settings.js", LIMITS = "cell-api/src/limits.js", SERVER = "cell-api/src/server.js", TIMER = "weld-timer/timer.js", TIMEPAGE = "weld-timer/index.html", CHART = "scanner-view/src/ProfileChart.vue";
const txt = (F, p) => F[p]?.text || "", obj = (F, p) => { try { return JSON.parse(txt(F, p)); } catch { return {}; } }, S = (o) => JSON.stringify(o);
const attr = (s, n, d) => (s.match(new RegExp(`(?:^|[\\s:])${n}="([^"]*)"`)) || [, d])[1], num = (v, d) => (Number.isFinite(parseFloat(v)) ? parseFloat(v) : d);
const variable = (t, n, d) => (t.match(new RegExp(`--${n}:\\s*([^;\\n}]+)`)) || [, d])[1].trim();

// the limits of cell-api: { key: { min, max } }
const limits = (F) => Object.fromEntries([...txt(F, LIMITS).matchAll(/(\w+):\s*\{([^}]*)\}/g)].map((m) => [m[1], Object.fromEntries([...m[2].matchAll(/(\w+):\s*(-?[\d.]+)/g)].map((x) => [x[1], +x[2]]))]));
// what cell-api says to a slider: its limits in the unit of the panel, "none" when the route asks for limits that are not there, or null when it does not care
function taken(F, key, unit) { const k = key.split(".").pop(), l = limits(F)[k], used = txt(F, ROUTES).includes(`limits.${k}.`), q = unit === "s" && txt(F, ROUTES).includes(k + "Ms") ? 1000 : 1; return l ? (Number.isFinite(l.min) && Number.isFinite(l.max) ? { min: l.min / q, max: l.max / q } : null) : used ? "none" : null; }
function weld(F) {
  const v = txt(F, VUE).replace(/<!--[\s\S]*?-->/g, ""), words = { en: obj(F, EN), de: obj(F, DE) }, look = Object.fromEntries([["background", "#f3f4f1"], ["text", "#22262a"], ["bar", "#2b3238"], ["slider", "#48606e"], ["save", ""], ["save-width", ""]].map(([n, d]) => [n, variable(v, n, d)]));
  const handle = num(variable(v, "handle", "22px"), 22), size = num(variable(v, "text-size", "14px"), 14), title = num(variable(v, "title-size", "0"), 0), saveSize = num(variable(v, "save-size", "0"), 0), save = /<button[^>]*class="save"/.test(v), stop = /<button[^>]*class="stop"/.test(v) && !/const stopButton = false/.test(v);
  const sliders = [...v.matchAll(/<SettingSlider\b([^>]*?)\/>/g)].map((m) => { const a = (n, d) => attr(m[1], n, d), w = a("warn", null), key = a("label", ""), unit = a("unit", ""); return { key, unit, min: num(a("min"), 0), max: num(a("max"), 100), step: num(a("step"), 1) || 1, start: num(a("start"), 0), warn: w === null ? null : num(w, null), api: taken(F, key, unit), size: num(a("size"), 1), color: a("color", ""), shape: a("shape", ""), handle: num(a("handle"), 0), handleColor: a("handle-color", ""), bar: num(a("bar"), 0), barColor: a("bar-color", ""), valueSize: num(a("value-size"), 0), valueColor: a("value-color", ""), labelSize: num(a("label-size"), 0), labelColor: a("label-color", "") }; });
  // s: = the whole slider, h: its handle, b: its bar, v: its number, n: its name
  const els = { page: S([look.background, look.text, look.slider, size]), title: S([words.en["settings.title"], words.de["settings.title"], look.bar, title]) }; for (const s of sliders) { els["s:" + s.key] = S([s.min, s.max, s.step, s.warn, s.api, s.size, s.color]); els["h:" + s.key] = S([handle, s.handle, s.handleColor, s.shape]); els["b:" + s.key] = S([s.bar, s.barColor]); els["v:" + s.key] = S([s.start, s.unit, s.valueSize, s.valueColor]); els["n:" + s.key] = S([words.en[s.key], words.de[s.key], s.labelSize, s.labelColor]); }
  if (save) els.save = S([words.en["settings.save"], words.de["settings.save"], look.save, look["save-width"], saveSize]);
  return { words, sliders, look, handle, size, title, saveSize, save, stop, els };
}
const noLimit = (r) => ({ t: `${r.method} ${r.path} 500: Cannot read properties of undefined (reading 'min')`, file: LIMITS, key: r.key });
const weldErrors = (F) => { const m = weld(F), keys = ["settings.title", ...m.sliders.map((s) => s.key), ...(m.save ? ["settings.save"] : [])], open = m.sliders.filter((s) => s.api === "none").map((s) => s.key.split(".").pop()); return [...["en", "de"].flatMap((l) => keys.filter((k) => k && !(k in m.words[l])).map((k) => ({ t: `[intlify] Not found '${k}' key in '${l}' locale messages.`, file: l === "en" ? EN : DE, key: k, lang: l }))), ...api(F).routes.filter((r) => r.limit === null && open.includes(r.key)).map(noLimit)]; };

// a text of the page: plain, or {{ $t("key") }} in both languages. -> { en, de, key }
const say = (raw, F) => { const k = /\$t\(\s*["']([^"']+)["']/.exec(raw)?.[1]; return k ? { key: k, en: obj(F, EN)[k] ?? k, de: obj(F, DE)[k] ?? k } : { en: raw.trim(), de: raw.trim() }; };
function login(F) {
  const v = txt(F, LOGIN), tag = (n, d) => say(v.match(new RegExp(`<${n}[^>]*>([^<]*)</${n}>`))?.[1] ?? d, F), css = v.match(/\.login button\s*\{([^}]*)\}/)?.[1] || "";
  const fields = [...v.matchAll(/<label[^>]*>([^<]*)<input([^>]*)>/g)].map((m) => ({ t: say(m[1], F), secret: /password/.test(m[2]), num: /numeric/.test(m[2]) })), title = tag("h1", "Weld cell 1"), button = tag("button", "Log in"), free = /visualViewport|100dvh/.test(v), color = css.match(/background:\s*([^;]+)/)?.[1].trim() || "", size = num(css.match(/font-size:\s*([\d.]+)/)?.[1], 1);
  return { fields: fields.length ? fields : [{ t: say("Name", F) }, { t: say("PIN", F), secret: true, num: true }], title, button, free, color, size, two: /\$t\(/.test(v), els: { title: S(title), button: S([button, free, color, size]), ...Object.fromEntries(fields.map((f, i) => ["f:" + i, S(f)])) } };
}
const loginErrors = (F) => { const m = login(F), w = { en: obj(F, EN), de: obj(F, DE) }; return ["en", "de"].flatMap((l) => [m.title, m.button, ...m.fields.map((f) => f.t)].filter((x) => x.key && !(x.key in w[l])).map((x) => ({ t: `[intlify] Not found '${x.key}' key in '${l}' locale messages.`, file: l === "en" ? EN : DE, key: x.key, lang: l }))); };

// ---------- the routes of cell-api
function api(F) {
  const msg = (k, l) => { const t = k && txt(F, "cell-api/src/messages.js").match(new RegExp(`"${k.replace(".", "\\.")}":\\s*\\{\\s*en:\\s*"([^"]*)"`))?.[1]; return t?.replace(/\{(\w+)\}/g, (_, n) => l?.[n] ?? ""); };
  const lim = limits(F), pkg = obj(F, "cell-api/package.json"), routes = [];
  for (const p of Object.keys(F).filter((x) => /^cell-api\/src\/.*\.js$/.test(x))) { const t = txt(F, p), hits = [...t.matchAll(/\b\w+\.(get|put|post|delete|patch)\(\s*"(\/[^"]*)"/g)]; hits.forEach((m, i) => { const b = t.slice(m.index, hits[i + 1]?.index), key = b.match(/limits\.(\w+)/)?.[1], field = b.match(/req\.body\.(\w+)/)?.[1] || "";
      routes.push({ id: m[1] + " " + m[2], method: m[1].toUpperCase(), path: m[2], field, key, limit: key ? lim[key] || null : undefined, error: b.match(/error:\s*"([^"]*)"/)?.[1] || msg(b.match(/message\("([^"]+)"/)?.[1], lim[key]) || "Not allowed", back: b.match(/res\.json\(\{\s*(\w+)/)?.[1] || field, fixed: b.match(/res\.json\(\{\s*\w+:\s*(true|false|\d+)/)?.[1], file: p, moves: /\/(start|restart|run|resume|jog|move|weld)\b/.test(m[2]) || /\bcell\.(start|run|resume|jog|move)\(/.test(b), line: t.slice(0, m.index).split("\n").length }); }); }
  return { name: pkg.name || "cell-api", version: pkg.version || "", routes, els: { title: S([pkg.name, pkg.version]), ...Object.fromEntries(routes.map((r) => ["r:" + r.id, S([r.field, r.limit, r.error])])) } };
}
const apiErrors = (F) => api(F).routes.filter((r) => r.limit === null).map(noLimit);

function timer(F) {
  const s = [...txt(F, TIMER).matchAll(/([A-Za-z_]\w*)\s*:\s*\[([^\]]*)\]/g)].map((m) => ({ n: m[1][0].toUpperCase() + m[1].slice(1), v: m[2].split(",").map(parseFloat).filter((x) => x >= 0) })).filter((x) => x.v.length).slice(0, 3), max = Math.max(1, ...s.flatMap((x) => x.v)), title = (txt(F, TIMEPAGE).match(/<h1>([^<]*)<\/h1>/) || [, "Arc-on time per shift"])[1];
  return { title, s, top: Math.ceil(max / 2) * 2, days: Array.from({ length: Math.max(0, ...s.map((x) => x.v.length)) }, (_, i) => ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][i] || String(i + 1)), els: { title, chart: S(s) } };
}
function scan(F) { const t = txt(F, CHART), m = /<canvas[^>]*>/.exec(t)?.[0] || "", w = Math.min(2000, Math.max(160, num(attr(m, "width"), 640))), h = Math.min(1600, Math.max(80, num(attr(m, "height"), 240))); return { w, h, none: !m, els: { chart: S([w, h, !m]) } }; }

export const PAGES = {
  "cell-panel/settings": { files: [VUE, EN, DE], also: [LIMITS, ROUTES], main: VUE, make: weld, errors: weldErrors },
  "cell-panel/login": { files: [LOGIN, EN, DE], main: LOGIN, make: login, errors: loginErrors },
  "cell-api/docs": { files: [ROUTES, LIMITS, SERVER], main: ROUTES, make: api, errors: apiErrors },
  "weld-timer/": { files: [TIMER, TIMEPAGE], main: TIMER, make: timer, errors: () => [] },
  "scanner-view/": { files: [CHART], main: CHART, make: scan, errors: () => [] },
};
export { txt, attr, variable };
