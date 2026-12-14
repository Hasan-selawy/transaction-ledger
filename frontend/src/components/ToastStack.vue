<script setup lang="ts">
import { PhCheckCircle, PhInfo, PhWarningOctagon, PhX } from '@phosphor-icons/vue'
import { useToasts } from '../composables/useToasts'

const { toasts, dismiss } = useToasts()
const icons = { success: PhCheckCircle, error: PhWarningOctagon, info: PhInfo }
</script>

<template>
  <div class="pointer-events-none fixed inset-x-4 bottom-4 z-30 flex flex-col items-end gap-2 sm:left-auto sm:w-96">
    <TransitionGroup
      enter-from-class="opacity-0 translate-y-2"
      enter-active-class="transition duration-200 ease-out motion-reduce:transition-none"
      leave-active-class="transition duration-150 ease-in motion-reduce:transition-none"
      leave-to-class="opacity-0"
    >
      <div
        v-for="toast in toasts"
        :key="toast.id"
        :role="toast.tone === 'error' ? 'alert' : 'status'"
        class="pointer-events-auto flex w-full items-start gap-3 rounded-lg border border-rule bg-paper px-4 py-3 text-sm shadow-sheet"
      >
        <component
          :is="icons[toast.tone]"
          :size="20"
          weight="duotone"
          class="mt-px shrink-0"
          :class="toast.tone === 'error' ? 'text-vermilion' : 'text-ledger'"
          aria-hidden="true"
        />
        <p class="flex-1 leading-snug text-ink">{{ toast.message }}</p>
        <button
          type="button"
          class="-m-1 rounded p-1 text-ink-muted transition-colors hover:text-ink"
          aria-label="Dismiss"
          @click="dismiss(toast.id)"
        >
          <PhX :size="16" aria-hidden="true" />
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>
