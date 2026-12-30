import { AppError } from '@bidstorm/shared/errors'
import type { LoginInput, RegisterInput } from '@bidstorm/shared/schemas'
import { Prisma, type PrismaClient } from '../generated/prisma/client.ts'
import { hashPassword, verifyPassword } from './passwords.ts'
import { hashRefreshToken, newRefreshToken } from './tokens.ts'

export const REFRESH_TOKEN_DAYS = 7

export type AuthUser = { id: string; email: string; name: string }
export type Session = { user: AuthUser; refreshToken: string }

const userFields = { id: true, email: true, name: true } as const

export function createAuthService(db: PrismaClient) {
  async function register({ email, password, name }: RegisterInput): Promise<Session> {
    const refreshToken = newRefreshToken()
    try {
      const user = await db.user.create({
        data: {
          email,
          name,
          passwordHash: await hashPassword(password),
          refreshTokens: { create: tokenRow(refreshToken) },
        },
        select: userFields,
      })
      return { user, refreshToken }
    } catch (err) {
      // P2002 is a unique constraint failure. Letting the database decide covers two sign-ups at once
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new AppError('EMAIL_TAKEN', 'This email is already registered')
      }
      throw err
    }
  }

  async function login({ email, password }: LoginInput): Promise<Session> {
    const found = await db.user.findUnique({ where: { email } })
    const passwordOk = await verifyPassword(password, found?.passwordHash)
    if (!found || !passwordOk) throw new AppError('INVALID_CREDENTIALS', 'Wrong email or password')

    const refreshToken = newRefreshToken()
    await db.refreshToken.create({ data: { userId: found.id, ...tokenRow(refreshToken) } })
    return { user: { id: found.id, email: found.email, name: found.name }, refreshToken }
  }

  function rotateRefreshToken(raw: string): Promise<Session> {
    return db.$transaction(async (tx) => {
      // One conditional update, so only one of several simultaneous requests can use the token
      const [used] = await tx.refreshToken.updateManyAndReturn({
        where: { tokenHash: hashRefreshToken(raw), revokedAt: null, expiresAt: { gt: new Date() } },
        data: { revokedAt: new Date() },
        select: { user: { select: userFields } },
      })
      if (!used) throw new AppError('UNAUTHENTICATED', 'Please log in to continue')

      const refreshToken = newRefreshToken()
      await tx.refreshToken.create({ data: { userId: used.user.id, ...tokenRow(refreshToken) } })
      return { user: used.user, refreshToken }
    })
  }

  async function logout(raw: string): Promise<void> {
    await db.refreshToken.updateMany({
      where: { tokenHash: hashRefreshToken(raw), revokedAt: null },
      data: { revokedAt: new Date() },
    })
  }

  async function getUser(id: string): Promise<AuthUser> {
    const user = await db.user.findUnique({ where: { id }, select: userFields })
    if (!user) throw new AppError('UNAUTHENTICATED', 'Please log in to continue')
    return user
  }

  return { register, login, rotateRefreshToken, logout, getUser }
}

function tokenRow(raw: string) {
  return {
    tokenHash: hashRefreshToken(raw),
    expiresAt: new Date(Date.now() + REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000),
  }
}
