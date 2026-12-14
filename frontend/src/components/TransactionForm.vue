<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { CURRENCIES, MAX_DESCRIPTION, minorUnits, validateDraft, type FieldErrors, type TransactionDraft } from '../lib/validation'
import FormField from './FormField.vue'

const serverErrors = defineModel<FieldErrors>('serverErrors', { default: () => ({}) })
const emit = defineEmits<{ submit: [draft: TransactionDraft] }>()

const draft = reactive<TransactionDraft>({ amount: '', currency: 'EUR', description: '', counterpartyIban: '' })
const touched = reactive<Partial<Record<keyof TransactionDraft, boolean>>>({})
const attempted = ref(false)
const clientErrors = computed(() => validateDraft(draft))

function errorFor(field: keyof TransactionDraft): string | undefined {
  const local = attempted.value || touched[field] ? clientErrors.value[field] : undefined
  return local ?? serverErrors.value[field]
}

const amountPlaceholder = computed(() => {
  const units = minorUnits(draft.currency) ?? 2
  return units === 0 ? '0' : `0.${'0'.repeat(units)}`
})
const descriptionLength = computed(() => draft.description.trim().length)

const fields = ['amount', 'currency', 'counterpartyIban', 'description'] as const
for (const field of fields) {
  watch(() => draft[field], () => {
    if (serverErrors.value[field]) serverErrors.value = { ...serverErrors.value, [field]: undefined }
  })
}

function submit() {
  attempted.value = true
  const first = fields.find((field) => clientErrors.value[field])
  if (first) {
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

    <FormField id="tx-counterpartyIban" label="Counterparty IBAN" :error="errorFor('counterpartyIban')" hint="You can paste the IBAN with spaces.">
      <template #default="{ describedBy, invalid }">
        <input
          id="tx-counterpartyIban"
          v-model="draft.counterpartyIban"
          class="field-input figures uppercase placeholder:normal-case"
          autocomplete="off"
          autocapitalize="characters"
          spellcheck="false"
          maxlength="42"
          placeholder="DE89 3704 0044 0532 0130 00"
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
          placeholder="Invoice number or payment reference"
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
