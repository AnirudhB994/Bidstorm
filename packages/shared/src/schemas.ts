import { z } from 'zod'
import type { AccessTokenClaims, Category, Listing } from './types.ts'

const email = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address').max(254, 'Use a shorter email address'))

export const registerSchema = z.object({
  email,
  password: z.string().min(8, 'Use at least 8 characters').max(128, 'Use at most 128 characters'),
  name: z.string().trim().min(1, 'Enter your name').max(50, 'Use at most 50 characters'),
})
export type RegisterInput = z.infer<typeof registerSchema>

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Enter your password').max(128, 'Use at most 128 characters'),
})
export type LoginInput = z.infer<typeof loginSchema>

export const accessTokenClaimsSchema = z.object({
  sub: z.uuid(),
  name: z.string(),
}) satisfies z.ZodType<AccessTokenClaims>

export const jwtSecretSchema = z.string().min(32)

export const categorySchema = z.enum(['phones', 'art', 'books', 'other']) satisfies z.ZodType<Category>

const MAX_PRICE = 100_000_000 // ₹10,00,000 in paise
const paise = (message: string) =>
  z.number(message).int('Use whole paise').min(1, message).max(MAX_PRICE, 'Use at most ₹10,00,000')
const attribute = (message: string) => z.string(message).trim().min(1, message).max(100, 'Use at most 100 characters')

const listingFields = z.object({
  title: z.string().trim().min(1, 'Enter a title').max(100, 'Use at most 100 characters'),
  description: z.string().trim().min(1, 'Enter a description').max(2000, 'Use at most 2,000 characters'),
  startPrice: paise('Enter a starting price'),
  minIncrement: paise('Enter a minimum increase'),
  durationMinutes: z
    .number('Choose how long the auction runs')
    .int()
    .min(2, 'Use at least 2 minutes')
    .max(7 * 24 * 60, 'Use at most 7 days'),
})

export const createListingSchema = z.discriminatedUnion('category', [
  listingFields.extend({
    category: z.literal('phones'),
    attributes: z.object({
      brand: attribute('Enter the brand'),
      storageGb: z.number('Enter the storage in GB').int().min(1, 'Enter the storage in GB').max(100_000),
    }),
  }),
  listingFields.extend({
    category: z.literal('art'),
    attributes: z.object({ artist: attribute('Enter the artist') }),
  }),
  listingFields.extend({
    category: z.literal('books'),
    attributes: z.object({ author: attribute('Enter the author') }),
  }),
  listingFields.extend({ category: z.literal('other'), attributes: z.object({}) }),
])
export type CreateListingInput = z.infer<typeof createListingSchema>

export const placeBidSchema = z.object({ amount: paise('Enter your bid') })

const listingStatusSchema = z.enum(['draft', 'live', 'closed'])
export const listingAttributesSchema = z.record(z.string(), z.union([z.string(), z.number()]))

export const listingSchema = z.object({
  id: z.uuid(),
  sellerId: z.uuid(),
  sellerName: z.string(),
  title: z.string(),
  description: z.string(),
  category: categorySchema,
  attributes: listingAttributesSchema,
  startPrice: z.number().int(),
  minIncrement: z.number().int(),
  durationMinutes: z.number().int(),
  status: listingStatusSchema,
  endsAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
}) satisfies z.ZodType<Listing>

export const listingSearchSchema = z
  .object({
    q: z.string().trim().max(100).optional(),
    category: categorySchema.optional(),
    seller: z.literal('me').optional(),
    status: listingStatusSchema.optional(),
    cursor: z.string().max(200).optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .refine((search) => search.seller || search.status !== 'draft', {
    path: ['status'],
    message: 'Drafts are only listed with seller=me',
  })
  .transform((search) => (search.seller ? search : { ...search, status: search.status ?? ('live' as const) }))
