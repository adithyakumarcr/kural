import { createApp } from "vue";
import "./fonts.css"; import "./kit/kit.css"; import "./base.css";
import App from "./App.vue";
import { boot } from "./core/actions.js";
import { applyLook } from "./core/look.js";
import { startLift } from "./core/native.js";
import { startMove } from "./core/move.js";
import { startVoice } from "./voice/voice.js";

applyLook();
boot();
startLift();
startMove();
startVoice();
createApp(App).mount("#app");
