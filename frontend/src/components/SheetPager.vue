<script setup lang="ts">
import { PhCaretLeft, PhCaretRight } from '@phosphor-icons/vue'
import { computed } from 'vue'

const props = defineProps<{
  /** Zero-based. */
  page: number
  totalPages: number
  totalElements: number
  size: number
}>()
const emit = defineEmits<{ go: [page: number] }>()

const firstRow = computed(() => (props.totalElements === 0 ? 0 : props.page * props.size + 1))
const lastRow = computed(() => Math.min((props.page + 1) * props.size, props.totalElements))

// Current page with up to two neighbours each side, plus first and last.
const pages = computed(() => {
  const last = props.totalPages - 1
  const set = new Set([0, last, props.page - 1, props.page, props.page + 1].filter((p) => p >= 0 && p <= last))
  const sorted = [...set].sort((a, b) => a - b)
  const out: (number | 'gap')[] = []
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push('gap')
    out.push(p)
  })
  return out
})
</script>

<template>
  <!-- Perforation: the tear line between sheets. -->
  <nav
    aria-label="Pagination"
    class="flex flex-wrap items-center justify-between gap-3 border-t-2 border-dashed border-perforation px-4 py-3 text-sm"
  >
    <p class="figures text-[13px] text-ink-muted" aria-live="polite">
      {{ firstRow }}-{{ lastRow }} of {{ totalElements }}
    </p>
    <div v-if="totalPages > 1" class="flex items-center gap-1">
      <button type="button" class="btn px-2 text-ink-muted hover:bg-band hover:text-ink" :disabled="page === 0" aria-label="Previous page" @click="emit('go', page - 1)">
        <PhCaretLeft :size="16" weight="bold" aria-hidden="true" />
      </button>
      <template v-for="(p, i) in pages" :key="i">
        <span v-if="p === 'gap'" class="px-1 text-ink-muted" aria-hidden="true">...</span>
        <button
          v-else
          type="button"
          class="figures btn min-w-9 px-2"
          :class="p === page ? 'bg-ledger text-on-ledger' : 'text-ink hover:bg-band'"
          :aria-current="p === page ? 'page' : undefined"
          :aria-label="`Page ${p + 1}`"
          @click="emit('go', p)"
        >
          {{ p + 1 }}
        </button>
      </template>
      <button type="button" class="btn px-2 text-ink-muted hover:bg-band hover:text-ink" :disabled="page >= totalPages - 1" aria-label="Next page" @click="emit('go', page + 1)">
        <PhCaretRight :size="16" weight="bold" aria-hidden="true" />
      </button>
    </div>
  </nav>
</template>
