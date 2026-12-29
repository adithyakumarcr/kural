// How wide the right side is, in percent. It stays while he looks at other pages, and after the next start.
import { ref, watch } from "vue";
const KEY = "kural.rightShare", kept = () => { try { const n = +localStorage.getItem(KEY); return n >= 20 && n <= 60 ? n : 46; } catch { return 46; } };
export const share = ref(kept()); let soon = 0;
watch(share, (n) => { clearTimeout(soon); soon = setTimeout(() => { try { localStorage.setItem(KEY, n); } catch { /* no store: it lasts until the window closes */ } }, 200); });
