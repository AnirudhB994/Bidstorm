import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { AppError, type ErrorBody } from '@bidstorm/shared/errors'
import { logger } from '@bidstorm/shared/logger'
import express, { type ErrorRequestHandler } from 'express'
import type { Redis } from 'ioredis'
import { pinoHttp } from 'pino-http'
import { z } from 'zod'
import { createAuthRouter } from './auth/routes.ts'
import { createBiddingRouter } from './bidding/index.ts'
import type { PrismaClient } from './generated/prisma/client.ts'
import { createListingsRouter } from './listings/routes.ts'

const READY_TIMEOUT_MS = 2000

export type AppDeps = {
  db: PrismaClient
  redis: Redis
  readyChecks: Record<string, () => Promise<unknown>>
}

export function createApp({ db, redis, readyChecks }: AppDeps): express.Express {
  const app = express()
  app.disable('x-powered-by')

  app.get('/health/live', (_req, res) => {
    res.json({ status: 'ok' })
  })

  app.get('/health/ready', async (_req, res) => {
    const results = await Promise.all(
      Object.entries(readyChecks).map(async ([name, check]) => [name, await runCheck(name, check)] as const),
    )
    const ready = results.every(([, result]) => result === 'ok')
    res.status(ready ? 200 : 503).json({
      status: ready ? 'ok' : 'unavailable',
      checks: Object.fromEntries(results),
    })
  })

  // After the health routes, so regular health checks don't fill the log
  app.use(
    pinoHttp({
      logger,
      genReqId: (_req, res) => {
        const id = randomUUID()
        res.setHeader('X-Request-Id', id)
        return id
      },
    }),
  )
  app.use(express.json())

  app.use('/api/v1/auth', createAuthRouter({ db, redis }))
  app.use('/api/v1/listings', createListingsRouter(db))
  app.use('/api/v1/auctions', createBiddingRouter())

  app.use(() => {
    throw new AppError('NOT_FOUND', 'No such route')
  })
  app.use(errorHandler)
  return app
}

async function runCheck(name: string, check: () => Promise<unknown>): Promise<'ok' | 'down'> {
  try {
    await Promise.race([
      check(),
      delay(READY_TIMEOUT_MS, undefined, { ref: false }).then(() => {
        throw new Error(`No answer within ${READY_TIMEOUT_MS} ms`)
      }),
    ])
    return 'ok'
  } catch (err) {
    logger.warn({ err, check: name }, 'Readiness check failed')
    return 'down'
  }
}

// Express and its body parser set a 4xx status on errors caused by the request
const badRequestSchema = z.object({ status: z.number().min(400).max(499) })

export const errorHandler: ErrorRequestHandler = (err: unknown, req, res, next) => {
  if (res.headersSent) {
    next(err)
    return
  }
  const appError = toAppError(err)
  const requestId = String(req.id)
  if (appError.code === 'INTERNAL_ERROR') logger.error({ err, requestId }, 'Unexpected error')

  const { code, message, details, status } = appError
  const body: ErrorBody = { error: { code, message, requestId, details } }
  res.status(status).json(body)
}

function toAppError(err: unknown): AppError {
  if (err instanceof AppError) return err
  if (badRequestSchema.safeParse(err).success) {
    return new AppError('VALIDATION_FAILED', 'The request could not be read')
  }
  return new AppError('INTERNAL_ERROR', 'Something went wrong. Please try again')
}
