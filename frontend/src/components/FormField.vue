<script setup lang="ts">
// Label above, control in the slot, then hint or error below. The slot receives the ids it
// needs for aria-describedby so screen readers read the error with the field.
defineProps<{
  id: string
  label: string
  error?: string
  hint?: string
}>()
</script>

<template>
  <div class="flex flex-col gap-1.5">
    <label :for="id" class="text-sm font-medium text-ink">{{ label }}</label>
    <slot :described-by="error ? `${id}-error` : hint ? `${id}-hint` : undefined" :invalid="Boolean(error)" />
    <p v-if="error" :id="`${id}-error`" class="text-[13px] leading-snug text-vermilion">{{ error }}</p>
    <p v-else-if="hint" :id="`${id}-hint`" class="text-[13px] leading-snug text-ink-muted">{{ hint }}</p>
  </div>
</template>
