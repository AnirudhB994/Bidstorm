import type { Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import { beforeEach, expect, test, vi } from 'vitest'
import { requireAuth } from './requireAuth.ts'

const secret = 's'.repeat(32)
const claims = { sub: '3f0c1f0e-6f0b-4c57-9d53-0d5c5a1f7c11', name: 'Asha' }

beforeEach(() => {
  vi.stubEnv('JWT_SECRET', secret)
})

function run(authorization?: string) {
  const req = { headers: { authorization } } as Request
  const next = vi.fn()
  requireAuth(req, {} as Response, next)
  return { req, next }
}

test('a valid token sets req.user to the claims only', () => {
  const { req, next } = run(`Bearer ${jwt.sign(claims, secret, { expiresIn: '15m' })}`)
  expect(req.user).toEqual(claims)
  expect(next).toHaveBeenCalledExactlyOnceWith()
})

test.each([
  ['no header', undefined],
  ['another scheme', 'Basic abc'],
  ['not a token', 'Bearer abc'],
  ['expired', `Bearer ${jwt.sign(claims, secret, { expiresIn: -1 })}`],
  ['no expiry', `Bearer ${jwt.sign(claims, secret)}`],
  ['wrong secret', `Bearer ${jwt.sign(claims, 'x'.repeat(32), { expiresIn: '15m' })}`],
  ['unsigned', `Bearer ${jwt.sign(claims, '', { algorithm: 'none', expiresIn: '15m' })}`],
  ['another algorithm', `Bearer ${jwt.sign(claims, secret, { algorithm: 'HS512', expiresIn: '15m' })}`],
  ['wrong claims', `Bearer ${jwt.sign({ sub: 'not-a-uuid' }, secret, { expiresIn: '15m' })}`],
])('%s is rejected as UNAUTHENTICATED', (_name, header) => {
  expect(() => run(header)).toThrow(expect.objectContaining({ code: 'UNAUTHENTICATED', status: 401 }))
})

test('a missing JWT_SECRET is a server fault, not a 401', () => {
  vi.stubEnv('JWT_SECRET', undefined)
  expect(() => run('Bearer abc')).toThrow(expect.not.objectContaining({ code: 'UNAUTHENTICATED' }))
})
