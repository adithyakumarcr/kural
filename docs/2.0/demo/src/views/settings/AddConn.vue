<script setup>
// The one button Add of the page Connections.
import { S } from "../../core/store.js"; import Menu from "../../kit/Menu.vue";
const open = (d) => (S.dialog = d);
</script>
<template><Menu name="addconn" title="Add a connection" right cls="btn" :items="[{ t: 'Connector', run: () => open({ name: 'connector', kind: 'service' }) }, { t: 'Plugins from Git', run: () => open({ name: 'connector', kind: 'plugin' }) }, { t: 'Device', run: () => open({ name: 'device' }) }]">Add</Menu></template>
