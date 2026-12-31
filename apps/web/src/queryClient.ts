import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import { isLoggedOut } from './api.ts'

export const sessionKey = ['session']

/** The next person at this browser must not see this user's data. */
export function forgetUser() {
  queryClient.setQueryData(sessionKey, null)
  // Not clear(), which would detach the session query that AuthProvider is watching
  queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== sessionKey[0] })
}

// Any request may find that the session has ended. Only the first one acts, because by the next the page has reloaded its data
function onError(err: unknown) {
  if (isLoggedOut(err) && queryClient.getQueryData(sessionKey)) forgetUser()
}

export const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({ onError }),
  mutationCache: new MutationCache({ onError }),
})
