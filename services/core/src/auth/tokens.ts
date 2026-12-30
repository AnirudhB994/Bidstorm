import { createHash, randomBytes } from 'node:crypto'
import { jwtSecretSchema } from '@bidstorm/shared/schemas'
import type { AccessTokenClaims } from '@bidstorm/shared/types'
import jwt from 'jsonwebtoken'

export function signAccessToken({ sub, name }: AccessTokenClaims): string {
  const secret = jwtSecretSchema.parse(process.env.JWT_SECRET)
  return jwt.sign({ sub, name }, secret, { algorithm: 'HS256', expiresIn: '15m' })
}

export function newRefreshToken(): string {
  return randomBytes(32).toString('base64url')
}

// A fast hash is enough here: the token is random, so it can't be guessed like a password
export function hashRefreshToken(raw: string): string {
  return createHash('sha256').update(raw).digest('hex')
}
