import { expect, test } from 'vitest'
import { listingFormSchema } from './listingForm.ts'

const form = {
  title: 'Pixel 9',
  description: 'Boxed',
  category: 'phones',
  brand: 'Google',
  storageGb: '256',
  startPrice: '1,000.50',
  minIncrement: '10',
  durationMinutes: '60',
}

test('turns the flat form into the API input', () => {
  expect(listingFormSchema.parse(form)).toEqual({
    title: 'Pixel 9',
    description: 'Boxed',
    category: 'phones',
    attributes: { brand: 'Google', storageGb: 256 },
    startPrice: 100_050,
    minIncrement: 1_000,
    durationMinutes: 60,
  })
})

test('an error on an attribute ends with its field name, so the form can find the field', () => {
  const result = listingFormSchema.safeParse({ ...form, storageGb: '', startPrice: 'lots' })
  expect(result.error?.issues.map((i) => [i.path.at(-1), i.message])).toEqual([
    ['startPrice', 'Enter a starting price'],
    ['storageGb', 'Enter the storage in GB'],
  ])
})
