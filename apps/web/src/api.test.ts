import { beforeEach, expect, test, vi } from 'vitest'
import { z } from 'zod'

const user = { id: '3f0c1f0e-6f0b-4c57-9d53-0d5c5a1f7c11', email: 'asha@example.com', name: 'Asha' }
const session = (accessToken: string) => Response.json({ user, accessToken })
const failure = (status: number, code: string) =>
  Response.json({ error: { code, message: code, requestId: 'r1' } }, { status })

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>()
const callsTo = (path: string) => fetchMock.mock.calls.filter(([url]) => url === `/api/v1${path}`).length
const tokenOf = (init?: RequestInit) => new Headers(init?.headers).get('Authorization')

let api: typeof import('./api.ts')

beforeEach(async () => {
  vi.stubGlobal('fetch', fetchMock.mockReset())
  vi.resetModules() // the access token lives in module memory
  api = await import('./api.ts')
})

test('five requests with an expired token share one refresh, then all succeed', async () => {
  fetchMock.mockImplementation(async (url, init) => {
    if (url.endsWith('/auth/refresh')) return session('new')
    return tokenOf(init) === 'Bearer new' ? Response.json({ ok: true }) : failure(401, 'UNAUTHENTICATED')
  })
  const results = await Promise.all(
    Array.from({ length: 5 }, () => api.request('/things', { schema: z.object({ ok: z.boolean() }) })),
  )
  expect(results).toEqual(Array(5).fill({ ok: true }))
  expect(callsTo('/auth/refresh')).toBe(1)
})

test('a refresh that gets 401 is tried once more, for a token another tab just replaced', async () => {
  fetchMock.mockResolvedValueOnce(failure(401, 'UNAUTHENTICATED')).mockResolvedValueOnce(session('new'))
  expect(await api.refreshSession()).toEqual(user)
  expect(callsTo('/auth/refresh')).toBe(2)
})

test('two refused refreshes mean logged out', async () => {
  fetchMock.mockImplementation(async () => failure(401, 'UNAUTHENTICATED'))
  expect(await api.refreshSession()).toBeNull()
  expect(callsTo('/auth/refresh')).toBe(2)
})

test('a request that still gets 401 after refreshing fails instead of looping', async () => {
  fetchMock.mockImplementation(async (url) =>
    url.endsWith('/auth/refresh') ? session('new') : failure(401, 'UNAUTHENTICATED'),
  )
  await expect(api.request('/things')).rejects.toMatchObject({ code: 'UNAUTHENTICATED' })
  expect(callsTo('/things')).toBe(2)
})

test('a wrong password does not trigger a refresh', async () => {
  fetchMock.mockImplementation(async () => failure(401, 'INVALID_CREDENTIALS'))
  await expect(api.login({ email: user.email, password: 'x' })).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' })
  expect(callsTo('/auth/refresh')).toBe(0)
})

test('a server that is down is an error, not a logged-out user', async () => {
  fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
  await expect(api.refreshSession()).rejects.toThrow(/reach Bidstorm/)
  // The Vite proxy answers with an empty 5xx when the backend is off
  fetchMock.mockReset().mockImplementation(async () => new Response('', { status: 502 }))
  await expect(api.refreshSession()).rejects.toThrow(/reach Bidstorm/)
})
