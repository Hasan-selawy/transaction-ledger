// @vitest-environment jsdom
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import * as api from '../api/auth'
import { useAuthStore } from './auth'

const session: api.Session = {
  username: 'alice', userId: 'a', sessionId: 'one', tokenType: 'Bearer',
  accessToken: 'short-lived', expiresAt: new Date(Date.now() + 900_000).toISOString(),
}

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  setActivePinia(createPinia())
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

it('shares pending renewals and rejects a response for a different session', async () => {
  vi.spyOn(api, 'login').mockResolvedValue(session)
  const refresh = vi.spyOn(api, 'refresh').mockResolvedValue({ ...session, sessionId: 'two' })
  const auth = useAuthStore()
  await auth.login('alice', 'test')
  expect(auth.isAuthenticated).toBe(true)
  expect(JSON.stringify(localStorage)).not.toContain(session.accessToken)
  await Promise.all([auth.renew(), auth.renew()])
  expect(refresh).toHaveBeenCalledOnce()
  expect(auth.status).toBe('anonymous')
  expect(auth.userId).toBeNull()
})

it('keeps a failed logout locked across reloads until the server confirms it', async () => {
  const logout = vi.spyOn(api, 'logout').mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined)
  const refresh = vi.spyOn(api, 'refresh')
  const auth = useAuthStore()
  await auth.logout()
  expect(auth.logoutPending).toBe(true)
  const restored = useAuthStore(createPinia())
  await restored.restore()
  expect(refresh).not.toHaveBeenCalled()
  expect(restored.status).toBe('anonymous')
  await restored.logout()
  expect(logout).toHaveBeenCalledTimes(2)
  expect(restored.logoutPending).toBe(false)
  expect(localStorage.getItem('ledger.logoutPending')).toBeNull()
})

it('does not restore a late refresh after sign-out', async () => {
  let finish!: (value: api.Session) => void
  const pending = new Promise<api.Session>(resolve => { finish = resolve })
  vi.spyOn(api, 'refresh').mockReturnValue(pending)
  vi.spyOn(api, 'logout').mockResolvedValue(undefined)
  const auth = useAuthStore()
  const restoring = auth.restore()
  await auth.logout()
  finish(session)
  await restoring
  expect(auth.isAuthenticated).toBe(false)
  expect(auth.sessionId).toBeNull()
})
