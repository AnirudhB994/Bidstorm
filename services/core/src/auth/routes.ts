import { AppError } from '@bidstorm/shared/errors'
import { requireAuth } from '@bidstorm/shared/requireAuth'
import { loginSchema, registerSchema } from '@bidstorm/shared/schemas'
import { parseCookie } from 'cookie'
import { Router, type CookieOptions, type Request, type RequestHandler, type Response } from 'express'
import type { Redis } from 'ioredis'
import type { PrismaClient } from '../generated/prisma/client.ts'
import { parseInput } from '../parseInput.ts'
import { createAuthService, REFRESH_TOKEN_DAYS, type Session } from './service.ts'
import { signAccessToken } from './tokens.ts'

const COOKIE = 'refresh_token'
const ATTEMPTS_PER_MINUTE = 5

export function createAuthRouter({ db, redis }: { db: PrismaClient; redis: Redis }): Router {
  const auth = createAuthService(db)
  const router = Router()

  router.post('/register', limitAttempts(redis, 'register'), async (req, res) => {
    sendSession(res.status(201), await auth.register(parseInput(registerSchema, req.body)))
  })

  router.post('/login', limitAttempts(redis, 'login'), async (req, res) => {
    sendSession(res, await auth.login(parseInput(loginSchema, req.body)))
  })

  // A failed refresh keeps the cookie, because another tab may have just replaced it
  router.post('/refresh', async (req, res) => {
    sendSession(res, await auth.rotateRefreshToken(readCookie(req)))
  })

  router.post('/logout', async (req, res) => {
    await auth.logout(readCookie(req))
    res.clearCookie(COOKIE, cookieOptions()).status(204).end()
  })

  router.get('/me', requireAuth, async (req, res) => {
    res.json({ user: await auth.getUser(req.user?.sub ?? '') })
  })

  return router
}

function limitAttempts(redis: Redis, action: 'login' | 'register'): RequestHandler {
  return async (req, _res, next) => {
    const key = `${action}-limit:${req.ip}`
    // Both commands run together, so a crash can't leave a counter that never expires
    const results = await redis.multi().incr(key).expire(key, 60, 'NX').exec()
    if (Number(results?.[0]?.[1]) > ATTEMPTS_PER_MINUTE) {
      throw new AppError('RATE_LIMITED', 'Too many attempts. Try again in a minute')
    }
    next()
  }
}

function sendSession(res: Response, { user, refreshToken }: Session): void {
  res.cookie(COOKIE, refreshToken, { ...cookieOptions(), maxAge: REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000 })
  res.json({ user, accessToken: signAccessToken({ sub: user.id, name: user.name }) })
}

function readCookie(req: Request): string {
  return parseCookie(req.headers.cookie ?? '')[COOKIE] ?? ''
}

function cookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    path: '/api/v1/auth',
    secure: process.env.NODE_ENV === 'production',
  }
}
