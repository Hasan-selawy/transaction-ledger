// @vitest-environment jsdom
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import * as api from '../api/auth'
import { useAuthStore } from './auth'

const session: api.Session = {
  username: 'alice', userId: 'a', sessionId: 'one', tokenType: 'Bearer',
  accessToken: 'short-lived', expiresAt: new Date(Date.now() + 900_000).toISOString(),
}

beforeEach(() => { setActivePinia(createPinia()) })
afterEach(() => { vi.restoreAllMocks() })

it('restores the session after a reload', async () => {
  vi.spyOn(api, 'refresh').mockResolvedValue(session)
  const auth = useAuthStore()
  await auth.renew()
  expect(auth.username).toBe('alice')
  expect(auth.isAuthenticated).toBe(true)
})

it('rejects a refresh for another session', async () => {
  vi.spyOn(api, 'login').mockResolvedValue(session)
  vi.spyOn(api, 'refresh').mockResolvedValue({ ...session, sessionId: 'two' })
  const auth = useAuthStore()
  await auth.login('alice', 'test')
  expect(await auth.renew()).toBeNull()
  expect(auth.userId).toBeNull()
})

it('lets the user retry sign out after a network error', async () => {
  vi.spyOn(api, 'login').mockResolvedValue(session)
  vi.spyOn(api, 'logout').mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined)
  const auth = useAuthStore()
  await auth.login('alice', 'test')
  await auth.logout()
  expect(auth.isAuthenticated).toBe(true)
  await auth.logout()
  expect(auth.isAuthenticated).toBe(false)
})

it('does not restore a late refresh after sign-out', async () => {
  let finish!: (value: api.Session) => void
  const pending = new Promise<api.Session>(resolve => { finish = resolve })
  vi.spyOn(api, 'refresh').mockReturnValue(pending)
  vi.spyOn(api, 'logout').mockResolvedValue(undefined)
  const auth = useAuthStore()
  const restoring = auth.renew()
  await auth.logout()
  finish(session)
  await restoring
  expect(auth.isAuthenticated).toBe(false)
  expect(auth.sessionId).toBeNull()
})
