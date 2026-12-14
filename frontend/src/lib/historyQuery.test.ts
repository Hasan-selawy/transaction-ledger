import { describe, expect, it } from 'vitest'
import { apiQuery, readFilters, urlQuery } from './historyQuery'

describe('transaction history links', () => {
  it('keeps page numbers one-based in the URL and zero-based in the API', () => {
    const link = { page: '3', sort: 'amount', dir: 'asc', from: '2026-01-01', currency: 'EUR' }
    const filters = readFilters(link)
    expect(urlQuery(filters)).toEqual(link)
    expect(apiQuery(filters)).toMatchObject({ page: 2, size: 20, sortBy: 'amount', direction: 'asc', currency: 'EUR' })
  })

  it('ignores impossible dates, duplicate bounds and pages outside the API range', () => {
    const filters = readFilters({ page: '107374184', from: '2026-02-29', to: ['2026-01-02', '2026-01-03'], currency: 'BAD!' })
    expect(urlQuery(filters)).toEqual({})
    expect(apiQuery(filters).currency).toBeUndefined()
  })

  it('includes all of the last local calendar day', () => {
    const query = apiQuery(readFilters({ from: '2026-03-08', to: '2026-03-08' }))
    expect(query.from).toBe(new Date(2026, 2, 8).toISOString())
    expect(query.to).toBe(new Date(2026, 2, 9).toISOString())
  })
})
