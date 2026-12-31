import type { AuctionSnapshot, Bid } from '@bidstorm/shared/types'
import { pool } from './db.ts'

export type AuctionRow = {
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

export type BidRow = {
  id: string
  auction_id: string
  bidder_id: string
  bidder_name: string
  amount: number
  created_at: Date
}

export const auctionColumns = `id, status, start_price, min_increment, current_price, bid_count,
  highest_bidder_id, highest_bidder_name, ends_at, now() AS server_now`
export const bidColumns = 'id, auction_id, bidder_id, bidder_name, amount, created_at'

export async function getSnapshot(auctionId: string): Promise<AuctionSnapshot | null> {
  const [auction] = await getSnapshots([auctionId])
  return auction ?? null
}

/** Leaves out unknown IDs, and returns the rest in no particular order. */
export async function getSnapshots(auctionIds: string[]): Promise<AuctionSnapshot[]> {
  const { rows } = await pool.query<AuctionRow>(`SELECT ${auctionColumns} FROM auctions WHERE id = ANY($1)`, [
    auctionIds,
  ])
  return rows.map(toSnapshot)
}

export async function getRecentBids(auctionId: string): Promise<Bid[]> {
  const { rows } = await pool.query<BidRow>(
    `SELECT ${bidColumns} FROM bids WHERE auction_id = $1 ORDER BY id DESC LIMIT 20`,
    [auctionId],
  )
  return rows.map(toBid)
}

export function toSnapshot(row: AuctionRow): AuctionSnapshot {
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

export function toBid(row: BidRow): Bid {
  return {
    id: row.id,
    auctionId: row.auction_id,
    bidderId: row.bidder_id,
    bidderName: row.bidder_name,
    amount: row.amount,
    createdAt: row.created_at.toISOString(),
  }
}
