import type { AuctionSnapshot } from '@bidstorm/shared/types'
import { pool } from './db.ts'
import { getSnapshot } from './snapshot.ts'

type OpenAuctionInput = {
  auctionId: string
  sellerId: string
  startPrice: number
  minIncrement: number
  durationMinutes: number
}

/** Safe to repeat: a second call for the same ID returns the first auction unchanged. */
export async function openAuction(input: OpenAuctionInput): Promise<AuctionSnapshot> {
  // The database's clock sets the end time, so the app's clock never matters
  await pool.query(
    `INSERT INTO auctions (id, seller_id, start_price, min_increment, ends_at)
     VALUES ($1, $2, $3, $4, now() + make_interval(mins => $5))
     ON CONFLICT (id) DO NOTHING`,
    [input.auctionId, input.sellerId, input.startPrice, input.minIncrement, input.durationMinutes],
  )
  const auction = await getSnapshot(input.auctionId)
  if (!auction) throw new Error(`Auction ${input.auctionId} is missing right after it was opened`)
  return auction
}
