import { randomUUID } from 'node:crypto'
import jwt from 'jsonwebtoken'
import request from 'supertest'
import { expect, test } from 'vitest'
import { db, redis } from '../../test/deps.ts'
import { createApp } from '../app.ts'
import { getSnapshot } from './snapshot.ts'
import { countBids, seedAuction } from './testHelpers.ts'

const app = createApp({ db, redis, readyChecks: {} })

function newBidder(name = 'Asha') {
  const id = randomUUID()
  const token = jwt.sign({ sub: id, name }, process.env.JWT_SECRET ?? '', { expiresIn: '15m' })
  return { id, name, token }
}

type BidOptions = { bidder?: ReturnType<typeof newBidder>; key?: string; body?: object }

function postBid(auctionId: string, { bidder, key, body = { amount: 10_000 } }: BidOptions) {
  const req = request(app).post(`/api/v1/auctions/${auctionId}/bids`)
  if (bidder) req.set('Authorization', `Bearer ${bidder.token}`)
  if (key) req.set('Idempotency-Key', key)
  return req.send(body)
}
const bidOf = (amount: number) => ({ bidder: newBidder(), key: randomUUID(), body: { amount } })

const getAuctions = (path: string) => request(app).get(`/api/v1/auctions${path}`)

test('a new bid returns 201, and its retry returns 200 with the same bid', async () => {
  const auctionId = await seedAuction()
  const bid = { bidder: newBidder('Ravi'), key: randomUUID() }

  const first = await postBid(auctionId, bid).expect(201)
  expect(first.body).toEqual({
    bid: {
      id: expect.any(String),
      auctionId,
      bidderId: bid.bidder.id,
      bidderName: 'Ravi',
      amount: 10_000,
      createdAt: expect.any(String),
    },
    auction: { ...(await getSnapshot(auctionId)), serverNow: expect.any(String) },
  })

  const retry = await postBid(auctionId, bid).expect(200)
  expect(retry.body).toEqual({ bid: first.body.bid })
  expect(await countBids(auctionId)).toBe(1)
})

test('the bidder comes from the token, not the body', async () => {
  const bidder = newBidder()
  const body = { amount: 10_000, bidderId: randomUUID(), bidderName: 'Someone else' }
  const res = await postBid(await seedAuction(), { bidder, key: randomUUID(), body }).expect(201)
  expect(res.body.bid).toMatchObject({ bidderId: bidder.id, bidderName: 'Asha' })
})

test('bidding needs a login', async () => {
  const auctionId = await seedAuction()
  const res = await postBid(auctionId, { key: randomUUID() }).expect(401)
  expect(res.body.error.code).toBe('UNAUTHENTICATED')
  expect(await countBids(auctionId)).toBe(0)
})

test.each([
  ['no key', { key: undefined }],
  ['a key that is not a UUID', { key: 'abc' }],
  ['no amount', { body: {} }],
  ['a decimal amount', { body: { amount: 10_000.5 } }],
  ['an amount sent as text', { body: { amount: '10000' } }],
  ['an amount above the price limit', { body: { amount: 100_000_001 } }],
])('a bid with %s gets VALIDATION_FAILED', async (_name, change) => {
  const auctionId = await seedAuction()
  const res = await postBid(auctionId, { ...bidOf(10_000), ...change }).expect(400)
  expect(res.body.error.code).toBe('VALIDATION_FAILED')
  expect(await countBids(auctionId)).toBe(0)
})

test('a bid that is too low gets 409 with the next minimum bid', async () => {
  const auctionId = await seedAuction()
  await postBid(auctionId, bidOf(10_000)).expect(201)
  const res = await postBid(auctionId, bidOf(10_050)).expect(409)
  expect(res.body.error).toEqual({
    code: 'BID_TOO_LOW',
    message: expect.any(String),
    requestId: res.get('X-Request-Id'),
    details: { nextMinimumBid: 10_100 },
  })
})

test('other refusals use the status from the plan and carry no details', async () => {
  const seller = newBidder()
  const own = await postBid(await seedAuction({ sellerId: seller.id }), { bidder: seller, key: randomUUID() }).expect(403)
  expect(own.body.error).toEqual({ code: 'OWN_AUCTION', message: expect.any(String), requestId: expect.any(String) })

  const ended = await postBid(await seedAuction({ durationMinutes: -1 }), bidOf(10_000)).expect(409)
  expect(ended.body.error.code).toBe('AUCTION_CLOSED')

  const unknown = await postBid(randomUUID(), bidOf(10_000)).expect(404)
  expect(unknown.body.error.code).toBe('AUCTION_NOT_FOUND')
})

test('anyone can read an auction with its last 20 bids, newest first', async () => {
  const auctionId = await seedAuction()
  for (let i = 0; i < 21; i++) await postBid(auctionId, bidOf(10_000 + i * 100)).expect(201)

  const { body } = await getAuctions(`/${auctionId}`).expect(200)
  expect(body.auction).toEqual({ ...(await getSnapshot(auctionId)), serverNow: expect.any(String) })
  expect(body.auction).toMatchObject({ currentPrice: 12_000, bidCount: 21 })
  expect(body.bids.map((bid: { amount: number }) => bid.amount)).toEqual(
    Array.from({ length: 20 }, (_, i) => 12_000 - i * 100),
  )
})

test('an unknown auction gets 404, and a malformed ID 400', async () => {
  expect((await getAuctions(`/${randomUUID()}`).expect(404)).body.error.code).toBe('AUCTION_NOT_FOUND')
  expect((await getAuctions('/nope').expect(400)).body.error.code).toBe('VALIDATION_FAILED')
})

test('several auctions can be read at once, and unknown IDs are left out', async () => {
  const [a, b] = [await seedAuction(), await seedAuction({ startPrice: 500 })]
  const { body } = await getAuctions(`?ids=${a},${b},${randomUUID()}`).expect(200)
  expect(body.auctions).toHaveLength(2)
  expect(body.auctions).toEqual(
    expect.arrayContaining([
      { ...(await getSnapshot(a)), serverNow: expect.any(String) },
      { ...(await getSnapshot(b)), serverNow: expect.any(String) },
    ]),
  )
})

test('reading several auctions takes 1 to 50 valid IDs', async () => {
  const ids = (count: number) => Array.from({ length: count }, () => randomUUID()).join(',')
  await getAuctions(`?ids=${ids(50)}`).expect(200, { auctions: [] })
  for (const query of [`?ids=${ids(51)}`, '?ids=', '?ids=nope', '']) {
    expect((await getAuctions(query).expect(400)).body.error.code).toBe('VALIDATION_FAILED')
  }
})
