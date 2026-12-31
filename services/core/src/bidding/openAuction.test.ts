import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import { pool } from './db.ts'
import { checkBiddingDb, openAuction } from './index.ts'

const newAuction = () => ({
  auctionId: randomUUID(),
  sellerId: randomUUID(),
  startPrice: 10_000,
  minIncrement: 100,
  durationMinutes: 60,
})

test('opens a live auction that ends after its duration', async () => {
  const input = newAuction()
  const auction = await openAuction(input)
  expect(auction).toEqual({
    auctionId: input.auctionId,
    status: 'live',
    startPrice: 10_000,
    minIncrement: 100,
    currentPrice: null,
    nextMinimumBid: 10_000,
    bidCount: 0,
    highestBidderId: null,
    highestBidderName: null,
    endsAt: expect.any(String),
    serverNow: expect.any(String),
  })
  const minutesLeft = (Date.parse(auction.endsAt) - Date.parse(auction.serverNow)) / 60_000
  expect(minutesLeft).toBeGreaterThan(59)
  expect(minutesLeft).toBeLessThanOrEqual(60)
})

test('opening twice leaves one row with the original end time and price', async () => {
  const input = newAuction()
  const first = await openAuction(input)
  const second = await openAuction({ ...input, startPrice: 1, durationMinutes: 5 })
  expect(second).toEqual({ ...first, serverNow: expect.any(String) })

  const { rowCount } = await pool.query('SELECT 1 FROM auctions WHERE id = $1', [input.auctionId])
  expect(rowCount).toBe(1)
})

test('10 copies of one request at once open one auction', async () => {
  const input = newAuction()
  const results = await Promise.all(Array.from({ length: 10 }, () => openAuction(input)))
  expect(new Set(results.map((a) => a.endsAt)).size).toBe(1)
})

test('after a bid, the next minimum is the current price plus the increment', async () => {
  const input = newAuction()
  await openAuction(input)
  await pool.query('UPDATE auctions SET current_price = 12000, bid_count = 1 WHERE id = $1', [input.auctionId])
  expect(await openAuction(input)).toMatchObject({ currentPrice: 12_000, nextMinimumBid: 12_100, bidCount: 1 })
})

test('the readiness check reaches bidding_db', async () => {
  await expect(checkBiddingDb()).resolves.not.toThrow()
})
