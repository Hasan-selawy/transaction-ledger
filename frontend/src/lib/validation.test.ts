import { describe, expect, it } from 'vitest'
import { isValidIban, minorUnits, validateAmount, validateDraft } from './validation'

describe('isValidIban', () => {
  it.each(['MT84MALT011000012345MTLCAST001S', 'DE89 3704 0044 0532 0130 00', 'gb82west12345698765432', 'BE68539007547034'])(
    'accepts %s',
    (iban) => expect(isValidIban(iban)).toBe(true),
  )

  it.each(['DE89370400440532013001', 'GB82WEST1234569876543!', 'DE8937040044', '1234567890123456', ''])(
    'rejects %s',
    (iban) => expect(isValidIban(iban)).toBe(false),
  )
})

describe('validateAmount', () => {
  it('accepts a positive amount within the currency minor units', () => {
    expect(validateAmount('1250.50', 'EUR')).toBeUndefined()
    expect(validateAmount('1250.5000', 'EUR')).toBeUndefined()
    expect(validateAmount('500', 'JPY')).toBeUndefined()
  })

  it('matches the raw four-place storage limit even for trailing zeros', () => {
    expect(validateAmount('1.00000', 'EUR')).toBeDefined()
  })

  it('rejects zero, negatives, junk and too many decimals', () => {
    expect(validateAmount('0.00', 'EUR')).toMatch(/greater than zero/)
    expect(validateAmount('-5', 'EUR')).toBeDefined()
    expect(validateAmount('12,50', 'EUR')).toBeDefined()
    expect(validateAmount('10.001', 'EUR')).toMatch(/2 decimal places/)
    expect(validateAmount('10.5', 'JPY')).toMatch(/no decimal places/)
    expect(validateAmount('1000000001', 'EUR')).toMatch(/exceed/)
  })
})

describe('validateDraft', () => {
  it('reports every invalid field', () => {
    const errors = validateDraft({ amount: '', currency: '', description: ' ', counterpartyIban: 'XX00' })
    expect(Object.keys(errors).sort()).toEqual(['amount', 'counterpartyIban', 'currency', 'description'])
  })

  it('passes a valid draft', () => {
    expect(
      validateDraft({ amount: '99.90', currency: 'GBP', description: 'Invoice 7', counterpartyIban: 'GB82WEST12345698765432' }),
    ).toEqual({})
  })
})

describe('minorUnits', () => {
  it('knows common currencies', () => {
    expect(minorUnits('EUR')).toBe(2)
    expect(minorUnits('JPY')).toBe(0)
    expect(minorUnits('BHD')).toBe(3)
    expect(minorUnits('eur')).toBeNull()
    expect(minorUnits('ZZZ')).toBeNull()
    expect(minorUnits('MGA')).toBe(2)
    expect(validateAmount('0.0123', 'CLF')).toBeUndefined()
  })
})
