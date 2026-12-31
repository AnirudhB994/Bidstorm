import { expect, test } from 'vitest'
import { createListingSchema, listingSearchSchema } from './schemas.ts'

const phone = {
  title: 'Pixel 9',
  description: 'Boxed, one owner',
  category: 'phones',
  attributes: { brand: 'Google', storageGb: 256 },
  startPrice: 10_000,
  minIncrement: 100,
  durationMinutes: 60,
}

test.each([
  ['phones', { brand: 'Google', storageGb: 256 }],
  ['art', { artist: 'Asha' }],
  ['books', { author: 'Asha' }],
  ['other', {}],
])('%s accepts its own attributes and drops unknown ones', (category, attributes) => {
  const input = { ...phone, category, attributes: { ...attributes, colour: 'red' } }
  expect(createListingSchema.parse(input).attributes).toEqual(attributes)
})

test.each([
  ['a phone without storage', { attributes: { brand: 'Google' } }],
  ['art without an artist', { category: 'art', attributes: {} }],
  ['a book without an author', { category: 'books', attributes: {} }],
  ['an unknown category', { category: 'cars' }],
  ['a blank title', { title: '  ' }],
  ['a fraction of a paisa', { startPrice: 100.5 }],
  ['a zero price', { startPrice: 0 }],
  ['a price above ₹10,00,000', { startPrice: 100_000_001 }],
  ['a zero increment', { minIncrement: 0 }],
  ['a 1-minute auction', { durationMinutes: 1 }],
  ['an auction longer than 7 days', { durationMinutes: 7 * 24 * 60 + 1 }],
])('rejects %s', (_name, change) => {
  expect(createListingSchema.safeParse({ ...phone, ...change }).success).toBe(false)
})

test('accepts the limits themselves', () => {
  const limits = { startPrice: 100_000_000, minIncrement: 1, durationMinutes: 2 }
  expect(createListingSchema.parse({ ...phone, ...limits })).toMatchObject(limits)
})

test('search shows live listings by default, and drafts only with seller=me', () => {
  expect(listingSearchSchema.parse({})).toEqual({ status: 'live', limit: 20 })
  expect(listingSearchSchema.parse({ seller: 'me', limit: '5' })).toEqual({ seller: 'me', limit: 5 })
  expect(listingSearchSchema.safeParse({ status: 'draft' }).success).toBe(false)
  expect(listingSearchSchema.safeParse({ limit: '51' }).success).toBe(false)
})
