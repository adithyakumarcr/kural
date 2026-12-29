<script setup>
// The role in the chat box: its sign and name, and a click opens all of them. Without one the quiet word "Role". In an agent's
// chat: the role the leading chat gave it, which can be kept when it was made up.
import { computed } from "vue"; import { S } from "./store.js"; import * as A from "./actions.js"; import * as R from "./roles.js"; import { Ic } from "../parts/index.js"; import Menu from "../kit/Menu.vue";
const p = defineProps({ c: Object, up: Boolean, name: String }), emit = defineEmits(["done"]), role = computed(() => p.c.role || (p.c.agent?.role && { id: "", sign: "person", color: 1, ...p.c.agent.role }) || null), listed = computed(() => role.value && (R.roleOf(role.value.id) || (p.c.parent && S.roles.find((r) => r.name === role.value.name && r.instructions === role.value.instructions)))), file = computed(() => listed.value?.from === "project"), gone = computed(() => !p.c.parent && !!role.value && R.away(role.value.id));
const keep = async () => { const r = await A.act("role.keep", { chat: p.c.id }); if (!r.ok) return; emit("done"); A.toast(`${role.value.name} is one of your roles now.`, () => A.settingsPage("Roles"), "Show"); }, show = () => { R.begin(listed.value, file.value); A.settingsPage("Roles"); };
const items = computed(() => (p.c.parent ? [listed.value ? { t: file.value ? "Make a copy of this role..." : "Change this role...", run: show } : { t: "Keep this role", s: "It was made up for this agent", run: keep }]
  : [...(gone.value ? [{ cap: `${role.value.name} ${R.lostHow(role.value.id)}. This chat keeps it until you take another.` }] : []), { t: "No role", s: "Kural as always", i: "minus", on: !role.value, run: () => { R.choose(p.c, ""); emit("done"); } }, ...R.rows(p.c.project || S.projectId, (id) => R.choose(p.c, id, () => emit("done")), role.value?.id), "-", { t: "New role...", run: R.make }, { t: "All roles...", run: () => A.settingsPage("Roles") }]));
</script>
<template>
  <Menu v-if="role || !c.parent" class="rolm" :name="name" :title="role ? `Role: ${role.name}${gone ? '. It ${R.lostHow(role.id)}. This chat keeps it' : ''}` : 'Role'" :up="up" :width="320" :cls="role ? 'btn q rol' : 'btn q rol none'" :items="items"><Ic v-if="role" :n="role.sign" :s="14" :style="{ color: R.colorOf(role.color) }" /><Ic v-else class="nope" n="person" :s="14" /><span class="ell ronm">{{ role ? role.name : "Role" }}</span><span v-if="gone" class="s3 ronm del">{{ R.lostHow(role.id, true) }}</span></Menu>
</template>
<style scoped>
.del{flex:none}.rolm>:deep(.rol){max-width:min(100%,220px);min-width:0}:deep(.none){color:var(--t3)}.nope{display:none}
/* a narrow box: only the sign. The name is in its title, at the chat's tab and beside the answers */@container bx (max-width:340px){.ronm{display:none}.nope{display:block}}
</style>
