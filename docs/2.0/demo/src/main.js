import { createApp } from "vue";
import "./fonts.css"; import "./kit/kit.css";
import App from "./App.vue";
import * as store from "./core/store.js"; import * as actions from "./core/actions.js"; import * as intents from "./core/intents.js"; import { TRY } from "./data/try.js";
// A strict preview panel allows no web worker. The editor then works without it; only its own error event would show up.
for (const n of ["error", "unhandledrejection"]) addEventListener(n, (e) => { if ((e.error || e.reason) instanceof Event || /Worker/.test(e.target?.constructor?.name || "")) e.preventDefault(); });
actions.boot();
createApp(App).mount("#app");
window.K = { S: store.S, store, ...actions, ...intents, TRY };   // for the tests, and for the curious
