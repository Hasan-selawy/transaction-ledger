import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import * as api from '../api/auth'
import { setAccessToken } from '../api/http'
import { useToasts } from '../composables/useToasts'

export const useAuthStore = defineStore('auth', () => {
  const status = ref<'unknown' | 'authenticated' | 'anonymous'>('unknown')
  const username = ref<string | null>(null)
  const userId = ref<string | null>(null)
  const sessionId = ref<string | null>(null)
  const isAuthenticated = computed(() => status.value === 'authenticated')

  function setSession(session: api.Session | null) {
    setAccessToken(session?.accessToken ?? null)
    username.value = session?.username ?? null
    userId.value = session?.userId ?? null
    sessionId.value = session?.sessionId ?? null
    status.value = session ? 'authenticated' : 'anonymous'
  }

  async function login(name: string, password: string) {
    setSession(await api.login(name, password))
  }

  async function renew() {
    const previous = sessionId.value
    const session = await api.refresh().catch(() => null)
    if (previous !== sessionId.value || status.value === 'anonymous') return null
    // A different tab can replace the cookie while this tab still has a draft.
    if (previous && previous !== session?.sessionId) return expire()
    setSession(session)
    return session?.accessToken ?? null
  }

  function expire() {
    setSession(null)
    useToasts().info('Your session ended. Sign in again.')
    return null
  }

  async function logout() {
    try {
      await api.logout()
      setSession(null)
    } catch {
      useToasts().error('Couldn’t sign out. Check your connection and try again.')
    }
  }

  return { status, username, userId, sessionId, isAuthenticated, login, renew, logout, expire }
})
