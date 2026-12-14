// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import TransactionForm from './TransactionForm.vue'

describe('transaction form', () => {
  it('uses a single line for the reference and submits the displayed details', async () => {
    const form = mount(TransactionForm)
    const description = form.get<HTMLInputElement>('#tx-description')
    expect(description.element.tagName).toBe('INPUT')
    expect(description.element.type).toBe('text')
    expect(description.element.maxLength).toBe(140)
    await description.setValue('Invoice 41')
    await form.get('#tx-amount').setValue('125.50')
    await form.get('#tx-counterpartyIban').setValue('DE89370400440532013000')
    await form.trigger('submit')
    expect(form.emitted('submit')).toEqual([[
      { description: 'Invoice 41', amount: '125.50', currency: 'EUR', counterpartyIban: 'DE89370400440532013000' },
    ]])
  })

  it('shows a negative amount error while typing and clears it on correction', async () => {
    const form = mount(TransactionForm)
    const amount = form.get('#tx-amount')
    await amount.setValue('-5')
    expect(form.get('#tx-amount-error').text()).toBe('Amount must be positive.')
    expect(amount.attributes('aria-invalid')).toBe('true')
    await amount.setValue('5')
    expect(form.find('#tx-amount-error').exists()).toBe(false)
    expect(amount.attributes('aria-invalid')).toBe('false')
  })

  it('associates errors with the field and prevents an invalid write', async () => {
    const form = mount(TransactionForm)
    await form.get('#tx-amount').setValue('-5')
    await form.trigger('submit')
    expect(form.get('#tx-amount-error').text()).toBe('Amount must be positive.')
    expect(form.get('#tx-amount').attributes('aria-describedby')).toBe('tx-amount-error')
    expect(form.emitted('submit')).toBeUndefined()
  })
})
