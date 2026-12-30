import { expect, test } from 'vitest'
import { loginSchema, registerSchema } from './schemas.ts'

const valid = { email: 'asha@example.com', password: 'correct horse', name: 'Asha' }

test('register and login normalise the email the same way', () => {
  const email = '  Asha@Example.COM '
  expect(registerSchema.parse({ ...valid, email }).email).toBe('asha@example.com')
  expect(loginSchema.parse({ ...valid, email }).email).toBe('asha@example.com')
})

test.each([
  ['bad email', { email: 'asha' }],
  ['short password', { password: '1234567' }],
  ['very long password', { password: 'a'.repeat(129) }],
  ['blank name', { name: '   ' }],
])('register rejects a %s', (_name, change) => {
  expect(registerSchema.safeParse({ ...valid, ...change }).success).toBe(false)
})
