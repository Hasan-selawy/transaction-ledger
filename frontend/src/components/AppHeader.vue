<script setup lang="ts">
import { PhSignOut } from '@phosphor-icons/vue'
import { useAuthStore } from '../stores/auth'
import BrandMark from './BrandMark.vue'

const auth = useAuthStore()
</script>

<template>
  <header class="border-b border-rule bg-paper">
    <div class="mx-auto flex h-16 max-w-[1400px] items-center justify-between px-4 sm:px-6 lg:px-10">
      <BrandMark />
      <div class="flex items-center gap-1 sm:gap-3">
        <span class="text-sm text-ink-muted">
          <span class="hidden sm:inline">Signed in as </span><span class="inline-block max-w-[18vw] truncate align-bottom font-medium text-ink">{{ auth.username }}</span>
        </span>
        <button type="button" class="btn rounded-md px-1 sm:px-3 text-ink-muted hover:bg-band hover:text-ink" @click="auth.logout()">
          <PhSignOut :size="18" aria-hidden="true" />
          Sign out
        </button>
      </div>
    </div>
  </header>
</template>
