import { randomUUID } from 'node:crypto'
import { pool } from './db.ts'
import { openAuction } from './openAuction.ts'

/** Opens an auction for a test and returns its ID. A negative duration gives one that has already ended. */
export async function seedAuction(overrides: Partial<Parameters<typeof openAuction>[0]> = {}): Promise<string> {
  const { auctionId } = await openAuction({
    auctionId: randomUUID(),
    sellerId: randomUUID(),
    startPrice: 10_000,
    minIncrement: 100,
    durationMinutes: 60,
    ...overrides,
  })
  return auctionId
}

export async function countBids(auctionId: string): Promise<number> {
  const { rows } = await pool.query<{ count: number }>(
    'SELECT count(*)::int AS count FROM bids WHERE auction_id = $1',
    [auctionId],
  )
  return rows[0]?.count ?? 0
}
