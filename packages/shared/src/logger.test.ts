import pino from 'pino'
import { expect, test } from 'vitest'
import { loggerOptions } from './logger.ts'

test('tokens and cookies never reach the logs', () => {
  let line = ''
  const log = pino(loggerOptions, { write: (s: string) => { line += s } })
  log.level = 'info'
  log.info({
    req: { url: '/x', headers: { authorization: 'SECRET', cookie: 'SECRET' } },
    res: { headers: { 'set-cookie': 'SECRET' } },
  })
  expect(line).toContain('/x')
  expect(line).not.toContain('SECRET')
})
