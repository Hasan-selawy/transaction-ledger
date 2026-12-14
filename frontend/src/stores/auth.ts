import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import * as authApi from '../api/auth'
import { ApiError, setAccessToken } from '../api/http'
import { randomKey } from '../lib/format'
import { useToasts } from '../composables/useToasts'

type Status = 'unknown' | 'authenticated' | 'anonymous'
const SIGN_OUT_PENDING = 'ledger.logoutPending'
const SESSION_CHANGE = 'ledger.sessionChange'

// Serialize cookie updates across tabs when Web Locks are available.
function withCookieLock<T>(action: () => Promise<T>): Promise<T> {
  return navigator.locks ? navigator.locks.request('ledger.auth', action) : action()
}

export const useAuthStore = defineStore('auth', () => {
  const status = ref<Status>('unknown')
  const username = ref<string | null>(null)
  const userId = ref<string | null>(null)
  const sessionId = ref<string | null>(null)
  const isAuthenticated = computed(() => status.value === 'authenticated')
  const logoutPending = ref(localStorage.getItem(SIGN_OUT_PENDING) === '1')
  let timer: ReturnType<typeof setTimeout> | undefined
  let renewing: Promise<string | null> | null = null
  let epoch = 0
  let lastActivity = Date.now()
  const toasts = useToasts()

  function clear() {
    epoch++
    clearTimeout(timer)
    setAccessToken(null)
    username.value = userId.value = sessionId.value = null
    status.value = 'anonymous'
  }

  function apply(session: authApi.Session) {
    setAccessToken(session.accessToken)
    username.value = session.username
    userId.value = session.userId
    sessionId.value = session.sessionId
    status.value = 'authenticated'
    clearTimeout(timer)
    const delay = Date.parse(session.expiresAt) - Date.now() - 60_000
    timer = setTimeout(() => void renew(), Math.max(delay, 5_000))
  }

  function expire() {
    if (isAuthenticated.value) toasts.info('Your session has ended. Sign in again to continue.')
    clear()
  }

  // Only change notifications and a pending sign-out flag go into storage.
  window.addEventListener('storage', (event) => {
    if (event.key === SIGN_OUT_PENDING) logoutPending.value = event.newValue === '1'
    if (event.key === SESSION_CHANGE) expire()
  })
  for (const event of ['pointerdown', 'keydown', 'scroll']) {
    window.addEventListener(event, () => { lastActivity = Date.now() }, { passive: true })
  }

  async function login(name: string, password: string) {
    const version = ++epoch
    const session = await withCookieLock(() => authApi.login(name, password))
    if (version !== epoch) throw new ApiError({ status: 401 })
    lastActivity = Date.now()
    localStorage.removeItem(SIGN_OUT_PENDING)
    logoutPending.value = false
    apply(session)
    localStorage.setItem(SESSION_CHANGE, randomKey())
  }

  async function refresh(version: number): Promise<string | null> {
    if (version !== epoch || logoutPending.value) return null
    try {
      const session = await authApi.refresh()
      if (version !== epoch) return null
      if (isAuthenticated.value && (userId.value !== session.userId || sessionId.value !== session.sessionId)) {
        expire()
        return null
      }
      apply(session)
      return session.accessToken
    } catch (error) {
      if (version === epoch) {
        if (!(error instanceof ApiError && error.status === 401)) {
          toasts.error('Could not verify your session. Reconnect and sign in again.')
          clear()
        } else expire()
      }
      return null
    }
  }

  function renew(): Promise<string | null> {
    if (status.value === 'anonymous') return Promise.resolve(null)
    if (isAuthenticated.value && Date.now() - lastActivity >= 30 * 60_000) {
      void logout()
      return Promise.resolve(null)
    }
    const version = epoch
    renewing ??= withCookieLock(() => refresh(version)).finally(() => { renewing = null })
    return renewing
  }

  async function restore() {
    if (logoutPending.value) clear()
    else await renew()
  }

  async function logout() {
    clear()
    logoutPending.value = true
    localStorage.setItem(SIGN_OUT_PENDING, '1')
    localStorage.setItem(SESSION_CHANGE, randomKey())
    try {
      await withCookieLock(authApi.logout)
      logoutPending.value = false
      localStorage.removeItem(SIGN_OUT_PENDING)
    } catch {
      toasts.error('This device is locked. Reconnect and retry sign out to end the server session.')
    }
  }

  return { status, username, userId, sessionId, isAuthenticated, logoutPending, login, renew, restore, logout, expire }
})
