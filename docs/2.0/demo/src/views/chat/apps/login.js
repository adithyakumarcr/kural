// The log in page of cell-panel: the text before and after the fix of "Fix login on tablet"
export const LOGIN = "cell-panel/src/LoginForm.vue";
export const LOGIN_BEFORE = `<script setup>
import { ref } from "vue";
const name = ref(""), pin = ref("");
</script>

<template>
  <form class="login" @submit.prevent="$emit('login', name, pin)">
    <h1>Weld cell 1</h1>
    <label>Name <input v-model="name" /></label>
    <label>PIN <input v-model="pin" type="password" inputmode="numeric" /></label>
    <button>Log in</button>
  </form>
</template>

<style>
.login {
  display: flex;
  flex-direction: column;
  height: 100vh;
}
.login button {
  margin-top: auto;
}
</style>
`;
export const LOGIN_AFTER = LOGIN_BEFORE
  .replace(`const name = ref(""), pin = ref("");\n`, `const name = ref(""), pin = ref("");\n// the part of the page the keyboard leaves free\nconst height = ref(visualViewport.height);\nvisualViewport.addEventListener("resize", () => (height.value = visualViewport.height));\n`)
  .replace(`<form class="login"`, `<form class="login" :style="{ height: height + 'px' }"`).replace("  height: 100vh;\n", "");
