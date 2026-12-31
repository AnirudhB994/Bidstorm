import { AppError } from '@bidstorm/shared/errors'
import { createListingSchema } from '@bidstorm/shared/schemas'
import type { Listing } from '@bidstorm/shared/types'
import { openAuction } from '../bidding/index.ts'
import { parseInput } from '../parseInput.ts'
import type { ListingRepository } from './listingRepository.ts'

export function createListingService(listings: ListingRepository) {
  /** A draft is visible only to its owner; to anyone else it doesn't exist. */
  async function get(id: string, userId: string | undefined): Promise<Listing> {
    const listing = await listings.findById(id)
    if (!listing || (listing.status === 'draft' && listing.sellerId !== userId)) throw notFound()
    return listing
  }

  async function edit(id: string, userId: string, patch: Record<string, unknown>): Promise<Listing> {
    const draft = await findOwnDraft(id, userId)
    // Checked as a whole, because the attributes depend on the category
    const updated = await listings.updateDraft(id, parseInput(createListingSchema, { ...draft, ...patch }))
    if (!updated) throw notDraft()
    return updated
  }

  async function publish(id: string, userId: string): Promise<Listing> {
    const draft = await findOwnDraft(id, userId)
    // If markLive() fails, the listing stays a draft, and publishing again gets the same auction back
    const { startPrice, minIncrement, endsAt } = await openAuction({
      auctionId: id,
      sellerId: userId,
      startPrice: draft.startPrice,
      minIncrement: draft.minIncrement,
      durationMinutes: draft.durationMinutes,
    })
    // The seller may have edited the prices since then, but bids follow the open auction, so the listing must too
    if (startPrice !== draft.startPrice || minIncrement !== draft.minIncrement) {
      await listings.updateDraft(id, parseInput(createListingSchema, { ...draft, startPrice, minIncrement }))
    }
    await listings.markLive(id, endsAt)
    return { ...draft, startPrice, minIncrement, status: 'live', endsAt }
  }

  async function findOwnDraft(id: string, userId: string): Promise<Listing> {
    const listing = await listings.findById(id)
    if (!listing) throw notFound()
    if (listing.sellerId !== userId) throw new AppError('FORBIDDEN', 'This is not your listing')
    if (listing.status !== 'draft') throw notDraft()
    return listing
  }

  return { get, edit, publish }
}

const notFound = () => new AppError('LISTING_NOT_FOUND', 'No such listing')
const notDraft = () => new AppError('LISTING_NOT_DRAFT', 'This listing is already published')
