import { AppError } from '@bidstorm/shared/errors'
import express from 'express'
import request from 'supertest'
import { expect, test } from 'vitest'
import { db, redis as redisClient } from '../test/deps.ts'
import { createApp, errorHandler } from './app.ts'

const ok = () => Promise.resolve()

test('live answers 200 even when a dependency is down', async () => {
  const app = createApp({ db, redis: redisClient, readyChecks: { redis: () => Promise.reject(new Error('down')) } })
  await request(app).get('/health/live').expect(200, { status: 'ok' })
})

test('ready answers 200 when every check passes', async () => {
  const app = createApp({ db, redis: redisClient, readyChecks: { core_db: ok, redis: ok } })
  await request(app).get('/health/ready').expect(200, { status: 'ok', checks: { core_db: 'ok', redis: 'ok' } })
})

test.each([
  ['fails', () => Promise.reject(new Error('down'))],
  ['hangs', () => new Promise(() => {})],
])('ready answers 503 and names the check that %s', async (_name, redis) => {
  const app = createApp({ db, redis: redisClient, readyChecks: { core_db: ok, redis } })
  await request(app)
    .get('/health/ready')
    .expect(503, { status: 'unavailable', checks: { core_db: 'ok', redis: 'down' } })
})

test('malformed JSON gets VALIDATION_FAILED with the request ID from the header', async () => {
  const res = await request(createApp({ db, redis: redisClient, readyChecks: {} }))
    .post('/api/v1/anything')
    .type('json')
    .send('{bad')
    .expect(400)
  expect(res.body).toEqual({
    error: { code: 'VALIDATION_FAILED', message: expect.any(String), requestId: res.get('X-Request-Id') },
  })
  expect(res.get('X-Request-Id')).toMatch(/^[0-9a-f-]{36}$/)
})

function appThatThrows(err: Error) {
  const app = express()
  app.use((req, _res, next) => {
    req.id = 'r1'
    next()
  })
  app.get('/', () => Promise.reject(err))
  app.use(errorHandler)
  return app
}

test('an AppError keeps its code, status and message', async () => {
  await request(appThatThrows(new AppError('EMAIL_TAKEN', 'Email already registered')))
    .get('/')
    .expect(409, { error: { code: 'EMAIL_TAKEN', message: 'Email already registered', requestId: 'r1' } })
})

test('an unexpected error becomes INTERNAL_ERROR without leaking its message', async () => {
  const res = await request(appThatThrows(new Error('password=hunter2'))).get('/').expect(500)
  expect(res.body).toEqual({ error: { code: 'INTERNAL_ERROR', message: expect.any(String), requestId: 'r1' } })
  expect(res.text).not.toContain('hunter2')
})

test('an unknown route gets NOT_FOUND', async () => {
  const res = await request(createApp({ db, redis: redisClient, readyChecks: {} })).get('/nope').expect(404)
  expect(res.body.error.code).toBe('NOT_FOUND')
})
