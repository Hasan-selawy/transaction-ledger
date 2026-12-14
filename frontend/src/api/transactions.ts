import { normalizeIban, type TransactionDraft } from '../lib/validation'
import { request } from './http'

export interface Transaction {
  id: string
  /** Includes the currency's trailing zeros. */
  amount: string
  currency: string
  description: string
  counterpartyIban: string
  createdAt: string
}

export interface Page<T> {
  content: T[]
  page: number
  size: number
  totalElements: number
  totalPages: number
}

export type SortField = 'createdAt' | 'amount'
export type SortDirection = 'asc' | 'desc'

export interface TransactionQuery {
  page: number
  size: number
  sortBy: SortField
  direction: SortDirection
  currency?: string
  /** Inclusive ISO instant. */
  from?: string
  /** Exclusive ISO instant. */
  to?: string
}

export async function listTransactions(query: TransactionQuery): Promise<Page<Transaction>> {
  const params = new URLSearchParams({
    page: String(query.page),
    size: String(query.size),
    sortBy: query.sortBy,
    direction: query.direction,
  })
  if (query.from) params.set('from', query.from)
  if (query.to) params.set('to', query.to)
  if (query.currency) params.set('currency', query.currency)
  return (await request<Page<Transaction>>(`/transactions?${params}`)).data
}

export async function createTransaction(draft: TransactionDraft, idempotencyKey: string): Promise<Transaction> {
  const body = {
    amount: draft.amount.trim(),
    currency: draft.currency,
    description: draft.description.trim(),
    counterpartyIban: normalizeIban(draft.counterpartyIban),
  }
  const headers = { 'Idempotency-Key': idempotencyKey }
  return (await request<Transaction>('/transactions', { method: 'POST', body, headers })).data
}
