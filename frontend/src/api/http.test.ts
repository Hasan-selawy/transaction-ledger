import { afterEach, expect, it, vi } from 'vitest'
import { configureAuth, request, setAccessToken } from './http'

afterEach(() => {
  setAccessToken(null)
  vi.unstubAllGlobals()
})

it('shares a refresh across simultaneous 401s and retries once with the new token', async () => {
  const refresh = vi.fn(async () => {
    setAccessToken('new')
    return 'new'
  })
  configureAuth({ session: () => 'one', refresh, onSessionExpired: vi.fn() })
  setAccessToken('old')
  const send = vi.fn(async (_url: string, options: RequestInit) =>
    new Headers(options.headers).get('Authorization') === 'Bearer new'
      ? Response.json({ ok: true })
      : new Response(null, { status: 401 }),
  )
  vi.stubGlobal('fetch', send)
  const results = await Promise.all([request('/transactions'), request('/transactions')])
  expect(results.map(r => r.data)).toEqual([{ ok: true }, { ok: true }])
  expect(refresh).toHaveBeenCalledOnce()
  expect(send).toHaveBeenCalledTimes(4)
})

it('does not replay a POST if the session changed during refresh', async () => {
  let session = 'first'
  const send = vi.fn(async () => new Response(null, { status: 401 }))
  vi.stubGlobal('fetch', send)
  const onSessionExpired = vi.fn()
  configureAuth({
    session: () => session,
    refresh: async () => { session = 'second'; return 'new' },
    onSessionExpired,
  })
  await expect(request('/transactions', { method: 'POST', body: {} })).rejects.toMatchObject({ status: 401 })
  expect(send).toHaveBeenCalledOnce()
  expect(onSessionExpired).not.toHaveBeenCalled()
})

it('returns field errors without retrying validation failures', async () => {
  const send = vi.fn(async () => Response.json({
    errors: [{ field: 'currency', message: 'Invalid currency' }],
  }, { status: 422 }))
  vi.stubGlobal('fetch', send)
  await expect(request('/transactions')).rejects.toMatchObject({
    status: 422, fieldErrors: { currency: 'Invalid currency' },
  })
  expect(send).toHaveBeenCalledOnce()
})
