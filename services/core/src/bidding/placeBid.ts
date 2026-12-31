import type { ErrorCode } from '@bidstorm/shared/errors'
import type { AuctionSnapshot, Bid } from '@bidstorm/shared/types'
import pg from 'pg'
import { pool } from './db.ts'
import { auctionColumns, bidColumns, toBid, toSnapshot, type AuctionRow, type BidRow } from './snapshot.ts'

type PlaceBidInput = {
  auctionId: string
  bidderId: string
  bidderName: string
  amount: number
  idempotencyKey: string
}

export type PlaceBidResult =
  | { kind: 'accepted'; bid: Bid; auction: AuctionSnapshot; extended: boolean }
  | { kind: 'replayed'; bid: Bid }
  | { kind: 'rejected'; code: ErrorCode; nextMinimumBid?: number }

const UNIQUE_VIOLATION = '23505'

export async function placeBid(input: PlaceBidInput): Promise<PlaceBidResult> {
  for (;;) {
    const result = await tryPlaceBid(input)
    if (result) return result
  }
}

/** Returns null if the auction changed before the reason was read, so the bid deserves another try. */
async function tryPlaceBid(input: PlaceBidInput): Promise<PlaceBidResult | null> {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const accepted = await acceptBid(client, input)
    // On a refusal nothing was written, and the reads below see the latest committed data
    await client.query('COMMIT')
    return accepted ?? (await explainRefusal(client, input))
  } catch (err) {
    // If the connection itself is broken, ROLLBACK fails too, and the first error is the useful one
    await client.query('ROLLBACK').catch(() => undefined)
    if (err instanceof pg.DatabaseError && err.code === UNIQUE_VIOLATION) {
      return { kind: 'rejected', code: 'IDEMPOTENCY_KEY_REUSED' }
    }
    throw err
  } finally {
    client.release()
  }
}

/** One statement checks every rule and moves the price, so competing bids queue on the row lock. */
async function acceptBid(client: pg.PoolClient, input: PlaceBidInput): Promise<PlaceBidResult | null> {
  const { auctionId, bidderId, bidderName, amount, idempotencyKey } = input
  const updated = await client.query<AuctionRow & { extended: boolean }>(
    `UPDATE auctions SET
       current_price = $2, highest_bidder_id = $3, highest_bidder_name = $4,
       bid_count = bid_count + 1,
       ends_at = GREATEST(ends_at, now() + make_interval(secs => $5))
     WHERE id = $1 AND status = 'live' AND ends_at > now()
       AND seller_id <> $3
       AND highest_bidder_id IS DISTINCT FROM $3
       AND $2 >= CASE WHEN highest_bidder_id IS NULL THEN start_price
                      ELSE current_price + min_increment END
     RETURNING ${auctionColumns}, ends_at = now() + make_interval(secs => $5) AS extended`,
    // parseEnv() checks ANTI_SNIPE_SECONDS at startup
    [auctionId, amount, bidderId, bidderName, Number(process.env.ANTI_SNIPE_SECONDS)],
  )
  const auction = updated.rows[0]
  if (!auction) return null

  const inserted = await client.query<BidRow>(
    `INSERT INTO bids (auction_id, bidder_id, bidder_name, amount, idempotency_key)
     VALUES ($1, $2, $3, $4, $5) RETURNING ${bidColumns}`,
    [auctionId, bidderId, bidderName, amount, idempotencyKey],
  )
  const bid = inserted.rows[0]
  if (!bid) throw new Error('The bid insert returned no row')
  return { kind: 'accepted', bid: toBid(bid), auction: toSnapshot(auction), extended: auction.extended }
}

async function explainRefusal(client: pg.PoolClient, input: PlaceBidInput): Promise<PlaceBidResult | null> {
  const { auctionId, bidderId, amount, idempotencyKey } = input
  const earlier = await client.query<BidRow>(
    `SELECT ${bidColumns} FROM bids WHERE bidder_id = $1 AND idempotency_key = $2`,
    [bidderId, idempotencyKey],
  )
  const bid = earlier.rows[0]
  if (bid) {
    return bid.auction_id === auctionId && bid.amount === amount
      ? { kind: 'replayed', bid: toBid(bid) }
      : { kind: 'rejected', code: 'IDEMPOTENCY_KEY_REUSED' }
  }

  const { rows } = await client.query<AuctionRow & { seller_id: string; ended: boolean }>(
    `SELECT ${auctionColumns}, seller_id, ends_at <= now() AS ended FROM auctions WHERE id = $1`,
    [auctionId],
  )
  const auction = rows[0]
  if (!auction) return { kind: 'rejected', code: 'AUCTION_NOT_FOUND' }
  if (auction.seller_id === bidderId) return { kind: 'rejected', code: 'OWN_AUCTION' }
  if (auction.status === 'closed' || auction.ended) return { kind: 'rejected', code: 'AUCTION_CLOSED' }
  if (auction.highest_bidder_id === bidderId) return { kind: 'rejected', code: 'ALREADY_HIGHEST' }
  const { nextMinimumBid } = toSnapshot(auction)
  return amount < nextMinimumBid ? { kind: 'rejected', code: 'BID_TOO_LOW', nextMinimumBid } : null
}
