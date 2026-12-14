import { readonly, ref } from 'vue'

export type ToastTone = 'success' | 'error' | 'info'

export interface Toast {
  id: number
  tone: ToastTone
  message: string
}

const toasts = ref<Toast[]>([])
let nextId = 1

function dismiss(id: number) {
  toasts.value = toasts.value.filter((t) => t.id !== id)
}

function push(tone: ToastTone, message: string, timeoutMs = tone === 'error' ? 8000 : 4500) {
  const id = nextId++
  toasts.value = [...toasts.value.slice(-3), { id, tone, message }]
  setTimeout(() => dismiss(id), timeoutMs)
}

/** App-wide transient messages. Form problems are shown inline, not here. */
export function useToasts() {
  return {
    toasts: readonly(toasts),
    dismiss,
    success: (message: string) => push('success', message),
    error: (message: string) => push('error', message),
    info: (message: string) => push('info', message),
  }
}
