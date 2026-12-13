import { useEffect, useState } from 'react'
import { AdminEventsPage } from './components/AdminEventsPage'
import { AuthPage } from './components/AuthPage'
import {
  clearStoredAuth,
  fetchCurrentUser,
  getStoredAuth,
  saveStoredAuth,
} from './services/api'
import type { AuthUser } from './types/auth'

function App() {
  const initialAuth = getStoredAuth()
  const [token, setToken] = useState<string | null>(initialAuth?.token ?? null)
  const [user, setUser] = useState<AuthUser | null>(initialAuth?.user ?? null)

  useEffect(() => {
    if (!token) return

    let active = true
    fetchCurrentUser(token)
      .then((data) => {
        if (!active || !data.user) return
        const verifiedUser: AuthUser = {
          id: data.user.id,
          username: data.user.username,
          role: data.user.role,
        }
        saveStoredAuth({ token, user: verifiedUser })
        setUser(verifiedUser)
      })
      .catch(() => {
        if (!active) return
        clearStoredAuth()
        setToken(null)
        setUser(null)
      })

    return () => {
      active = false
    }
  }, [token])

  function handleAuthSuccess(nextToken: string, nextUser: AuthUser) {
    saveStoredAuth({ token: nextToken, user: nextUser })
    setToken(nextToken)
    setUser(nextUser)
  }

  function handleSignOut() {
    clearStoredAuth()
    setToken(null)
    setUser(null)
  }

  if (!token || !user) {
    return <AuthPage onAuthSuccess={handleAuthSuccess} />
  }

  const isAdmin = user.role === 'admin'

  return (
    <div className="min-h-screen bg-white text-black flex flex-col">
      <header className="w-full bg-white px-6 sm:px-10 lg:px-12 py-5 shadow-[0_1px_12px_rgba(0,0,0,0.05)]">
        <div className="flex w-full items-center justify-between gap-4">
          <div className="flex items-center">
            <span className="font-cursive text-4xl font-bold tracking-normal text-black">
              EventPass
            </span>
          </div>

          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2.5 rounded-full bg-neutral-100 px-4 py-2 text-sm">
              <span className="h-2.5 w-2.5 rounded-full bg-black" />
              <span className="font-medium text-black">{user.username}</span>
              {user.role && (
                <span className="rounded-md bg-black px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-white">
                  {user.role}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="rounded-xl bg-black px-5 py-2.5 text-sm font-medium text-white transition hover:bg-neutral-800"
            >
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {isAdmin ? (
          <AdminEventsPage token={token} />
        ) : (
          <div className="flex h-full min-h-[70vh] items-center justify-center p-6 sm:p-10">
            <div className="w-full max-w-lg rounded-2xl bg-white p-8 sm:p-10 text-center space-y-4 shadow-[0_24px_64px_-12px_rgba(0,0,0,0.1)]">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-neutral-500">
                Standard User Session
              </p>
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-black">
                Welcome, {user.username}
              </h1>
              <p className="text-sm leading-relaxed text-neutral-600">
                Sign in with an <span className="font-semibold text-black">admin</span> account to
                access event creation, updates, deletion, and seat management.
              </p>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}

export default App
