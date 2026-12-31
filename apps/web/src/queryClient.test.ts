import { AppError } from '@bidstorm/shared/errors'
import { beforeEach, expect, test } from 'vitest'
import { queryClient, sessionKey } from './queryClient.ts'

beforeEach(() => {
  queryClient.clear()
  queryClient.setQueryData(sessionKey, { id: 'u1' })
  queryClient.setQueryData(['listing', 'draft'], { title: 'Secret' })
})

const failWith = (code: 'UNAUTHENTICATED' | 'LISTING_NOT_FOUND') =>
  queryClient
    .fetchQuery({ queryKey: ['listings'], queryFn: () => Promise.reject(new AppError(code, 'x')), retry: false })
    .catch(() => {})

test('when the session ends by itself, the data of that user is forgotten too', async () => {
  await failWith('UNAUTHENTICATED')
  expect(queryClient.getQueryData(sessionKey)).toBeNull()
  expect(queryClient.getQueryData(['listing', 'draft'])).toBeUndefined()
})

test('any other error keeps the session and the data', async () => {
  await failWith('LISTING_NOT_FOUND')
  expect(queryClient.getQueryData(sessionKey)).toEqual({ id: 'u1' })
  expect(queryClient.getQueryData(['listing', 'draft'])).toEqual({ title: 'Secret' })
})
