import { AppError } from '@bidstorm/shared/errors'
import { requireAuth } from '@bidstorm/shared/requireAuth'
import { createListingSchema, listingSearchSchema } from '@bidstorm/shared/schemas'
import { Router, type Request, type RequestHandler } from 'express'
import { z } from 'zod'
import type { PrismaClient } from '../generated/prisma/client.ts'
import { parseInput } from '../parseInput.ts'
import { createListingRepository } from './listingRepository.ts'
import { createListingService } from './service.ts'

const patchSchema = z.record(z.string(), z.unknown())

export function createListingsRouter(db: PrismaClient): Router {
  const listings = createListingRepository(db)
  const service = createListingService(listings)
  const router = Router()

  router.get('/', optionalAuth, async (req, res) => {
    const { seller, ...search } = parseInput(listingSearchSchema, req.query)
    if (seller && !req.user) throw new AppError('UNAUTHENTICATED', 'Please log in to continue')
    res.json(await listings.search({ ...search, sellerId: seller && req.user?.sub }))
  })

  router.get('/:id', optionalAuth, async (req, res) => {
    res.json({ listing: await service.get(listingId(req), req.user?.sub) })
  })

  router.post('/', requireAuth, async (req, res) => {
    const input = parseInput(createListingSchema, req.body)
    res.status(201).json({ listing: await listings.create({ ...input, sellerId: userId(req) }) })
  })

  router.patch('/:id', requireAuth, async (req, res) => {
    const patch = parseInput(patchSchema, req.body)
    res.json({ listing: await service.edit(listingId(req), userId(req), patch) })
  })

  router.post('/:id/publish', requireAuth, async (req, res) => {
    res.json({ listing: await service.publish(listingId(req), userId(req)) })
  })

  return router
}

// A visitor may be logged out, but an expired token still gets a 401, so the web app refreshes it
const optionalAuth: RequestHandler = (req, res, next) =>
  req.headers.authorization ? requireAuth(req, res, next) : next()

const listingId = (req: Request) => parseInput(z.uuid('Not a listing ID'), req.params.id)
const userId = (req: Request) => req.user?.sub ?? ''
