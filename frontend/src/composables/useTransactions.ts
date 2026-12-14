import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, type Ref } from 'vue'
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
    // Keep the current sheet on screen while the next page loads, so the table never collapses.
    placeholderData: (data, prev) => prev?.queryKey[2] === auth.sessionId ? data : undefined,
  })
}

export function useCreateTransaction() {
  const queryClient = useQueryClient()
  return useMutation({
    // Never queue a financial write for automatic submission on reconnect.
    networkMode: 'always',
    retry: false,
    mutationFn: ({ draft, idempotencyKey }: { draft: TransactionDraft; idempotencyKey: string }) =>
      createTransaction(draft, idempotencyKey),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [KEY] })
    },
  })
}
