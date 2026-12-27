// +9 −1 behind the name of a file: the lines of this chat
import { h } from "vue";
const Num = (p) => h("span", { class: "nums", style: { marginLeft: "auto", display: "flex", gap: "6px", flex: "none", fontSize: "12px", lineHeight: "20px" } }, [p.f.add ? h("span", { class: "good" }, "+" + p.f.add) : null, p.f.rem ? h("span", { class: "bad" }, "−" + p.f.rem) : null]);
Num.props = ["f"]; export default Num;
