import type { AuctionSnapshot } from '@bidstorm/shared/types'
import { pool } from './db.ts'

type AuctionRow = {
  id: string
  status: 'live' | 'closed'
  start_price: number
  min_increment: number
  current_price: number | null
  bid_count: number
  highest_bidder_id: string | null
  highest_bidder_name: string | null
  ends_at: Date
  server_now: Date
}

export async function getSnapshot(auctionId: string): Promise<AuctionSnapshot | null> {
  const { rows } = await pool.query<AuctionRow>(
    `SELECT id, status, start_price, min_increment, current_price, bid_count,
            highest_bidder_id, highest_bidder_name, ends_at, now() AS server_now
     FROM auctions WHERE id = $1`,
    [auctionId],
  )
  return rows[0] ? toSnapshot(rows[0]) : null
}

function toSnapshot(row: AuctionRow): AuctionSnapshot {
  return {
    auctionId: row.id,
    status: row.status,
    startPrice: row.start_price,
    minIncrement: row.min_increment,
    currentPrice: row.current_price,
    nextMinimumBid: row.current_price === null ? row.start_price : row.current_price + row.min_increment,
    bidCount: row.bid_count,
    highestBidderId: row.highest_bidder_id,
    highestBidderName: row.highest_bidder_name,
    endsAt: row.ends_at.toISOString(),
    serverNow: row.server_now.toISOString(),
  }
}
