// A picture in a frame: how large, and where. No page in here, so the numbers can be tested. v = {z, x, y}: the size (1 = its own pixels) and
// how far its middle is from the middle of the frame. pic, box = [width, height].
export const MOST = 16, STEP = 1.25, SMALL = 1.05;
/** As large as the frame allows. grow: also larger than it is (a drawing of lines stays sharp). */
export const fit = (pic, box, grow = false) => { const z = Math.min(box[0] / pic[0], box[1] / pic[1]); return Math.max(0.01, Math.min(z, grow ? MOST / 2 : 1)); };
/** Never lost: its edge stays at the edge of the frame, and what fits stands in the middle. */
export function hold(v, pic, box) { const at = (p, i) => { const room = Math.max(0, (pic[i] * v.z - box[i]) / 2); return Math.min(room, Math.max(-room, p)) || 0; }; return { z: v.z, x: at(v.x, 0), y: at(v.y, 1) }; }
/** Another size; the point under the pointer (from the middle of the frame) stays where it is. */
export function zoom(v, z, [px, py], pic, box, least) { z = Math.min(MOST, Math.max(Math.min(least, 1), z)); const k = z / v.z; return hold({ z, x: px - (px - v.x) * k, y: py - (py - v.y) * k }, pic, box); }
/** The wheel of a mouse zooms, two fingers on a touchpad move the picture. Only the numbers tell them apart. A Mac's touchpad moves by whole pixels, a third of its
 *  "wheel delta"; its mouse never does exactly. Elsewhere a mouse turns by 120. level: how far Kural is zoomed in, for the pixels are counted in that. */
export const notch = (e, mac = false, level = 0) => !e.deltaX && (e.deltaMode === 1 || (mac ? Math.abs((e.wheelDeltaY ?? 0) + 3 * e.deltaY * 1.2 ** level) > 1e-4 : (e.wheelDeltaY ?? 1) % 120 === 0));
/** How much larger or smaller by so many pixels of the wheel. A whole notch of a mouse is one step, a slow one of a Mac a small one. */
export const turn = (dy, mouse) => { const n = Math.min(Math.log(STEP), Math.max(mouse ? Math.log(SMALL) : 0, Math.abs(dy) * 0.00225)); return Math.exp(dy < 0 ? n : -n); };
