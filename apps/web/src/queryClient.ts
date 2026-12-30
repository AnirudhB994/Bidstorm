import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import { isLoggedOut } from './api.ts'

export const sessionKey = ['session']

// When any request finds the session has ended, forget the user and the login page appears
function onError(err: unknown) {
  if (isLoggedOut(err)) queryClient.setQueryData(sessionKey, null)
}

export const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({ onError }),
  mutationCache: new MutationCache({ onError }),
})
