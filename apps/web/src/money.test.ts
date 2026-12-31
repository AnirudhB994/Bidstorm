import { expect, test } from 'vitest'
import { formatPaise, paiseToRupees, rupeesToPaise } from './money.ts'

test.each([
  ['100', 10_000],
  ['0.29', 29],
  ['1.1', 110],
  ['1,00,000', 10_000_000],
  [' 999999.99 ', 99_999_999],
])('%s rupees is %i paise', (rupees, paise) => {
  expect(rupeesToPaise(rupees)).toBe(paise)
})

test.each(['', 'abc', '1.234', '-5', '1e3', '.'])('"%s" is not an amount', (rupees) => {
  expect(rupeesToPaise(rupees)).toBeNaN()
})

test.each([10_000, 29, 110, 5, 99_999_999])('%i paise survives a trip through the form', (paise) => {
  expect(rupeesToPaise(paiseToRupees(paise))).toBe(paise)
})

test('prices use Indian grouping and show paise only when there are some', () => {
  expect(formatPaise(10_000_000)).toBe('₹1,00,000')
  expect(formatPaise(10_050)).toBe('₹100.50')
})
