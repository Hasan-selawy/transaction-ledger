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

const sampleRows = [
  ['Invoice 2041', '1,250.50'],
  ['Studio rent', '2,100.00'],
  ['Courier · ref 388', '46.20'],
  ['Equipment lease', '315.00'],
  ['Print run 72', '684.75'],
  ['Hosting renewal', '96.00'],
  ['Invoice 2038', '3,460.00'],
  ['Train tickets', '82.40'],
]

async function submit() {
  errors.username = form.username.trim() ? undefined : 'Enter your username.'
  errors.password = form.password ? undefined : 'Enter your password.'
  failure.value = null
  if (errors.username || errors.password) return

  submitting.value = true
  try {
    await auth.login(form.username, form.password)
    const { redirect } = route.query
    const valid = typeof redirect === 'string' && /^\/transactions(?:\?|$)/.test(redirect)
    await router.replace(valid ? redirect : '/transactions')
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
    <section aria-hidden="true" class="relative hidden overflow-hidden border-r border-rule bg-paper pl-7 md:block">
      <div class="tractor-feed absolute inset-y-0 left-0 w-7 border-r border-dashed border-perforation" />
      <div class="px-6 pt-10 lg:px-10">
        <BrandMark />
        <div class="mt-16 flex justify-between pb-3 text-[13px] font-medium text-ink-muted">
          <span>Sample entries</span>
          <span>Amount (EUR)</span>
        </div>
      </div>
      <div class="border-y border-dashed border-perforation">
        <div
          v-for="([description, amount], i) in sampleRows"
          :key="description"
          class="flex h-14 items-center justify-between px-6 text-sm lg:px-10"
          :class="i % 4 < 2 ? 'bg-band' : ''"
        >
          <span>{{ description }}</span>
          <span class="figures">{{ amount }}</span>
        </div>
      </div>
    </section>

    <section class="flex flex-col items-center px-5 py-8 sm:px-10 md:justify-center">
      <div class="mb-10 md:hidden"><BrandMark /></div>

      <div class="w-full max-w-sm">
        <h1 class="text-[28px] leading-tight font-semibold tracking-[-0.025em] text-balance text-ink">Sign in to your ledger</h1>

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

        <dl class="mt-8 grid grid-cols-[1fr_auto] gap-y-1.5 border-t border-dashed border-perforation pt-5 text-[13px]">
          <dt class="text-ink-muted">Demo accounts</dt>
          <dd class="figures text-right">alice <span class="font-sans text-ink-muted">or</span> bob</dd>
          <dt class="text-ink-muted">Demo password</dt>
          <dd class="figures text-right">Password123!</dd>
        </dl>
      </div>
    </section>
  </main>
</template>
