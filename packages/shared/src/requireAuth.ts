import type { RequestHandler } from 'express'
import jwt from 'jsonwebtoken'
import { z } from 'zod'
import { AppError } from './errors.ts'
import { accessTokenClaimsSchema, jwtSecretSchema } from './schemas.ts'
import type { AccessTokenClaims } from './types.ts'

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace -- the only way to add req.user
  namespace Express {
    interface Request {
      user?: AccessTokenClaims
    }
  }
}

const payloadSchema = accessTokenClaimsSchema.extend({ exp: z.number() })

export const requireAuth: RequestHandler = (req, _res, next) => {
  // Outside the try, so a missing secret is a server error and not a 401
  const secret = jwtSecretSchema.parse(process.env.JWT_SECRET)
  req.user = verifyAccessToken(req.headers.authorization, secret)
  next()
}

function verifyAccessToken(header: string | undefined, secret: string): AccessTokenClaims {
  try {
    const token = z.string().startsWith('Bearer ').parse(header).slice('Bearer '.length)
    const { sub, name } = payloadSchema.parse(jwt.verify(token, secret, { algorithms: ['HS256'] }))
    return { sub, name }
  } catch {
    throw new AppError('UNAUTHENTICATED', 'Please log in to continue')
  }
}
