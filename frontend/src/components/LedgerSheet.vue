<script setup lang="ts">
import { PhArrowClockwise, PhPlus, PhWarningOctagon } from '@phosphor-icons/vue'
import type { SortDirection, SortField, Transaction } from '../api/transactions'
import { formatAmount, formatDate, formatIban, formatTime } from '../lib/format'
import SortHeader from './SortHeader.vue'

defineProps<{
  rows: Transaction[]
  loading: boolean
  error: string | null
  filtered: boolean
  sortBy: SortField
  direction: SortDirection
  highlightId: string | null
  feedKey: string
}>()
const emit = defineEmits<{ sort: [field: SortField]; retry: []; create: []; clearFilter: [] }>()

const banded = (i: number) => Math.floor(i / 2) % 2 === 1
</script>

<template>
  <table class="hidden w-full border-collapse text-sm lg:table">
    <caption class="sr-only">
      Your transactions
    </caption>
    <thead class="border-b border-rule text-[13px] text-ink-muted">
      <tr>
        <SortHeader field="createdAt" label="Date" :sort-by="sortBy" :direction="direction" @sort="emit('sort', $event)" />
        <th scope="col" class="px-4 py-3 text-left font-medium">Description</th>
        <th scope="col" class="px-4 py-3 text-left font-medium">Counterparty IBAN</th>
        <th scope="col" class="px-4 py-3 text-left font-medium">Currency</th>
        <SortHeader field="amount" label="Amount" align="end" :sort-by="sortBy" :direction="direction" @sort="emit('sort', $event)" />
      </tr>
    </thead>
    <tbody v-if="loading && rows.length === 0">
      <tr v-for="i in 8" :key="i" :class="banded(i - 1) ? 'bg-band' : ''">
        <td v-for="w in ['w-24', 'w-40', 'w-56', 'w-10', 'w-20 ml-auto']" :key="w" class="px-4 py-3.5">
          <div class="h-3.5 animate-pulse rounded bg-rule/70 motion-reduce:animate-none" :class="w" />
        </td>
      </tr>
    </tbody>
    <tbody v-else :key="feedKey" class="sheet-feed">
      <tr
        v-for="(tx, i) in rows"
        :key="tx.id"
        class="transition-colors hover:bg-band-strong/60"
        :class="[banded(i) ? 'bg-band' : '', tx.id === highlightId ? 'entry-landed' : '']"
      >
        <td class="px-4 py-3 whitespace-nowrap">
          <span class="text-ink tabular-nums">{{ formatDate(tx.createdAt) }}</span>
          <span class="figures block text-[12px] text-ink-muted xl:ml-2 xl:inline">{{ formatTime(tx.createdAt) }}</span>
        </td>
        <td class="max-w-[18rem] wrap-anywhere px-4 py-3 text-ink" :title="tx.description">{{ tx.description }}</td>
        <td class="figures px-4 py-3 text-[13px] text-ink-muted xl:whitespace-nowrap">{{ formatIban(tx.counterpartyIban) }}</td>
        <td class="figures px-4 py-3 text-[13px] text-ink-muted">{{ tx.currency }}</td>
        <td class="figures px-4 py-3 text-right text-[15px] font-medium whitespace-nowrap text-ink">
          {{ formatAmount(tx.amount) }}
        </td>
      </tr>
    </tbody>
  </table>

  <ul v-if="!loading || rows.length" :key="`m-${feedKey}`" class="sheet-feed lg:hidden">
    <li
      v-for="(tx, i) in rows"
      :key="tx.id"
      class="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-2 gap-y-1 px-4 py-3.5 sm:gap-x-4"
      :class="[banded(i) ? 'bg-band' : '', tx.id === highlightId ? 'entry-landed' : '']"
    >
      <span class="wrap-anywhere font-medium text-ink max-sm:col-span-full">{{ tx.description }}</span>
      <span class="figures text-right font-medium whitespace-nowrap text-ink max-sm:col-start-2 max-sm:row-start-1 max-sm:text-[15px]">
        {{ formatAmount(tx.amount) }} <span class="text-[12px] text-ink-muted">{{ tx.currency }}</span>
      </span>
      <span class="figures wrap-anywhere text-[12px] text-ink-muted max-sm:col-span-full">{{ formatIban(tx.counterpartyIban) }}</span>
      <span class="text-[12px] text-ink-muted tabular-nums max-sm:col-start-1 max-sm:row-start-1 sm:text-right">
        {{ formatDate(tx.createdAt) }}
      </span>
    </li>
  </ul>
  <ul v-else class="lg:hidden" aria-hidden="true">
    <li v-for="i in 6" :key="i" class="space-y-2 px-4 py-4" :class="banded(i - 1) ? 'bg-band' : ''">
      <div class="h-3.5 w-2/3 animate-pulse rounded bg-rule/70 motion-reduce:animate-none" />
      <div class="h-3 w-1/2 animate-pulse rounded bg-rule/70 motion-reduce:animate-none" />
    </li>
  </ul>

  <div v-if="error && rows.length === 0" class="flex flex-col items-center gap-3 px-6 py-16 text-center" role="alert">
    <PhWarningOctagon :size="28" weight="duotone" class="text-vermilion" aria-hidden="true" />
    <p class="text-ink">{{ error }}</p>
    <button type="button" class="btn-quiet" @click="emit('retry')">
      <PhArrowClockwise :size="16" aria-hidden="true" />
      Try again
    </button>
  </div>

  <div v-else-if="!loading && rows.length === 0" class="flex flex-col items-center gap-3 px-6 py-16 text-center">
    <template v-if="filtered">
      <p class="font-medium text-ink">No transactions match these filters.</p>
      <button type="button" class="btn-quiet mt-1" @click="emit('clearFilter')">Clear filters</button>
    </template>
    <template v-else>
      <p class="font-medium text-ink">No transactions yet.</p>
      <button type="button" class="btn-primary mt-1" @click="emit('create')">
        <PhPlus :size="16" weight="bold" aria-hidden="true" />
        New transaction
      </button>
    </template>
  </div>
</template>
