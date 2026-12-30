import { useMutation } from '@tanstack/react-query'
import { Link, Navigate, Outlet, Route, Routes, useLocation } from 'react-router'
import { z } from 'zod'
import { useAuth } from './AuthProvider.tsx'
import { Home } from './pages/Home.tsx'
import { Login } from './pages/Login.tsx'
import { Register } from './pages/Register.tsx'

export function App() {
  return (
    <Routes>
      <Route element={<LoggedOutOnly />}>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
      </Route>
      <Route element={<LoggedInOnly />}>
        <Route path="/" element={<Home />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

const returnSchema = z.object({ from: z.string() })

/** Logging in makes `user` appear, which sends the visitor back to the page they wanted. */
function LoggedOutOnly() {
  const { user } = useAuth()
  const state = returnSchema.safeParse(useLocation().state)
  return user ? <Navigate to={state.data?.from ?? '/'} replace /> : <Outlet />
}

function LoggedInOnly() {
  const { user, logout } = useAuth()
  const { pathname, search } = useLocation()
  const loggingOut = useMutation({ mutationFn: logout })
  if (!user) return <Navigate to="/login" replace state={{ from: pathname + search }} />

  return (
    <>
      <header className="bg-petrol text-white">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-6 py-4">
          <Link to="/" className="display mr-auto text-2xl focus-visible:outline-white">
            Bidstorm
          </Link>
          <span className="max-w-40 truncate rounded-xl bg-marigold px-3 py-1.5 font-semibold text-ink">{user.name}</span>
          <button
            type="button"
            onClick={() => loggingOut.mutate()}
            disabled={loggingOut.isPending}
            className="py-1.5 font-medium underline-offset-4 hover:underline focus-visible:outline-white"
          >
            Log out
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-12">
        {loggingOut.isError && (
          <p role="alert" className="mb-6 text-alert">
            You're still logged in. {loggingOut.error.message}
          </p>
        )}
        <Outlet />
      </main>
    </>
  )
}
