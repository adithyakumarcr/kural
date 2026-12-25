// +9 −1 behind the name of a file: the lines of this chat, or of everybody when there is no chat
import { h } from "vue"; import { stat, statOf } from "../../core/changes.js";
const Num = (p) => { const s = p.chat ? statOf(p.chat, p.p) : stat(p.p); return h("span", { class: "nums", style: { marginLeft: "auto", display: "flex", gap: "6px", flex: "none", fontSize: "12px", lineHeight: "20px" } }, [s.add ? h("span", { class: "good" }, "+" + s.add) : null, s.rem ? h("span", { class: "bad" }, "−" + s.rem) : null]); };
Num.props = ["p", "chat"]; export default Num;
