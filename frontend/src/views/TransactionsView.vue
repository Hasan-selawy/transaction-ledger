<script setup lang="ts">
import { PhPlus } from '@phosphor-icons/vue'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { SortDirection, SortField, Transaction } from '../api/transactions'
import AppHeader from '../components/AppHeader.vue'
import DateRangeFilter from '../components/DateRangeFilter.vue'
import LedgerSheet from '../components/LedgerSheet.vue'
import NewTransactionDrawer from '../components/NewTransactionDrawer.vue'
import SheetPager from '../components/SheetPager.vue'
import { describeError } from '../composables/describeError'
import { useToasts } from '../composables/useToasts'
import { useTransactionPage } from '../composables/useTransactions'
import { formatDate } from '../lib/format'
import { apiQuery, PAGE_SIZE, readFilters, urlQuery, type HistoryFilters } from '../lib/historyQuery'
import { CURRENCIES } from '../lib/validation'

const route = useRoute()
const router = useRouter()
const toasts = useToasts()

const state = computed(() => readFilters(route.query))
const query = computed(() => apiQuery(state.value))
const invalidRange = computed(() => Boolean(state.value.to && state.value.from > state.value.to))

function update(patch: Partial<HistoryFilters>, replace = false) {
  const query = urlQuery({ ...state.value, ...patch })
  return replace ? router.replace({ query }) : router.push({ query })
}

const list = useTransactionPage(query, invalidRange)
const rows = computed(() => list.data.value?.content ?? [])
const errorMessage = computed(() => (list.error.value ? describeError(list.error.value) : null))
const filtered = computed(() => Boolean(state.value.from || state.value.to || state.value.currency))

watch(list.data, (data) => {
  if (data && data.totalPages > 0 && state.value.page >= data.totalPages) {
    void update({ page: data.totalPages - 1 }, true)
  }
})

watch(list.error, (error) => {
  if (error && rows.value.length > 0) toasts.error(describeError(error))
})

function sort(field: SortField) {
  const descending = state.value.sortBy === field && state.value.direction === 'desc'
  update({ sortBy: field, direction: descending ? 'asc' : 'desc', page: 0 })
}

function changeSort(event: Event) {
  const value = (event.target as HTMLSelectElement).value
  const [sortBy, direction] = value.split(':') as [SortField, SortDirection]
  update({ sortBy, direction, page: 0 })
}

function clearDates() {
  update({ from: '', to: '', page: 0 })
}

const dateFrom = computed({ get: () => state.value.from, set: (from: string) => update({ from, page: 0 }) })
const dateTo = computed({ get: () => state.value.to, set: (to: string) => update({ to, page: 0 }) })
const currency = computed({
  get: () => state.value.currency,
  set: (currency: string) => update({ currency, page: 0 }),
})

const drawerOpen = ref(false)
const highlightId = ref<string | null>(null)

function onCreated(tx: Transaction) {
  const { from, to, currency } = query.value
  const created = Date.parse(tx.createdAt)
  const outsideFilter = (currency && currency !== tx.currency)
    || (from && created < Date.parse(from)) || (to && created >= Date.parse(to))
  update({ page: 0, sortBy: 'createdAt', direction: 'desc' })
  highlightId.value = tx.id
  setTimeout(() => (highlightId.value = null), 2500)
  toasts.success(outsideFilter
    ? `Recorded in ${tx.currency} on ${formatDate(tx.createdAt)}. Clear filters to see it.`
    : 'Transaction recorded.')
}

const sheet = ref<HTMLElement>()
watch(() => state.value.page, () => {
  sheet.value?.focus({ preventScroll: true })
  sheet.value?.scrollIntoView({ block: 'start' })
}, { flush: 'post' })

</script>

<template>
  <div class="min-h-[100dvh]">
    <AppHeader />

    <main class="mx-auto max-w-[1400px] px-0 pt-6 pb-16 sm:px-6 sm:pt-8 lg:px-10">
      <div class="flex flex-col gap-5 px-4 sm:px-0 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <h1 class="text-[26px] leading-tight font-semibold tracking-[-0.025em] text-ink">Transactions</h1>
          <p class="mt-1 text-sm text-ink-muted">
            <template v-if="invalidRange">Check the date range.</template>
            <template v-else-if="list.data.value">
              <span class="figures">{{ list.data.value.totalElements }}</span>
              {{ list.data.value.totalElements === 1 ? 'entry' : 'entries' }}{{ filtered ? ' matching filters' : ' total' }}
            </template>
            <template v-else-if="errorMessage">History unavailable</template>
            <template v-else>Loading transactions…</template>
          </p>
        </div>

        <div class="flex flex-wrap items-end gap-3">
          <DateRangeFilter v-model:from="dateFrom" v-model:to="dateTo" @clear="clearDates" />
          <label class="flex flex-col gap-1 text-[13px] font-medium text-ink-muted max-sm:grow">
            Currency
            <select v-model="currency" aria-label="Filter by currency" class="field-input h-10 w-auto py-0 text-sm">
              <option value="">All currencies</option>
              <option v-for="code in CURRENCIES" :key="code" :value="code">{{ code }}</option>
            </select>
          </label>
          <label class="flex flex-col gap-1 text-[13px] font-medium text-ink-muted max-sm:grow lg:hidden">
            Sort
            <select
              class="field-input h-10 w-auto py-0 text-sm"
              :value="`${state.sortBy}:${state.direction}`"
              @change="changeSort"
            >
              <optgroup label="Date">
                <option value="createdAt:desc">Newest first</option>
                <option value="createdAt:asc">Oldest first</option>
              </optgroup>
              <optgroup label="Amount">
                <option value="amount:desc">High to low</option>
                <option value="amount:asc">Low to high</option>
              </optgroup>
            </select>
          </label>
          <button type="button" class="btn-primary h-10 max-sm:w-full lg:ml-3" @click="drawerOpen = true">
            <PhPlus :size="16" weight="bold" aria-hidden="true" />
            New transaction
          </button>
        </div>
      </div>

      <p v-if="state.sortBy === 'amount' && !state.currency" class="mt-3 px-4 text-[13px] text-ink-muted sm:px-0">
        Amounts are sorted within each currency, grouped by code from A to Z.
      </p>

      <section
        v-if="!invalidRange"
        ref="sheet"
        tabindex="-1"
        aria-label="Transaction history"
        class="relative mt-6 overflow-x-auto border-y border-rule bg-paper sm:rounded-lg sm:border sm:shadow-sheet xl:px-8"
        :aria-busy="list.isFetching.value"
      >
        <div class="tractor-feed absolute inset-y-0 left-0 hidden w-8 border-r border-dashed border-perforation xl:block" aria-hidden="true" />
        <div class="tractor-feed absolute inset-y-0 right-0 hidden w-8 border-l border-dashed border-perforation xl:block" aria-hidden="true" />
        <div class="transition-opacity duration-150" :class="list.isPlaceholderData.value ? 'opacity-60' : ''">
          <LedgerSheet
            :rows="rows"
            :loading="list.isPending.value"
            :error="errorMessage"
            :filtered="filtered"
            :sort-by="state.sortBy"
            :direction="state.direction"
            :highlight-id="highlightId"
            :feed-key="route.fullPath"
            @sort="sort"
            @retry="list.refetch()"
            @create="drawerOpen = true"
            @clear-filter="update({ from: '', to: '', currency: '', page: 0 })"
          />
        </div>
        <SheetPager
          v-if="list.data.value && list.data.value.totalElements > 0"
          :page="state.page"
          :size="PAGE_SIZE"
          :total-pages="list.data.value.totalPages"
          :total-elements="list.data.value.totalElements"
          @go="update({ page: $event })"
        />
      </section>
    </main>

    <NewTransactionDrawer v-model:open="drawerOpen" @created="onCreated" />
  </div>
</template>
