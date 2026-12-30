import { AppError, errorStatus, type ErrorCode } from '@bidstorm/shared/errors'
import type { LoginInput, RegisterInput } from '@bidstorm/shared/schemas'
import { z } from 'zod'

const userSchema = z.object({ id: z.string(), email: z.string(), name: z.string() })
export type User = z.infer<typeof userSchema>

const sessionSchema = z.object({ user: userSchema, accessToken: z.string() })

const isErrorCode = (code: string): code is ErrorCode => Object.hasOwn(errorStatus, code)
const errorBodySchema = z.object({
  error: z.object({ code: z.string().refine(isErrorCode), message: z.string() }),
})

const UNREACHABLE = "Can't reach Bidstorm. Check your connection and try again."

// Kept in memory only, so a script injected into the page can't read it from storage
let accessToken: string | null = null

type RequestOptions<T> = { method?: string; body?: unknown; schema?: z.ZodType<T> }

/** Calls the API as the logged-in user, refreshing an expired access token once. */
export async function request<T = void>(path: string, options: RequestOptions<T> = {}): Promise<T> {
  const usedToken = accessToken
  try {
    return await send(path, options)
  } catch (err) {
    if (!isLoggedOut(err)) throw err
    // Another request may have refreshed the token while this one was on its way
    if (accessToken === usedToken && !(await refreshSession())) throw err
    return send(path, options)
  }
}

export async function login(input: LoginInput): Promise<User> {
  return startSession(await send('/auth/login', { method: 'POST', body: input, schema: sessionSchema }))
}

export async function register(input: RegisterInput): Promise<User> {
  return startSession(await send('/auth/register', { method: 'POST', body: input, schema: sessionSchema }))
}

export async function logout(): Promise<void> {
  await send('/auth/logout', { method: 'POST' })
  accessToken = null
}

let refreshing: Promise<User | null> | null = null

/** Returns null when the user is logged out. Callers at the same time share one request. */
export function refreshSession(): Promise<User | null> {
  refreshing ??= refresh().finally(() => {
    refreshing = null
  })
  return refreshing
}

async function refresh(): Promise<User | null> {
  const attempt = () => send('/auth/refresh', { method: 'POST', schema: sessionSchema })
  try {
    // A 401 can mean another tab just replaced the cookie, so wait briefly and use the new one
    const session = await attempt().catch(async (err: unknown) => {
      if (!isLoggedOut(err)) throw err
      await new Promise((resolve) => setTimeout(resolve, 200))
      return attempt()
    })
    return startSession(session)
  } catch (err) {
    if (!isLoggedOut(err)) throw err
    accessToken = null
    return null
  }
}

function startSession(session: z.infer<typeof sessionSchema>): User {
  accessToken = session.accessToken
  return session.user
}

export function isLoggedOut(err: unknown): boolean {
  return err instanceof AppError && err.code === 'UNAUTHENTICATED'
}

async function send<T = void>(path: string, { method = 'GET', body, schema }: RequestOptions<T>): Promise<T> {
  const headers = new Headers()
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`)
  if (body !== undefined) headers.set('Content-Type', 'application/json')

  let res: Response
  try {
    res = await fetch(`/api/v1${path}`, { method, headers, body: JSON.stringify(body) })
  } catch {
    throw new Error(UNREACHABLE)
  }

  const data: unknown = await res.json().catch(() => undefined)
  if (!res.ok) {
    const parsed = errorBodySchema.safeParse(data)
    // Without our error format, the answer came from a proxy and not from the backend
    throw parsed.success ? new AppError(parsed.data.error.code, parsed.data.error.message) : new Error(UNREACHABLE)
  }
  return schema ? schema.parse(data) : (undefined as T)
}
