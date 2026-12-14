// Client-side mirror of the backend rules (CreateTransactionRequest + TransactionService).
// The server stays the authority; this only gives faster, field-level feedback.

export const MAX_AMOUNT = 1_000_000_000
export const MAX_DESCRIPTION = 140

export interface TransactionDraft {
  amount: string
  currency: string
  description: string
  counterpartyIban: string
}

export type FieldErrors = Partial<Record<keyof TransactionDraft, string>>

// The form offers a curated subset. Intl currency data differs between browsers.
const CURRENCY_DIGITS: Record<string, number> = {
  EUR: 2, USD: 2, GBP: 2, CHF: 2, SEK: 2, NOK: 2, DKK: 2, PLN: 2, CZK: 2, HUF: 2,
  JPY: 0, BHD: 3, CLF: 4, MGA: 2,
}
export const CURRENCIES = Object.keys(CURRENCY_DIGITS)

export function minorUnits(currency: string): number | null {
  return Object.hasOwn(CURRENCY_DIGITS, currency) ? CURRENCY_DIGITS[currency] : null
}

export function normalizeIban(raw: string): string {
  return raw.replace(/\s+/g, '').toUpperCase()
}

/** ISO 13616: structure, then mod-97 over the rearranged digits must equal 1. */
export function isValidIban(raw: string): boolean {
  const iban = normalizeIban(raw)
  if (!/^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$/.test(iban)) return false
  const rearranged = iban.slice(4) + iban.slice(0, 4)
  let remainder = 0
  for (const char of rearranged) {
    const value = parseInt(char, 36)
    remainder = (value < 10 ? remainder * 10 + value : remainder * 100 + value) % 97
  }
  return remainder === 1
}

export function validateAmount(amount: string, currency: string): string | undefined {
  const value = amount.trim()
  if (!value) return 'Enter an amount.'
  if (!/^\d+(\.\d+)?$/.test(value)) return 'Use digits with an optional decimal point, e.g. 1250.00.'
  const [whole, fraction = ''] = value.split('.')
  if (/^0*$/.test(whole) && /^0*$/.test(fraction)) return 'Amount must be greater than zero.'
  if (Number(value) > MAX_AMOUNT) return 'Amount cannot exceed 1,000,000,000 per transaction.'
  if (fraction.length > 4) return 'Enter at most four digits after the decimal point.'
  const units = minorUnits(currency)
  const decimals = fraction.replace(/0+$/, '').length
  if (units !== null && decimals > units) {
    return units === 0 ? `${currency} has no decimal places.` : `${currency} allows at most ${units} decimal places.`
  }
  return undefined
}

export function validateDraft(draft: TransactionDraft): FieldErrors {
  const errors: FieldErrors = {}

  const amountError = validateAmount(draft.amount, draft.currency)
  if (amountError) errors.amount = amountError

  if (!draft.currency) errors.currency = 'Choose a currency.'
  else if (minorUnits(draft.currency) === null) errors.currency = 'Use an ISO 4217 code, e.g. EUR.'

  const description = draft.description.trim()
  if (!description) errors.description = 'Add a description so you can recognise this later.'
  else if (description.length > MAX_DESCRIPTION) errors.description = `Keep it to ${MAX_DESCRIPTION} characters.`
  // eslint-disable-next-line no-control-regex
  else if (/[\u0000-\u001f\u007f]/.test(description)) errors.description = 'Remove line breaks and control characters.'

  if (!draft.counterpartyIban.trim()) errors.counterpartyIban = 'Enter the counterparty IBAN.'
  else if (!isValidIban(draft.counterpartyIban)) errors.counterpartyIban = 'This IBAN is not valid. Check for a mistyped character.'

  return errors
}
