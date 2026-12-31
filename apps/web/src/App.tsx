import { useMutation } from '@tanstack/react-query'
import { Link, Navigate, Outlet, Route, Routes, useLocation } from 'react-router'
import { z } from 'zod'
import { useAuth } from './AuthProvider.tsx'
import { Browse } from './pages/Browse.tsx'
import { CreateListing } from './pages/CreateListing.tsx'
import { ListingPage } from './pages/ListingPage.tsx'
import { Login } from './pages/Login.tsx'
import { Register } from './pages/Register.tsx'

export function App() {
  return (
    <Routes>
      <Route element={<LoggedOutOnly />}>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
      </Route>
      <Route element={<Layout />}>
        <Route path="/" element={<Browse />} />
        <Route path="/listings/:id" element={<ListingPage />} />
        <Route element={<LoggedInOnly />}>
          <Route path="/sell" element={<CreateListing />} />
          <Route path="/listings/:id/edit" element={<ListingPage editing />} />
        </Route>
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

const navLink = 'py-1.5 font-medium underline-offset-4 hover:underline focus-visible:outline-white'

function LoggedInOnly() {
  const { user } = useAuth()
  const { pathname, search } = useLocation()
  return user ? <Outlet /> : <Navigate to="/login" replace state={{ from: pathname + search }} />
}

function Layout() {
  const { user, logout } = useAuth()
  const { pathname, search } = useLocation()
  const from = { from: pathname + search }
  const loggingOut = useMutation({ mutationFn: logout })

  return (
    <>
      <header className="bg-petrol text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-6 py-4">
          <Link to="/" className="display mr-auto text-2xl focus-visible:outline-white">
            Bidstorm
          </Link>
          <Link to="/sell" className={navLink}>
            Sell
          </Link>
          {user ? (
            <>
              <Link to="/?seller=me" className={navLink}>
                My listings
              </Link>
              <span className="max-w-40 truncate rounded-xl bg-marigold px-3 py-1.5 font-semibold text-ink">
                {user.name}
              </span>
              <button
                type="button"
                onClick={() => loggingOut.mutate()}
                disabled={loggingOut.isPending}
                className={navLink}
              >
                Log out
              </button>
            </>
          ) : (
            <>
              <Link to="/login" state={from} className={navLink}>
                Log in
              </Link>
              <Link to="/register" state={from} className={navLink}>
                Create account
              </Link>
            </>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-12">
        {loggingOut.isError && (
          <p role="alert" className="mb-6 text-alert">
            You're still logged in. {loggingOut.error.message}
          </p>
        )}
        {/* The key rebuilds the page for a new user, so a draft doesn't stay on screen after logging out */}
        <Outlet key={user?.id ?? 'visitor'} />
      </main>
    </>
  )
}
