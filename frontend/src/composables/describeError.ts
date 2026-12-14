import { ApiError } from '../api/http'

export function describeError(error: unknown): string {
  if (!(error instanceof ApiError)) return 'The request failed. Try again.'
  switch (error.status) {
    case 0:
      return 'Cannot reach the server. Check your connection and try again.'
    case 401:
      return 'Your session has ended. Sign in again to continue.'
    case 403:
      return 'Your account doesn’t have permission for this request.'
    case 409:
      return 'The original entry was saved with different details. Check your history before starting a new transaction.'
    case 429:
      return 'Too many sign-in attempts. Wait a minute and try again.'
    case 422:
      return error.problem.detail ?? 'Check the highlighted fields.'
    default:
      return error.status >= 500
        ? 'The server couldn’t complete the request. Try again in a moment.'
        : (error.problem.detail ?? 'The request could not be completed.')
  }
}
