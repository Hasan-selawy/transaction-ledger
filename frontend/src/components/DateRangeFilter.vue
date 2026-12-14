<script setup lang="ts">
import { PhX } from '@phosphor-icons/vue'
import { computed } from 'vue'

const from = defineModel<string>('from', { default: '' })
const to = defineModel<string>('to', { default: '' })

const emit = defineEmits<{ clear: [] }>()
const invalid = computed(() => Boolean(from.value && to.value && from.value > to.value))
</script>

<template>
  <fieldset class="grid w-full grid-cols-2 items-end gap-x-3 gap-y-2 sm:flex sm:w-auto sm:flex-wrap">
    <legend class="sr-only">Filter by date</legend>
    <label class="flex flex-col gap-1 text-[13px] font-medium text-ink-muted">
      From
      <input v-model="from" type="date" :max="to || undefined" class="field-input figures h-10 py-0 text-sm sm:w-[11.5rem]" />
    </label>
    <label class="flex flex-col gap-1 text-[13px] font-medium text-ink-muted">
      To
      <input v-model="to" type="date" :min="from || undefined" class="field-input figures h-10 py-0 text-sm sm:w-[11.5rem]" :aria-invalid="invalid" />
    </label>
    <button
      v-if="from || to"
      type="button"
      class="btn col-span-2 h-10 justify-self-start px-3 text-ink-muted hover:bg-band hover:text-ink"
      @click="emit('clear')"
    >
      <PhX :size="16" aria-hidden="true" />
      Clear dates
    </button>
    <p v-if="invalid" class="col-span-2 basis-full text-[13px] text-vermilion" role="alert">The start date must be on or before the end date.</p>
  </fieldset>
</template>
