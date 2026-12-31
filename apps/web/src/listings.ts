import { AppError } from '@bidstorm/shared/errors'
import { categorySchema, listingSchema } from '@bidstorm/shared/schemas'
import type { Category, Listing } from '@bidstorm/shared/types'
import type { QueryClient } from '@tanstack/react-query'
import { z } from 'zod'

export const listingBodySchema = z.object({ listing: listingSchema })
export const listingPageSchema = z.object({ items: z.array(listingSchema), nextCursor: z.string().nullable() })

export const categories = categorySchema.options
export const categoryName: Record<Category, string> = { phones: 'Phones', art: 'Art', books: 'Books', other: 'Other' }

/** Another tab may have published the draft on this page, so load what it is now. */
export function reloadIfPublished(queryClient: QueryClient, id: string, err: unknown) {
  if (err instanceof AppError && err.code === 'LISTING_NOT_DRAFT') {
    void queryClient.invalidateQueries({ queryKey: ['listing', id] })
  }
}

const dateTime = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' })

export function statusText({ status, endsAt }: Listing): string {
  if (status === 'draft' || !endsAt) return 'Draft, only you can see it'
  // Listings stay 'live' after the end time until add-on 2 marks them closed
  const ended = status === 'closed' || Date.parse(endsAt) <= Date.now()
  return `${ended ? 'Ended' : 'Ends'} ${dateTime.format(new Date(endsAt))}`
}
