import type { LoginInput, RegisterInput } from '@bidstorm/shared/schemas'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, use, useMemo, type ReactNode } from 'react'
import * as api from './api.ts'
import { Button } from './components/Button.tsx'
import { sessionKey } from './queryClient.ts'

type Auth = {
  user: api.User | null
  login(input: LoginInput): Promise<void>
  register(input: RegisterInput): Promise<void>
  logout(): Promise<void>
}

const AuthContext = createContext<Auth | null>(null)

export function useAuth(): Auth {
  const auth = use(AuthContext)
  if (!auth) throw new Error('useAuth must be used inside AuthProvider')
  return auth
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()

  // After a page reload the access token is gone, so the refresh cookie restores the session
  const session = useQuery({
    queryKey: sessionKey,
    queryFn: api.refreshSession,
    staleTime: Infinity,
    retry: false,
  })
  const user = session.data ?? null

  const auth = useMemo<Auth>(
    () => ({
      user,
      login: async (input) => {
        queryClient.setQueryData(sessionKey, await api.login(input))
      },
      register: async (input) => {
        queryClient.setQueryData(sessionKey, await api.register(input))
      },
      logout: async () => {
        await api.logout()
        queryClient.setQueryData(sessionKey, null)
        // The next user must not see this user's data. Not clear(), which would detach the session query above
        queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== sessionKey[0] })
      },
    }),
    [user, queryClient],
  )

  // Wait for the answer, so a logged-in user never sees the login page flash
  if (session.isPending) return <p className="sr-only">Loading</p>
  if (session.isError) {
    return (
      <main className="mx-auto grid min-h-dvh max-w-sm content-center gap-6 px-6">
        <p role="alert">{session.error.message}</p>
        <Button onClick={() => void session.refetch()} disabled={session.isFetching}>
          Try again
        </Button>
      </main>
    )
  }
  return <AuthContext value={auth}>{children}</AuthContext>
}
