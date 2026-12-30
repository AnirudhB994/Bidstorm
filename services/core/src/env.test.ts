import { expect, test } from 'vitest'
import { parseEnv } from './env.ts'

const valid = {
  NODE_ENV: 'development',
  PORT: '4001',
  WEB_ORIGIN: 'http://localhost:5173',
  CORE_DATABASE_URL: 'postgres://u:p@localhost:5432/core_db',
  BIDDING_DATABASE_URL: 'postgres://u:p@localhost:5432/bidding_db',
  REDIS_URL: 'redis://localhost:6379',
  JWT_SECRET: 's'.repeat(32),
  ANTI_SNIPE_SECONDS: '120',
}

test('numbers are converted', () => {
  expect(parseEnv(valid)).toMatchObject({ PORT: 4001, ANTI_SNIPE_SECONDS: 120 })
})

test.each(Object.keys(valid))('a missing or blank %s is named in the error', (name) => {
  expect(() => parseEnv({ ...valid, [name]: undefined })).toThrow(name)
  expect(() => parseEnv({ ...valid, [name]: '' })).toThrow(name)
})

test('the error never shows a value', () => {
  expect(() => parseEnv({ ...valid, JWT_SECRET: 'too-short' })).toThrow(/^(?!.*too-short).*JWT_SECRET/s)
})
