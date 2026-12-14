<script setup lang="ts">
import { PhSpinnerGap, PhWarningOctagon } from '@phosphor-icons/vue'
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ApiError } from '../api/http'
import BrandMark from '../components/BrandMark.vue'
import FormField from '../components/FormField.vue'
import { describeError } from '../composables/describeError'
import { useAuthStore } from '../stores/auth'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()

const form = reactive({ username: '', password: '' })
const errors = reactive<{ username?: string; password?: string }>({})
const failure = ref<string | null>(null)
const submitting = ref(false)

// Sample rows for the paper panel: illustrative only, not account data.
const sampleRows = ['Office rent', 'Supplier invoice', 'Card settlement', 'Payroll batch', 'Software licence', 'Consulting fee']

async function submit() {
  errors.username = form.username.trim() ? undefined : 'Enter your username.'
  errors.password = form.password ? undefined : 'Enter your password.'
  failure.value = null
  if (errors.username || errors.password) return

  submitting.value = true
  try {
    await auth.login(form.username, form.password)
    const redirect = typeof route.query.redirect === 'string' && /^\/transactions(?:\?|$)/.test(route.query.redirect) ? route.query.redirect : '/transactions'
    await router.replace(redirect)
  } catch (error) {
    form.password = ''
    failure.value =
      error instanceof ApiError && error.status === 401 ? 'That username and password do not match. Try again.' : describeError(error)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <main class="grid min-h-[100dvh] md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
    <!-- The paper: a strip of green-bar continuous form, the product's own material. -->
    <section aria-hidden="true" class="relative hidden overflow-hidden border-r border-rule bg-paper md:block">
      <div class="tractor-feed absolute inset-y-0 left-0 w-7 border-r border-dashed border-perforation" />
      <div class="absolute inset-y-0 left-7 right-0 pt-[18vh]">
        <div v-for="(row, i) in [...sampleRows, ...sampleRows]" :key="i" class="flex h-14 items-center justify-between px-10 text-sm text-ink-muted" :class="Math.floor(i / 2) % 2 === 0 ? 'bg-band' : ''">
          <span>{{ row }}</span>
          <span class="figures">{{ (1180 + i * 347.25).toFixed(2) }}</span>
        </div>
      </div>
      <div class="absolute inset-x-0 top-0 bg-gradient-to-b from-paper via-paper/95 to-transparent px-12 pt-12 pb-16">
        <BrandMark />
      </div>
    </section>

    <section class="flex flex-col px-5 py-8 sm:px-10 md:justify-center md:px-16 lg:px-24">
      <div class="mb-10 md:hidden"><BrandMark /></div>

      <div class="w-full max-w-sm">
        <h1 class="text-[28px] leading-tight font-semibold tracking-[-0.025em] text-balance text-ink">Sign in to your ledger</h1>
        <p class="mt-2 text-[15px] text-ink-muted">Record transactions and review your history.</p>

        <div
          v-if="failure"
          role="alert"
          class="mt-6 flex items-start gap-2.5 rounded-md bg-vermilion-wash px-3.5 py-3 text-sm text-ink"
        >
          <PhWarningOctagon :size="18" weight="duotone" class="mt-px shrink-0 text-vermilion" aria-hidden="true" />
          {{ failure }}
        </div>

        <div v-if="auth.logoutPending" role="alert" class="mt-6 text-sm">
          Sign out has not been confirmed by the server.
          <button class="btn-quiet mt-2" type="button" @click="auth.logout()">Retry sign out</button>
        </div>

        <form v-else class="mt-8 flex flex-col gap-5" novalidate @submit.prevent="submit">
          <FormField id="username" label="Username" :error="errors.username">
            <template #default="{ describedBy, invalid }">
              <input
                id="username"
                v-model="form.username"
                class="field-input"
                autocomplete="username"
                autocapitalize="none"
                spellcheck="false"
                :aria-invalid="invalid"
                :aria-describedby="describedBy"
              />
            </template>
          </FormField>
          <FormField id="password" label="Password" :error="errors.password">
            <template #default="{ describedBy, invalid }">
              <input
                id="password"
                v-model="form.password"
                class="field-input"
                type="password"
                autocomplete="current-password"
                :aria-invalid="invalid"
                :aria-describedby="describedBy"
              />
            </template>
          </FormField>

          <button type="submit" class="btn-primary mt-2 w-full py-3" :disabled="submitting">
            <PhSpinnerGap v-if="submitting" :size="18" class="animate-spin motion-reduce:animate-none" aria-hidden="true" />
            {{ submitting ? 'Signing in' : 'Sign in' }}
          </button>
        </form>

        <p class="mt-8 border-t border-dashed border-perforation pt-5 text-[13px] leading-relaxed text-ink-muted">
          Local demo accounts: <span class="figures text-ink">alice</span> or <span class="figures text-ink">bob</span>, password
          <span class="figures text-ink">Password123!</span>
        </p>
      </div>
    </section>
  </main>
</template>
