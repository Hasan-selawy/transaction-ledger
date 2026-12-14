import { request } from './http'

export interface Session {
  userId: string
  sessionId: string
  accessToken: string
  tokenType: 'Bearer'
  expiresAt: string
  username: string
}

export async function login(username: string, password: string): Promise<Session> {
  return (await request<Session>('/auth/login', { method: 'POST', body: { username, password }, auth: false })).data
}

/** Uses the HttpOnly refresh cookie; the SPA never sees that token. */
export async function refresh(): Promise<Session> {
  return (await request<Session>('/auth/refresh', { method: 'POST', auth: false })).data
}

export async function logout(): Promise<void> {
  await request<void>('/auth/logout', { method: 'POST', auth: false })
}
