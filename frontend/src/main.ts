import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { createPinia } from 'pinia'
import { createApp, watch } from 'vue'
import App from './App.vue'
import { ApiError, configureAuth } from './api/http'
import { router } from './router'
import { useAuthStore } from './stores/auth'
import './style.css'

const app = createApp(App)
const pinia = createPinia()
app.use(pinia)
app.use(router)

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      // Retrying cannot fix auth or validation failures; only retry transient ones.
      retry: (count, error) => count < 2 && (!(error instanceof ApiError) || error.status === 0 || error.status >= 500),
    },
  },
})
app.use(VueQueryPlugin, { queryClient })

const auth = useAuthStore(pinia)
watch(() => auth.status, (status, previous) => {
  if (previous !== 'authenticated' || status !== 'anonymous') return
  queryClient.clear()
  const route = router.currentRoute.value
  if (route.meta.requiresAuth) void router.replace({ name: 'login', query: { redirect: route.fullPath } })
}, { flush: 'sync' })

configureAuth({
  session: () => auth.sessionId,
  refresh: () => auth.renew(),
  onSessionExpired: () => auth.expire(),
})

app.mount('#app')
