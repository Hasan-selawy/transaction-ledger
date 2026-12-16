import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, type Ref } from 'vue'
import { ApiError } from '../api/http'
import { createTransaction, listTransactions, type TransactionQuery } from '../api/transactions'
import type { TransactionDraft } from '../lib/validation'
import { useAuthStore } from '../stores/auth'

const KEY = 'transactions'

export function useTransactionPage(query: Ref<TransactionQuery>, invalidRange: Ref<boolean>) {
  const auth = useAuthStore()
  return useQuery({
    enabled: computed(() => auth.isAuthenticated && !invalidRange.value),
    queryKey: computed(() => [KEY, auth.userId, auth.sessionId, query.value] as const),
    queryFn: () => listTransactions(query.value),
    placeholderData: (data, previous) => {
      if (!previous || previous.queryKey[2] !== auth.sessionId) return undefined
      const last = previous.queryKey[3]
      const { currency, from, to } = query.value
      return last.currency === currency && last.from === from && last.to === to ? data : undefined
    },
  })
}

export function isSaveUnconfirmed(error: unknown) {
  return !(error instanceof ApiError) || error.status === 0 || error.status === 408 || error.status >= 500
}

export function useCreateTransaction() {
  const queryClient = useQueryClient()
  return useMutation({
    // Never queue a financial write for automatic submission on reconnect.
    networkMode: 'always',
    retry: false,
    mutationFn: ({ draft, idempotencyKey }: { draft: TransactionDraft; idempotencyKey: string }) =>
      createTransaction(draft, idempotencyKey),
    onSettled: (_, error) => {
      // A lost response can hide a committed entry.
      if (!error || isSaveUnconfirmed(error)) {
        void queryClient.invalidateQueries({ queryKey: [KEY] })
      }
    },
  })
}
