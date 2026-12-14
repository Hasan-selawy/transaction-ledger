<script setup lang="ts">
import { PhSpinnerGap, PhWarningOctagon, PhX } from '@phosphor-icons/vue'
import { nextTick, onUnmounted, ref, watch } from 'vue'
import { ApiError } from '../api/http'
import type { Transaction } from '../api/transactions'
import { describeError } from '../composables/describeError'
import { useCreateTransaction } from '../composables/useTransactions'
import { randomKey } from '../lib/format'
import type { FieldErrors, TransactionDraft } from '../lib/validation'
import TransactionForm from './TransactionForm.vue'

const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ created: [transaction: Transaction] }>()

const dialog = ref<HTMLDialogElement | null>(null)
const formKey = ref(0)
const serverErrors = ref<FieldErrors>({})
const failure = ref<string | null>(null)
const create = useCreateTransaction()

// Only an exact retry is safe after a lost response. A conflict rules out even that.
const mode = ref<'editing' | 'retry' | 'conflict'>('editing')
let idempotencyKey = randomKey()
let disposed = false
onUnmounted(() => { disposed = true })

watch(open, async (isOpen) => {
  await nextTick()
  if (isOpen && !dialog.value?.open) {
    dialog.value?.showModal()
    document.getElementById('tx-amount')?.focus()
  } else if (!isOpen && dialog.value?.open) {
    dialog.value.close()
  }
})

function reset() {
  serverErrors.value = {}
  failure.value = null
  mode.value = 'editing'
  idempotencyKey = randomKey()
  formKey.value++
}

function close() {
  if (create.isPending.value) return
  open.value = false
  if (mode.value === 'editing') reset()
}

async function submit(draft: TransactionDraft) {
  if (create.isPending.value || mode.value === 'conflict') return
  if (!navigator.onLine) {
    failure.value = 'You’re offline. Reconnect before recording this transaction.'
    return
  }
  failure.value = null
  serverErrors.value = {}
  try {
    const transaction = await create.mutateAsync({ draft, idempotencyKey })
    if (disposed) return
    open.value = false
    reset()
    emit('created', transaction)
  } catch (error) {
    if (disposed) return
    if (!(error instanceof ApiError) || error.status === 0 || error.status >= 500) {
      mode.value = 'retry'
      failure.value = 'This transaction may already be recorded. Check your history or retry with the same details.'
    } else if (error.status === 409) {
      mode.value = 'conflict'
      failure.value = describeError(error)
    } else if (error.status === 422) {
      serverErrors.value = error.fieldErrors as FieldErrors
      failure.value = 'Check the highlighted fields.'
    } else if (error.status === 401) {
      open.value = false
    } else {
      failure.value = describeError(error)
    }
  }
}
</script>

<template>
  <dialog
    ref="dialog"
    class="drawer fixed inset-y-0 right-0 left-auto m-0 h-[100dvh] max-h-none w-full max-w-[30rem] bg-paper p-0 text-ink shadow-sheet backdrop:bg-ink/25"
    aria-labelledby="new-transaction-title"
    @cancel.prevent="close"
    @close="open = false"
    @click.self="close"
  >
    <div class="flex h-full flex-col">
      <header class="flex items-center justify-between border-b border-rule px-6 py-4">
        <h2 id="new-transaction-title" class="text-lg font-semibold tracking-[-0.02em]">New transaction</h2>
        <button type="button" class="-mr-2 rounded-md p-2 text-ink-muted transition-colors hover:bg-band hover:text-ink" aria-label="Close" @click="close">
          <PhX :size="18" aria-hidden="true" />
        </button>
      </header>

      <div class="flex-1 overflow-y-auto px-6 py-6">
        <div v-if="failure" role="alert" class="mb-5 flex items-start gap-2.5 rounded-md bg-vermilion-wash px-3.5 py-3 text-sm text-ink">
          <PhWarningOctagon :size="18" weight="duotone" class="mt-px shrink-0 text-vermilion" aria-hidden="true" />
          {{ failure }}
        </div>
        <button v-if="mode !== 'editing'" class="btn-quiet mb-4 whitespace-normal" type="button" :disabled="create.isPending.value" @click="reset">
          I checked my history. Start a new transaction
        </button>
        <fieldset :disabled="create.isPending.value || mode !== 'editing'" class="min-w-0">
          <TransactionForm :key="formKey" v-model:server-errors="serverErrors" @submit="submit" />
        </fieldset>
        <p v-if="mode === 'editing'" class="mt-5 text-[13px] text-ink-muted">
          Once recorded, this entry can’t be edited or deleted.
        </p>
      </div>

      <footer class="flex flex-col-reverse gap-2 border-t-2 border-dashed border-perforation px-6 py-4 sm:flex-row sm:justify-end">
        <button type="button" class="btn-quiet" :disabled="create.isPending.value" @click="close">
          {{ mode === 'editing' ? 'Cancel' : 'Review history' }}
        </button>
        <button v-if="mode !== 'conflict'" type="submit" form="new-transaction-form" class="btn-primary" :disabled="create.isPending.value">
          <PhSpinnerGap v-if="create.isPending.value" :size="18" class="animate-spin motion-reduce:animate-none" aria-hidden="true" />
          {{ create.isPending.value ? 'Recording' : mode === 'retry' ? 'Retry original transaction' : 'Record transaction' }}
        </button>
      </footer>
    </div>
  </dialog>
</template>
