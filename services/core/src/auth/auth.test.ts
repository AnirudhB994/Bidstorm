import { createHash, randomUUID } from 'node:crypto'
import jwt from 'jsonwebtoken'
import request, { type Response } from 'supertest'
import { beforeEach, expect, test, vi } from 'vitest'
import { db, redis } from '../../test/deps.ts'
import { createApp } from '../app.ts'

const app = createApp({ db, redis, readyChecks: {} })
const password = 'correct horse'

beforeEach(async () => {
  await redis.flushdb() // resets the login limit
})

const post = (path: string, body = {}, cookie = '') =>
  request(app).post(`/api/v1/auth/${path}`).set('Cookie', cookie).send(body)

const getMe = (token: string) => request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`)

async function register() {
  const email = `${randomUUID()}@example.com`
  const res = await post('register', { email, password, name: 'Asha' }).expect(201)
  return { email, res, cookie: cookieOf(res) }
}

const setCookieOf = (res: Response) => res.get('Set-Cookie')?.[0] ?? ''
const cookieOf = (res: Response) => setCookieOf(res).split(';')[0] ?? ''

test('register logs the user in and never returns the password hash', async () => {
  const { email, res } = await register()
  expect(res.body).toEqual({
    user: { id: expect.any(String), email, name: 'Asha' },
    accessToken: expect.any(String),
  })
  await getMe(res.body.accessToken).expect(200, { user: res.body.user })
})

test('registering the same email twice returns EMAIL_TAKEN, whatever its case', async () => {
  const { email } = await register()
  const res = await post('register', { email: email.toUpperCase(), password, name: 'B' }).expect(409)
  expect(res.body.error.code).toBe('EMAIL_TAKEN')
})

test('invalid input returns VALIDATION_FAILED and names the field', async () => {
  const res = await post('register', { email: 'nope', password, name: 'A' }).expect(400)
  expect(res.body.error).toMatchObject({ code: 'VALIDATION_FAILED', message: expect.stringContaining('email') })
  await request(app).post('/api/v1/auth/login').expect(400)
})

test('login works, and a wrong password and an unknown email get the same answer', async () => {
  const { email } = await register()
  await post('login', { email, password }).expect(200)

  const wrong = await post('login', { email, password: 'wrong password' }).expect(401)
  const unknown = await post('login', { email: 'nobody@example.com', password }).expect(401)
  const withoutId = ({ body }: Response) => ({ ...body.error, requestId: '' })
  expect(withoutId(wrong)).toEqual(withoutId(unknown))
  expect(wrong.body.error.code).toBe('INVALID_CREDENTIALS')
})

test('the sixth login attempt within a minute returns RATE_LIMITED', async () => {
  const body = { email: 'nobody@example.com', password }
  for (let i = 0; i < 5; i++) await post('login', body).expect(401)
  const res = await post('login', body).expect(429)
  expect(res.body.error.code).toBe('RATE_LIMITED')

  const [key = ''] = await redis.keys('*')
  const ttl = await redis.ttl(key)
  expect(ttl).toBeGreaterThan(0)
  expect(ttl).toBeLessThanOrEqual(60)
})

test('an expired or missing access token returns UNAUTHENTICATED', async () => {
  const expired = jwt.sign({ sub: randomUUID(), name: 'A' }, process.env.JWT_SECRET ?? '', { expiresIn: -1 })
  const res = await getMe(expired).expect(401)
  expect(res.body.error.code).toBe('UNAUTHENTICATED')
  await request(app).get('/api/v1/auth/me').expect(401)
})

test('the access token lasts 15 minutes', async () => {
  const { res } = await register()
  const payload = jwt.decode(res.body.accessToken, { json: true })
  expect((payload?.exp ?? 0) - (payload?.iat ?? 0)).toBe(15 * 60)
})

test('the cookie is protected, and the database stores only its hash', async () => {
  const { res, cookie } = await register()
  const raw = cookie.split('=')[1] ?? ''
  expect(Buffer.from(raw, 'base64url')).toHaveLength(32)
  expect(setCookieOf(res)).toMatch(/HttpOnly/)
  expect(setCookieOf(res)).toMatch(/SameSite=Lax/)
  expect(setCookieOf(res)).toMatch(/Path=\/api\/v1\/auth;/)
  expect(setCookieOf(res)).not.toMatch(/Secure/)

  const stored = await db.refreshToken.findMany({ where: { userId: res.body.user.id } })
  expect(stored.map((t) => t.tokenHash)).toEqual([createHash('sha256').update(raw).digest('hex')])
})

test('the cookie is Secure in production', async () => {
  vi.stubEnv('NODE_ENV', 'production')
  const { res } = await register().finally(() => vi.unstubAllEnvs())
  expect(setCookieOf(res)).toMatch(/Secure/)
})

test('a refresh token works once, and its replacement works', async () => {
  const { cookie, res: registered } = await register()
  const first = await post('refresh', {}, cookie).expect(200)
  expect(first.body.user).toEqual(registered.body.user)
  await getMe(first.body.accessToken).expect(200)

  const reused = await post('refresh', {}, cookie).expect(401)
  expect(reused.body.error.code).toBe('UNAUTHENTICATED')
  // Another tab may already hold a newer cookie, so a failure must not clear it
  expect(setCookieOf(reused)).toBe('')

  await post('refresh', {}, cookieOf(first)).expect(200)
})

test('10 refreshes at once with one token: exactly one works', async () => {
  const { cookie } = await register()
  const results = await Promise.all(Array.from({ length: 10 }, () => post('refresh', {}, cookie)))
  expect(results.map((r) => r.status).sort()).toEqual([200, ...Array<number>(9).fill(401)])
})

test('an old refresh token used again ends that session, but not the other sessions of the user', async () => {
  const { email, cookie: stolen, res } = await register()
  const otherDevice = cookieOf(await post('login', { email, password }).expect(200))
  const second = cookieOf(await post('refresh', {}, stolen).expect(200))
  const newest = cookieOf(await post('refresh', {}, second).expect(200))
  // Moves both uses into the past, beyond the time allowed for another tab
  await db.refreshToken.updateMany({
    where: { userId: res.body.user.id, revokedAt: { not: null } },
    data: { revokedAt: new Date(Date.now() - 11_000) },
  })

  await post('refresh', {}, stolen).expect(401)
  await post('refresh', {}, newest).expect(401)
  await post('refresh', {}, otherDevice).expect(200)
})

test('the sixth registration attempt within a minute returns RATE_LIMITED, without using up logins', async () => {
  for (let i = 0; i < 5; i++) await register()
  const res = await post('register', { email: `${randomUUID()}@example.com`, password, name: 'Asha' }).expect(429)
  expect(res.body.error.code).toBe('RATE_LIMITED')
  await post('login', { email: 'nobody@example.com', password }).expect(401)
})

test('a missing, unknown or expired refresh token returns 401', async () => {
  await post('refresh').expect(401)
  await post('refresh', {}, 'refresh_token=unknown').expect(401)

  const { cookie, res } = await register()
  await db.refreshToken.updateMany({ where: { userId: res.body.user.id }, data: { expiresAt: new Date(0) } })
  await post('refresh', {}, cookie).expect(401)
})

test('logout ends the session, clears the cookie and can be repeated', async () => {
  const { cookie } = await register()
  const res = await post('logout', {}, cookie).expect(204)
  expect(setCookieOf(res)).toMatch(/^refresh_token=;.*Path=\/api\/v1\/auth;.*Expires=Thu, 01 Jan 1970/)
  await post('refresh', {}, cookie).expect(401)
  await post('logout', {}, cookie).expect(204)
  await post('logout').expect(204)
})
