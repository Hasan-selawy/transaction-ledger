// The single place the app talks HTTP. Components and stores call the typed functions in
// api/auth.ts and api/transactions.ts, never fetch directly.

export interface FieldViolation {
  field: string
  message: string
}

/** RFC 9457 Problem Details as sent by the backend. */
export interface Problem {
  status: number
  title?: string
  detail?: string
  errors?: FieldViolation[]
}

export class ApiError extends Error {
  readonly status: number
  readonly problem: Problem

  constructor(problem: Problem) {
    super(problem.detail ?? problem.title ?? `Request failed (${problem.status})`)
    this.status = problem.status
    this.problem = problem
  }

  /** Field-level messages keyed by field name, for inline form errors. */
  get fieldErrors(): Record<string, string> {
    return Object.fromEntries((this.problem.errors ?? []).map((e) => [e.field, e.message]))
  }
}

interface AuthHooks {
  /** Returns a fresh access token, or null when the session cannot be renewed. */
  refresh: () => Promise<string | null>
  session: () => string | null
  onSessionExpired: () => void
}

// The access token lives only in this module's memory: never in localStorage, never in a cookie.
let accessToken: string | null = null
let authHooks: AuthHooks | null = null
let refreshInFlight: Promise<string | null> | null = null

export function setAccessToken(token: string | null) {
  accessToken = token
}

export function configureAuth(hooks: AuthHooks) {
  authHooks = hooks
}

interface RequestOptions {
  method?: 'GET' | 'POST'
  body?: unknown
  headers?: Record<string, string>
  /** Attach the bearer token and recover from a 401 with one refresh. Default true. */
  auth?: boolean
}

export interface ApiResponse<T> {
  data: T
  response: Response
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<ApiResponse<T>> {
  const { auth = true } = options
  const originalSession = authHooks?.session()
  let response = await send(path, options, auth)

  if (response.status === 401 && auth && authHooks && originalSession && originalSession === authHooks.session()) {
    // Concurrent 401s share one refresh call.
    refreshInFlight ??= authHooks.refresh().finally(() => (refreshInFlight = null))
    if ((await refreshInFlight) && originalSession === authHooks.session()) {
      response = await send(path, options, auth)
    }
    if (response.status === 401 && originalSession === authHooks.session()) {
      authHooks.onSessionExpired()
    }
  }

  if (auth && originalSession !== authHooks?.session()) throw new ApiError({ status: 401 })
  if (!response.ok) {
    throw new ApiError(await readProblem(response))
  }
  const data = response.status === 204 ? (undefined as T) : ((await response.json()) as T)
  return { data, response }
}

async function send(path: string, options: RequestOptions, auth: boolean): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json', ...options.headers }
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  if (auth && accessToken) headers.Authorization = `Bearer ${accessToken}`
  try {
    return await fetch(`/api${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      credentials: 'same-origin',
      signal: AbortSignal.timeout(15_000),
    })
  } catch {
    throw new ApiError({ status: 0, title: 'Network error', detail: 'Cannot reach the server. Check your connection and try again.' })
  }
}

async function readProblem(response: Response): Promise<Problem> {
  try {
    const body = (await response.json()) as Partial<Problem>
    return { ...body, status: response.status }
  } catch {
    return { status: response.status }
  }
}
