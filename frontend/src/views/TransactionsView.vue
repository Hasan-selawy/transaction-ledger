<script setup lang="ts">
import { PhPlus } from '@phosphor-icons/vue'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter, type LocationQuery } from 'vue-router'
import type { SortDirection, SortField, Transaction, TransactionQuery } from '../api/transactions'
import AppHeader from '../components/AppHeader.vue'
import DateRangeFilter from '../components/DateRangeFilter.vue'
import LedgerSheet from '../components/LedgerSheet.vue'
import NewTransactionDrawer from '../components/NewTransactionDrawer.vue'
import SheetPager from '../components/SheetPager.vue'
import { describeError } from '../composables/describeError'
import { useToasts } from '../composables/useToasts'
import { useTransactionPage } from '../composables/useTransactions'
import { formatDate, startOfLocalDay, startOfNextLocalDay } from '../lib/format'

const PAGE_SIZE = 20
function calendarDate(value: string) {
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return ''
  const day = new Date(value + 'T00:00:00Z')
  return Number.isFinite(day.getTime()) && day.toISOString().slice(0, 10) === value ? value : ''
}

const route = useRoute()
const router = useRouter()
const toasts = useToasts()

// The URL is the source of truth for the view, so filters survive reloads and can be shared.
interface ViewState {
  page: number
  sortBy: SortField
  direction: SortDirection
  from: string
  to: string
}

function readState(q: LocationQuery): ViewState {
  const str = (v: unknown) => (typeof v === 'string' ? v : '')
  const page = Number(str(q.page))
  return {
    page: Number.isSafeInteger(page) && page > 0 && (page - 1) * PAGE_SIZE <= 2_147_483_647 ? page - 1 : 0,
    sortBy: q.sort === 'amount' ? 'amount' : 'createdAt',
    direction: q.dir === 'asc' ? 'asc' : 'desc',
    from: calendarDate(str(q.from)),
    to: calendarDate(str(q.to)),
  }
}

const state = computed(() => readState(route.query))

function update(patch: Partial<ViewState>, replace = false) {
  const next = { ...state.value, ...patch }
  void router[replace ? 'replace' : 'push']({
    query: {
      ...(next.page > 0 && { page: String(next.page + 1) }),
      ...(next.sortBy !== 'createdAt' && { sort: next.sortBy }),
      ...(next.direction !== 'desc' && { dir: next.direction }),
      ...(next.from && { from: next.from }),
      ...(next.to && { to: next.to }),
    },
  })
}

const invalidRange = computed(() => Boolean(state.value.from && state.value.to && state.value.from > state.value.to))
const query = computed<TransactionQuery>(() => {
  const { page, sortBy, direction, from, to } = state.value
  return {
    page,
    size: PAGE_SIZE,
    sortBy,
    direction,
    from: from ? startOfLocalDay(from) : undefined,
    to: to ? startOfNextLocalDay(to) : undefined,
  }
})

const list = useTransactionPage(query, invalidRange)
const rows = computed(() => list.data.value?.content ?? [])
const errorMessage = computed(() => (list.error.value ? describeError(list.error.value) : null))
const filtered = computed(() => Boolean(state.value.from || state.value.to))

// A page past the end (e.g. after narrowing the dates) snaps back to the last real page.
watch(
  () => list.data.value,
  (data) => {
    if (data && data.totalPages > 0 && state.value.page >= data.totalPages) update({ page: data.totalPages - 1 }, true)
  },
)

watch(list.error, (error) => {
  if (error && rows.value.length > 0) toasts.error(describeError(error))
})

function sort(field: SortField) {
  const direction: SortDirection =
    state.value.sortBy === field ? (state.value.direction === 'desc' ? 'asc' : 'desc') : 'desc'
  update({ sortBy: field, direction, page: 0 })
}

function clearDates() {
  update({ from: '', to: '', page: 0 })
}

const dateFrom = computed({ get: () => state.value.from, set: (from: string) => update({ from, page: 0 }) })
const dateTo = computed({ get: () => state.value.to, set: (to: string) => update({ to, page: 0 }) })

const drawerOpen = ref(false)
const highlightId = ref<string | null>(null)

function onCreated(tx: Transaction) {
  const { from, to } = state.value
  const outsideFilter = (from && Date.parse(startOfLocalDay(from)) > Date.parse(tx.createdAt)) || (to && Date.parse(startOfNextLocalDay(to)) <= Date.parse(tx.createdAt))
  // Bring the newest entry into view: first page, newest first.
  update({ page: 0, sortBy: 'createdAt', direction: 'desc' })
  highlightId.value = tx.id
  setTimeout(() => (highlightId.value = null), 2500)
  toasts.success(
    outsideFilter ? `Transaction recorded on ${formatDate(tx.createdAt)}. It is outside the dates you are viewing.` : 'Transaction recorded.',
  )
}

const sheet = ref<HTMLElement>()
watch(() => state.value.page, () => {
  sheet.value?.focus({ preventScroll: true })
  sheet.value?.scrollIntoView({ block: 'start' })
}, { flush: 'post' })

const feedKey = computed(() => `${state.value.page}-${state.value.sortBy}-${state.value.direction}-${state.value.from}-${state.value.to}`)
</script>

<template>
  <div class="min-h-[100dvh]">
    <AppHeader />

    <main class="mx-auto max-w-[1400px] px-0 pt-6 pb-16 sm:px-6 sm:pt-8 lg:px-10">
      <div class="flex flex-col gap-5 px-4 sm:px-0 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 class="text-[26px] leading-tight font-semibold tracking-[-0.025em] text-ink">Transactions</h1>
          <p class="mt-1 text-sm text-ink-muted">
            <template v-if="invalidRange">Check the date range.</template>
            <template v-else-if="list.data.value">
              <span class="figures">{{ list.data.value.totalElements }}</span>
              {{ list.data.value.totalElements === 1 ? 'entry' : 'entries' }}{{ filtered ? ' in the selected dates' : ' in your ledger' }}
            </template>
            <template v-else-if="errorMessage">History unavailable</template>
            <template v-else>Loading your ledger</template>
          </p>
        </div>

        <div class="flex flex-wrap items-end gap-3">
          <DateRangeFilter v-model:from="dateFrom" v-model:to="dateTo" @clear="clearDates" />
          <label class="flex flex-col gap-1 text-[13px] font-medium text-ink-muted xl:hidden">
            Sort
            <select
              class="field-input h-10 w-auto py-0 text-sm"
              :value="`${state.sortBy}:${state.direction}`"
              @change="
                (e) => {
                  const [sortBy, direction] = (e.target as HTMLSelectElement).value.split(':') as [SortField, SortDirection]
                  update({ sortBy, direction, page: 0 })
                }
              "
            >
              <option value="createdAt:desc">Newest first</option>
              <option value="createdAt:asc">Oldest first</option>
              <option value="amount:desc">Largest amount</option>
              <option value="amount:asc">Smallest amount</option>
            </select>
          </label>
          <button type="button" class="btn-primary h-10 lg:ml-3" @click="drawerOpen = true">
            <PhPlus :size="16" weight="bold" aria-hidden="true" />
            New transaction
          </button>
        </div>
      </div>

      <!-- The sheet. Tractor-feed margins appear once there is room for them. -->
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
            :feed-key="feedKey"
            @sort="sort"
            @retry="list.refetch()"
            @create="drawerOpen = true"
            @clear-filter="clearDates"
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
