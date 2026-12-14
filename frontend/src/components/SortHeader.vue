<script setup lang="ts">
import { PhArrowDown, PhArrowUp, PhArrowsDownUp } from '@phosphor-icons/vue'
import { computed } from 'vue'
import type { SortDirection, SortField } from '../api/transactions'

const props = defineProps<{
  field: SortField
  label: string
  sortBy: SortField
  direction: SortDirection
  align?: 'start' | 'end'
}>()
const emit = defineEmits<{ sort: [field: SortField] }>()

const active = computed(() => props.sortBy === props.field)
const ariaSort = computed(() => (active.value ? (props.direction === 'asc' ? 'ascending' : 'descending') : 'none'))
</script>

<template>
  <th scope="col" :aria-sort="ariaSort" :class="align === 'end' ? 'text-right' : 'text-left'" class="px-4 py-3 font-medium">
    <button
      type="button"
      class="-mx-1.5 inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 transition-colors hover:text-ink"
      :class="[active ? 'text-ink' : '', align === 'end' ? 'flex-row-reverse' : '']"
      @click="emit('sort', field)"
    >
      {{ label }}
      <PhArrowUp v-if="active && direction === 'asc'" :size="14" weight="bold" class="text-ledger" aria-hidden="true" />
      <PhArrowDown v-else-if="active" :size="14" weight="bold" class="text-ledger" aria-hidden="true" />
      <PhArrowsDownUp v-else :size="14" class="opacity-50" aria-hidden="true" />
    </button>
  </th>
</template>
