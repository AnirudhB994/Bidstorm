import { AppError, type ErrorCode } from '@bidstorm/shared/errors'
import { requireAuth } from '@bidstorm/shared/requireAuth'
import { accessTokenClaimsSchema, placeBidSchema } from '@bidstorm/shared/schemas'
import { Router, type Request } from 'express'
import { z } from 'zod'
import { parseInput } from '../parseInput.ts'
import { placeBid } from './placeBid.ts'
import { getRecentBids, getSnapshot, getSnapshots } from './snapshot.ts'

const refusalMessages: Partial<Record<ErrorCode, string>> = {
  AUCTION_NOT_FOUND: 'Auction not found',
  OWN_AUCTION: "You can't bid on your own auction",
  AUCTION_CLOSED: 'This auction has ended',
  ALREADY_HIGHEST: 'You already have the highest bid',
  BID_TOO_LOW: 'Your bid is below the next minimum bid',
  IDEMPOTENCY_KEY_REUSED: 'This Idempotency-Key was already used for a different bid',
}

const idempotencyKeySchema = z.uuid('Send a UUID in the Idempotency-Key header')
const auctionIdSchema = z.uuid('Not an auction ID')
const auctionIdsSchema = z.object({
  ids: z
    .string('Send at least one auction ID')
    .transform((ids) => ids.split(','))
    .pipe(z.array(auctionIdSchema).max(50, 'Send at most 50 auction IDs')),
})

export function createBiddingRouter(): Router {
  const router = Router()

  router.get('/', async (req, res) => {
    const { ids } = parseInput(auctionIdsSchema, req.query)
    res.json({ auctions: await getSnapshots(ids) })
  })

  router.get('/:id', async (req, res) => {
    const id = auctionId(req)
    const auction = await getSnapshot(id)
    if (!auction) throw refusal('AUCTION_NOT_FOUND')
    res.json({ auction, bids: await getRecentBids(id) })
  })

  router.post('/:id/bids', requireAuth, async (req, res) => {
    const bidder = accessTokenClaimsSchema.parse(req.user)
    const result = await placeBid({
      auctionId: auctionId(req),
      bidderId: bidder.sub,
      bidderName: bidder.name,
      amount: parseInput(placeBidSchema, req.body).amount,
      idempotencyKey: parseInput(idempotencyKeySchema, req.get('Idempotency-Key')),
    })
    if (result.kind === 'rejected') throw refusal(result.code, result.nextMinimumBid)
    if (result.kind === 'replayed') res.json({ bid: result.bid })
    else res.status(201).json({ bid: result.bid, auction: result.auction })
  })

  return router
}

const auctionId = (req: Request) => parseInput(auctionIdSchema, req.params.id)

const refusal = (code: ErrorCode, nextMinimumBid?: number) =>
  new AppError(
    code,
    refusalMessages[code] ?? 'Your bid was not accepted',
    nextMinimumBid === undefined ? undefined : { nextMinimumBid },
  )
