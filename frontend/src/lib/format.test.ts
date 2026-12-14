import { describe, expect, it } from 'vitest'
import { formatAmount } from './format'

describe('ledger amounts', () => {
  it.each(['10.50', '0.001', '1.2345', '123', '1000000000.00'])('preserves the supplied scale of %s', (raw) => {
    const scale = raw.split('.')[1]?.length ?? 0
    const formatter = new Intl.NumberFormat(undefined, { minimumFractionDigits: scale, maximumFractionDigits: scale })
    expect(formatAmount(raw)).toBe(formatter.format(Number(raw)))
  })
})
