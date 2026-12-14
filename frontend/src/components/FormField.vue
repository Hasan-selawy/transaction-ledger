<script setup lang="ts">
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
