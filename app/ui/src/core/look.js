// Colours, fonts and size from S.look, and the window's own colour so that nothing flashes.
import { applyTokens } from "../colors.js";
import { S } from "./store.js";

export const mode = () => (S.look.mode === "system" ? (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark") : S.look.mode);
export function applyLook() {
  const r = document.documentElement, m = mode(); r.dataset.theme = m;
  const t = applyTokens(r, S.look.hue ?? S.look.accent, m, S.look.tone);
  r.style.setProperty("--ui", `"${S.look.ui}","Kural Tamil"`); r.style.setProperty("--code", `"${S.look.code}","Kural Tamil"`); r.style.setProperty("--z", S.look.size / 13);
  window.kural?.frame?.call("win.theme", { bg: t["--surface-0"], dark: m === "dark" });
}
