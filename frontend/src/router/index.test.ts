// @vitest-environment jsdom
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useAuthStore } from '../stores/auth'
import { router } from './index'

vi.mock('../views/LoginView.vue', () => ({ default: { name: 'LoginView' } }))
vi.mock('../views/TransactionsView.vue', () => ({ default: { name: 'TransactionsView' } }))

beforeEach(() => { setActivePinia(createPinia()) })
afterEach(() => { vi.restoreAllMocks() })

it('preserves a filtered history link when a guest must sign in', async () => {
  const auth = useAuthStore()
  const restore = vi.spyOn(auth, 'restore').mockImplementation(async () => { auth.status = 'anonymous' })
  const path = '/transactions?currency=EUR&page=2'
  await router.push(path)
  expect(restore).toHaveBeenCalledOnce()
  expect(router.currentRoute.value.name).toBe('login')
  expect(router.currentRoute.value.query.redirect).toBe(path)
})

it('sends a signed-in user away from the login page', async () => {
  const auth = useAuthStore()
  auth.status = 'authenticated'
  await router.push('/login')
  expect(router.currentRoute.value.name).toBe('transactions')
})
