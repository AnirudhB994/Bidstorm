import { randomUUID } from 'node:crypto'
import type { PoolClient } from 'pg'
import { beforeAll, expect, test, vi } from 'vitest'
import { pool } from './db.ts'
import { placeBid } from './placeBid.ts'
import { getSnapshot } from './snapshot.ts'
import { countBids, seedAuction } from './testHelpers.ts'

// With no connections open yet, the first bid can finish before the others even connect, which hides a race
beforeAll(async () => {
  const clients = await Promise.all(Array.from({ length: pool.options.max }, () => pool.connect()))
  clients.forEach((client) => client.release())
})

const newBid = (auctionId: string, amount = 10_000) => ({
  auctionId,
  bidderId: randomUUID(),
  bidderName: 'b',
  amount,
  idempotencyKey: randomUUID(),
})

test('200 equal bids at once: exactly one is accepted', async () => {
  const auctionId = await seedAuction({ startPrice: 10_000, minIncrement: 100 })
  const results = await Promise.all(Array.from({ length: 200 }, () => placeBid(newBid(auctionId))))
  expect(results.filter((r) => r.kind === 'accepted')).toHaveLength(1)
  expect(await countBids(auctionId)).toBe(1)
})

test('200 different amounts in random order: the highest wins and stored bids only increase', async () => {
  const auctionId = await seedAuction()
  const bids = Array.from({ length: 200 }, (_, i) => ({ bid: newBid(auctionId, 10_000 + i * 100), order: Math.random() }))
    .sort((a, b) => a.order - b.order)
    .map(({ bid }) => bid)
  const results = await Promise.all(bids.map(placeBid))

  const { rows } = await pool.query<{ amount: number }>(
    'SELECT amount FROM bids WHERE auction_id = $1 ORDER BY id',
    [auctionId],
  )
  const amounts = rows.map((row) => row.amount)
  expect(amounts).toHaveLength(results.filter((r) => r.kind === 'accepted').length)
  expect(amounts).toEqual([...new Set(amounts)].sort((a, b) => a - b))
  expect(amounts.at(-1)).toBe(29_900)
  expect(await getSnapshot(auctionId)).toMatchObject({ currentPrice: 29_900, bidCount: amounts.length })
})

test('10 copies of one request at once: 1 accepted, 9 replayed, 1 row stored', async () => {
  const auctionId = await seedAuction()
  const bid = newBid(auctionId)
  const results = await Promise.all(Array.from({ length: 10 }, () => placeBid(bid)))
  expect(results.filter((r) => r.kind === 'accepted')).toHaveLength(1)
  expect(results.filter((r) => r.kind === 'replayed')).toHaveLength(9)
  expect(new Set(results.map((r) => (r.kind === 'rejected' ? r.code : r.bid.id))).size).toBe(1)
  expect(await countBids(auctionId)).toBe(1)
})

test('an accepted bid returns the stored bid and the new auction state', async () => {
  const auctionId = await seedAuction()
  const bid = newBid(auctionId)
  expect(await placeBid(bid)).toEqual({
    kind: 'accepted',
    bid: {
      id: expect.stringMatching(/^\d+$/),
      auctionId,
      bidderId: bid.bidderId,
      bidderName: 'b',
      amount: 10_000,
      createdAt: expect.any(String),
    },
    auction: { ...(await getSnapshot(auctionId)), serverNow: expect.any(String) },
    extended: false,
  })
})

test('a retry still returns the first bid after someone else outbids it', async () => {
  const auctionId = await seedAuction()
  const bid = newBid(auctionId)
  const first = await placeBid(bid)
  await placeBid(newBid(auctionId, 20_000))
  expect(await placeBid(bid)).toEqual({ kind: 'replayed', bid: expect.objectContaining({ amount: 10_000 }) })
  expect(first).toMatchObject({ kind: 'accepted' })
  expect(await countBids(auctionId)).toBe(2)
})

test('the same key with a higher amount is refused and the price does not change', async () => {
  const auctionId = await seedAuction()
  const bid = newBid(auctionId)
  await placeBid(bid)
  const reused = { kind: 'rejected', code: 'IDEMPOTENCY_KEY_REUSED' }
  expect(await placeBid({ ...bid, amount: 20_000 })).toEqual(reused)
  expect(await getSnapshot(auctionId)).toMatchObject({ currentPrice: 10_000, bidCount: 1 })

  // Once outbid, the update itself succeeds and only the unique key stops the bid
  await placeBid(newBid(auctionId, 15_000))
  expect(await placeBid({ ...bid, amount: 20_000 })).toEqual(reused)
  expect(await getSnapshot(auctionId)).toMatchObject({ currentPrice: 15_000, bidCount: 2 })
})

test('the same key on another auction is refused and that auction does not change', async () => {
  const bid = newBid(await seedAuction())
  await placeBid(bid)
  const auctionId = await seedAuction()
  expect(await placeBid({ ...bid, auctionId })).toEqual({ kind: 'rejected', code: 'IDEMPOTENCY_KEY_REUSED' })
  expect(await getSnapshot(auctionId)).toMatchObject({ currentPrice: null, bidCount: 0 })
})

test('an unknown auction is not found', async () => {
  expect(await placeBid(newBid(randomUUID()))).toEqual({ kind: 'rejected', code: 'AUCTION_NOT_FOUND' })
})

test('a seller cannot bid on their own auction', async () => {
  const sellerId = randomUUID()
  const bid = { ...newBid(await seedAuction({ sellerId })), bidderId: sellerId }
  expect(await placeBid(bid)).toEqual({ kind: 'rejected', code: 'OWN_AUCTION' })
})

test('a closed auction refuses bids', async () => {
  const auctionId = await seedAuction()
  await pool.query("UPDATE auctions SET status = 'closed' WHERE id = $1", [auctionId])
  expect(await placeBid(newBid(auctionId))).toEqual({ kind: 'rejected', code: 'AUCTION_CLOSED' })
})

test('an auction past its end time refuses bids, even before it is marked closed', async () => {
  const auctionId = await seedAuction({ durationMinutes: -1 })
  expect(await placeBid(newBid(auctionId))).toEqual({ kind: 'rejected', code: 'AUCTION_CLOSED' })
})

test('the highest bidder cannot outbid themselves', async () => {
  const bid = newBid(await seedAuction())
  await placeBid(bid)
  const higher = { ...bid, amount: 20_000, idempotencyKey: randomUUID() }
  expect(await placeBid(higher)).toEqual({ kind: 'rejected', code: 'ALREADY_HIGHEST' })
})

test('a bid below the next minimum is too low and says what the minimum is', async () => {
  const auctionId = await seedAuction()
  await placeBid(newBid(auctionId))
  const tooLow = { kind: 'rejected', code: 'BID_TOO_LOW', nextMinimumBid: 10_100 }
  expect(await placeBid(newBid(auctionId, 10_099))).toEqual(tooLow)
  expect(await placeBid(newBid(auctionId, 10_100))).toMatchObject({ kind: 'accepted' })
})

test('the first bid may equal the start price, but not one paisa less', async () => {
  const auctionId = await seedAuction()
  const tooLow = { kind: 'rejected', code: 'BID_TOO_LOW', nextMinimumBid: 10_000 }
  expect(await placeBid(newBid(auctionId, 9_999))).toEqual(tooLow)
  expect(await placeBid(newBid(auctionId, 10_000))).toMatchObject({ kind: 'accepted' })
})

test('a bid in the last 2 minutes moves the end time to 2 minutes from now', async () => {
  const auctionId = await seedAuction({ durationMinutes: 1 })
  const result = await placeBid(newBid(auctionId))
  if (result.kind !== 'accepted') throw new Error(`Expected accepted, got ${result.kind}`)
  expect(result.extended).toBe(true)
  expect(Date.parse(result.auction.endsAt) - Date.parse(result.auction.serverNow)).toBe(120_000)
})

test('a bid is retried when the auction changes before the rejection reason is read', async () => {
  const auctionId = await seedAuction()
  const bid = newBid(auctionId)
  await placeBid(bid)

  // The leader's new bid is refused, then a rival takes the lead before the reason is read
  pool.once('acquire', (client: PoolClient) => {
    const query = client.query.bind(client) as (...args: unknown[]) => Promise<unknown>
    const spy = vi.spyOn(client, 'query').mockImplementation((async (...args: unknown[]) => {
      const result = await query(...args)
      if (String(args[0]).includes('FROM bids')) {
        spy.mockRestore()
        await placeBid(newBid(auctionId, 11_000))
      }
      return result
    }) as never)
  })
  const higher = { ...bid, amount: 20_000, idempotencyKey: randomUUID() }
  expect(await placeBid(higher)).toMatchObject({ kind: 'accepted', auction: { currentPrice: 20_000, bidCount: 3 } })
})
