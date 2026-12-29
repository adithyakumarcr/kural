// The six colours of roles: away from red, green and amber, which mean something else in Kural.
import { oklchToHex } from "../colors.js";
export const ROLE_COLORS = ["Blue", "Teal", "Violet", "Rose", "Sand", "Slate"];
const HUES = [[255, 0.12], [205, 0.1], [295, 0.12], [345, 0.12], [95, 0.045], [255, 0.03]];
export const roleLines = (mode) => HUES.map(([h, c]) => (mode === "light" ? oklchToHex(0.52, c, h) : oklchToHex(0.76, c, h)));
