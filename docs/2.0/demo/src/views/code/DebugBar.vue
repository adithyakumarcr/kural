<script setup>
// The buttons of the debugger: in the head of Run and Debug, and above the code when that view is closed. Owner: code-edit
import { Act } from "./ci.js"; import { D, step, stop, again, go } from "./debug.js"; import { kb } from "./util.js";
</script>
<template><span class="acs" role="toolbar" aria-label="Debugger"><Act n="cont" :t="`Continue (${kb('F5')})`" :disabled="!D.paused" @click="go" /><Act n="over" :t="`Step Over (${kb('F10')})`" :disabled="!D.paused" @click="step('over')" /><Act n="into" :t="`Step Into (${kb('F11')})`" :disabled="!D.paused" @click="step('into')" /><Act n="outof" :t="`Step Out (${kb('shift F11')})`" :disabled="!D.paused" @click="step('out')" /><Act n="restart" :t="`Restart (${kb('shift mod F5')})`" @click="again" /><Act n="stop" :t="`Stop (${kb('shift F5')})`" @click="stop" /></span></template>
