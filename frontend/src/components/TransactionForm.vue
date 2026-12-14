<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { CURRENCIES, MAX_DESCRIPTION, minorUnits, validateDraft, type FieldErrors, type TransactionDraft } from '../lib/validation'
import FormField from './FormField.vue'

/** 422 field errors from the server, shown in the same slots as client errors. */
const serverErrors = defineModel<FieldErrors>('serverErrors', { default: () => ({}) })
const emit = defineEmits<{ submit: [draft: TransactionDraft] }>()

const draft = reactive<TransactionDraft>({ amount: '', currency: 'EUR', description: '', counterpartyIban: '' })
const touched = reactive<Partial<Record<keyof TransactionDraft, boolean>>>({})
const attempted = ref(false)
const clientErrors = computed(() => validateDraft(draft))

// Show a field's error once it was left or a submit was attempted; server errors always show.
function errorFor(field: keyof TransactionDraft): string | undefined {
  const local = attempted.value || touched[field] ? clientErrors.value[field] : undefined
  return local ?? serverErrors.value[field]
}

const amountPlaceholder = computed(() => {
  const units = minorUnits(draft.currency) ?? 2
  return units === 0 ? '0' : `0.${'0'.repeat(units)}`
})
const descriptionLength = computed(() => draft.description.trim().length)

// A server error describes the value that was sent; once the user edits the field it no longer applies.
watch(
  () => ({ ...draft }),
  (now, before) => {
    const stale = (Object.keys(now) as (keyof TransactionDraft)[]).filter((k) => now[k] !== before[k] && serverErrors.value[k])
    if (stale.length) serverErrors.value = Object.fromEntries(Object.entries(serverErrors.value).filter(([k]) => !stale.includes(k as keyof TransactionDraft)))
  },
)

function submit() {
  attempted.value = true
  if (Object.keys(clientErrors.value).length) {
    const first = (['amount', 'currency', 'counterpartyIban', 'description'] as const).find((f) => clientErrors.value[f])
    document.getElementById(`tx-${first}`)?.focus()
    return
  }
  emit('submit', { ...draft })
}
</script>

<template>
  <form id="new-transaction-form" class="flex flex-col gap-5" novalidate @submit.prevent="submit">
    <div class="grid grid-cols-[minmax(0,1fr)_7.5rem] gap-3">
      <FormField id="tx-amount" label="Amount" :error="errorFor('amount')">
        <template #default="{ describedBy, invalid }">
          <input
            id="tx-amount"
            v-model="draft.amount"
            class="field-input figures text-right text-lg"
            inputmode="decimal"
            autocomplete="off"
            :placeholder="amountPlaceholder"
            :aria-invalid="invalid"
            :aria-describedby="describedBy"
            @blur="touched.amount = true"
          />
        </template>
      </FormField>
      <FormField id="tx-currency" label="Currency" :error="errorFor('currency')">
        <template #default="{ describedBy, invalid }">
          <select
            id="tx-currency"
            v-model="draft.currency"
            class="field-input figures h-[2.95rem] text-base"
            :aria-invalid="invalid"
            :aria-describedby="describedBy"
            @blur="touched.currency = true"
          >
            <option v-for="code in CURRENCIES" :key="code" :value="code">{{ code }}</option>
          </select>
        </template>
      </FormField>
    </div>

    <FormField id="tx-counterpartyIban" label="Counterparty IBAN" :error="errorFor('counterpartyIban')" hint="Spaces are fine. We check the IBAN's check digits.">
      <template #default="{ describedBy, invalid }">
        <input
          id="tx-counterpartyIban"
          v-model="draft.counterpartyIban"
          class="field-input figures uppercase placeholder:normal-case"
          autocomplete="off"
          autocapitalize="characters"
          spellcheck="false"
          maxlength="42"
          placeholder="e.g. MT84 MALT 0110 0001 2345 MTLC AST0 01S"
          :aria-invalid="invalid"
          :aria-describedby="describedBy"
          @blur="touched.counterpartyIban = true"
        />
      </template>
    </FormField>

    <FormField id="tx-description" label="Description" :error="errorFor('description')">
      <template #default="{ describedBy, invalid }">
        <textarea
          id="tx-description"
          v-model="draft.description"
          class="field-input min-h-24 resize-y leading-relaxed"
          rows="3"
          :maxlength="MAX_DESCRIPTION + 20"
          :aria-invalid="invalid"
          :aria-describedby="describedBy ? `${describedBy} tx-description-count` : 'tx-description-count'"
          @blur="touched.description = true"
          @keydown.enter.prevent
        />
      </template>
    </FormField>
    <p
      id="tx-description-count"
      class="figures -mt-3 text-right text-[12px]"
      :class="descriptionLength > MAX_DESCRIPTION ? 'text-vermilion' : 'text-ink-muted'"
    >
      {{ descriptionLength }}/{{ MAX_DESCRIPTION }}
    </p>
  </form>
</template>
