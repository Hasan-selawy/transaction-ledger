<script setup lang="ts">
import { PhSpinnerGap, PhWarningOctagon, PhX } from '@phosphor-icons/vue'
import { nextTick, ref, watch } from 'vue'
import { ApiError } from '../api/http'
import type { Transaction } from '../api/transactions'
import { describeError } from '../composables/describeError'
import { isSaveUnconfirmed, useCreateTransaction } from '../composables/useTransactions'
import { randomKey } from '../lib/format'
import type { FieldErrors, TransactionDraft } from '../lib/validation'
import TransactionForm from './TransactionForm.vue'

const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ created: [transaction: Transaction] }>()

const dialog = ref<HTMLDialogElement | null>(null)
const formKey = ref(0)
const serverErrors = ref<FieldErrors>({})
const failure = ref<string | null>(null)
const unconfirmed = ref(false)
const create = useCreateTransaction()

// If the save succeeded but the reply got lost, the next click must use the same key.
let idempotencyKey = randomKey()

watch(open, async (isOpen) => {
  await nextTick()
  if (isOpen && !dialog.value?.open) {
    dialog.value?.showModal()
    if (!unconfirmed.value) document.getElementById('tx-amount')?.focus()
  } else if (!isOpen && dialog.value?.open) {
    dialog.value.close()
  }
})

function reset() {
  unconfirmed.value = false
  serverErrors.value = {}
  failure.value = null
  idempotencyKey = randomKey()
  formKey.value++
}

async function startNewEntry() {
  reset()
  await nextTick()
  document.getElementById('tx-amount')?.focus()
}

function close() {
  if (create.isPending.value) return
  open.value = false
  if (!unconfirmed.value) reset()
}

async function submit(draft: TransactionDraft) {
  if (create.isPending.value) return
  if (!navigator.onLine) {
    failure.value = 'You’re offline. Reconnect before recording this transaction.'
    return
  }
  failure.value = null
  serverErrors.value = {}
  try {
    const transaction = await create.mutateAsync({ draft, idempotencyKey })
    if (!dialog.value) return
    open.value = false
    reset()
    emit('created', transaction)
  } catch (error) {
    if (!dialog.value) return
    if (error instanceof ApiError && error.status === 422) {
      serverErrors.value = error.fieldErrors
    }
    if (isSaveUnconfirmed(error)) {
      unconfirmed.value = true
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
        <h2 id="new-transaction-title" class="text-lg font-semibold tracking-[-0.02em]">
          {{ unconfirmed ? 'Unconfirmed transaction' : 'New transaction' }}
        </h2>
        <button type="button" class="-mr-2 rounded-md p-2 text-ink-muted transition-colors hover:bg-band hover:text-ink" aria-label="Close" @click="close">
          <PhX :size="18" aria-hidden="true" />
        </button>
      </header>

      <div class="flex-1 overflow-y-auto px-6 py-6">
        <div v-if="unconfirmed" role="alert" class="mb-5 rounded-md bg-vermilion-wash px-3.5 py-3 text-sm text-ink">
          <p>We couldn’t confirm the save. History may be out of date. Retry with these same details to avoid a duplicate.</p>
          <p class="mt-2">
            For a separate transaction,
            <button type="button" class="font-semibold underline" :disabled="create.isPending.value" @click="startNewEntry">Start new entry</button>.
          </p>
        </div>
        <div v-if="failure" role="alert" class="mb-5 flex items-start gap-2.5 rounded-md bg-vermilion-wash px-3.5 py-3 text-sm text-ink">
          <PhWarningOctagon :size="18" weight="duotone" class="mt-px shrink-0 text-vermilion" aria-hidden="true" />
          {{ failure }}
        </div>
        <fieldset :disabled="create.isPending.value || unconfirmed" class="min-w-0">
          <TransactionForm :key="formKey" v-model:server-errors="serverErrors" @submit="submit" />
        </fieldset>
        <p class="mt-5 text-[13px] text-ink-muted">
          Once recorded, this entry can’t be edited or deleted.
        </p>
      </div>

      <footer class="flex flex-col-reverse gap-2 border-t-2 border-dashed border-perforation px-6 py-4 sm:flex-row sm:justify-end">
        <button type="button" class="btn-quiet" :disabled="create.isPending.value" @click="close">
          {{ unconfirmed ? 'Check history' : 'Cancel' }}
        </button>
        <button type="submit" form="new-transaction-form" class="btn-primary" :disabled="create.isPending.value">
          <PhSpinnerGap v-if="create.isPending.value" :size="18" class="animate-spin motion-reduce:animate-none" aria-hidden="true" />
          {{ create.isPending.value ? 'Recording' : unconfirmed ? 'Retry save' : 'Record transaction' }}
        </button>
      </footer>
    </div>
  </dialog>
</template>
