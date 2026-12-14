<script setup lang="ts">
import ToastStack from './components/ToastStack.vue'
import { useAuthStore } from './stores/auth'
const auth = useAuthStore()
</script>

<template>
  <RouterView v-if="!$route.meta.requiresAuth || auth.isAuthenticated" :key="auth.sessionId ?? 'guest'" />
  <ToastStack />
</template>
