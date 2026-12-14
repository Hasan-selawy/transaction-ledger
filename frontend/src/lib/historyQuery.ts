import type { LocationQuery, LocationQueryRaw } from 'vue-router'
import type { SortDirection, SortField, TransactionQuery } from '../api/transactions'
import { CURRENCIES } from './validation'

export const PAGE_SIZE = 20
const MAX_OFFSET = 2_147_483_647 // JPA accepts a signed int for the first row.

export interface HistoryFilters {
  page: number
  sortBy: SortField
  direction: SortDirection
  currency: string
  from: string
  to: string
}

function calendarDate(value: unknown): string {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return ''
  const date = new Date(value + 'T00:00:00Z')
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value) ? value : ''
}

export function readFilters(query: LocationQuery): HistoryFilters {
  const page = typeof query.page === 'string' ? Number(query.page) - 1 : 0
  return {
    page: Number.isInteger(page) && page >= 0 && page * PAGE_SIZE <= MAX_OFFSET ? page : 0,
    sortBy: query.sort === 'amount' ? 'amount' : 'createdAt',
    direction: query.dir === 'asc' ? 'asc' : 'desc',
    currency: typeof query.currency === 'string' && CURRENCIES.includes(query.currency) ? query.currency : '',
    from: calendarDate(query.from),
    to: calendarDate(query.to),
  }
}

export function urlQuery({ page, sortBy, direction, currency, from, to }: HistoryFilters): LocationQueryRaw {
  const query: LocationQueryRaw = {}
  if (page > 0) query.page = String(page + 1)
  if (sortBy !== 'createdAt') query.sort = sortBy
  if (direction !== 'desc') query.dir = direction
  if (currency) query.currency = currency
  if (from) query.from = from
  if (to) query.to = to
  return query
}

// Local days can last 23 or 25 hours. Advance the calendar before converting to UTC.
function midnight(date: string, daysLater = 0) {
  if (!date) return undefined
  const [year, month, day] = date.split('-').map(Number)
  return new Date(year, month - 1, day + daysLater).toISOString()
}

export function apiQuery(filters: HistoryFilters): TransactionQuery {
  return {
    ...filters,
    size: PAGE_SIZE,
    currency: filters.currency || undefined,
    from: midnight(filters.from),
    to: midnight(filters.to, 1),
  }
}
