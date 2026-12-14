const dateFormat = new Intl.DateTimeFormat(undefined, { day: '2-digit', month: 'short', year: 'numeric' })
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' })

/** Formats a decimal string exactly (no float round-trip): Intl accepts numeric strings. */
export function formatAmount(amount: string): string {
  // Browser currency metadata can disagree with the ledger. Preserve every supplied digit.
  const digits = amount.split('.')[1]?.length ?? 0
  const format = new Intl.NumberFormat(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits })
  return format.format(amount as unknown as number)
}

export function formatDate(iso: string): string {
  return dateFormat.format(new Date(iso))
}

export function formatTime(iso: string): string {
  return timeFormat.format(new Date(iso))
}

/** Print form: groups of four, the way IBANs appear on statements. */
export function formatIban(iban: string): string {
  return iban.replace(/(.{4})(?=.)/g, '$1 ')
}

/** `YYYY-MM-DD` (from a date input) to the UTC instant at the start of that local day. */
export function startOfLocalDay(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d).toISOString()
}

/** Exclusive upper bound for an inclusive end date: start of the following local day. */
export function startOfNextLocalDay(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d + 1).toISOString()
}

/** Collision-safe key for Idempotency-Key, with a fallback for non-secure contexts. */
export function randomKey(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')
}
