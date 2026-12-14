import type { TransactionDraft } from '../lib/validation'
import { normalizeIban } from '../lib/validation'
import { request } from './http'

export interface Transaction {
  id: string
  /** Exact decimal string, e.g. "1250.00". Never parsed into a float. */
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
  return (await request<Page<Transaction>>(`/transactions?${params}`)).data
}

export async function createTransaction(draft: TransactionDraft, idempotencyKey: string): Promise<Transaction> {
  const body = {
    amount: draft.amount.trim(),
    currency: draft.currency,
    description: draft.description.trim(),
    counterpartyIban: normalizeIban(draft.counterpartyIban),
  }
  return (await request<Transaction>('/transactions', { method: 'POST', body, headers: { 'Idempotency-Key': idempotencyKey } })).data
}
