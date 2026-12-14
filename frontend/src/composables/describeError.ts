import { ApiError } from '../api/http'

/** Plain-language message for an API failure, by status. */
export function describeError(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Something unexpected happened. Please try again.'
  switch (error.status) {
    case 0:
      return 'Cannot reach the server. Check your connection and try again.'
    case 401:
      return 'Your session has ended. Sign in again to continue.'
    case 403:
      return 'You do not have access to this.'
    case 409:
      return 'An earlier transaction used this reference. Check your history before starting another.'
    case 429:
      return 'Too many sign-in attempts. Wait a minute and try again.'
    case 422:
      return error.problem.detail ?? 'Some details need fixing.'
    default:
      return error.status >= 500
        ? 'The server could not complete the request. Please try again.'
        : (error.problem.detail ?? 'The request could not be completed.')
  }
}
