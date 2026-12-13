import { useEffect, useState } from 'react'
import { AdminEventsPage } from './components/AdminEventsPage'
import { AuthPage } from './components/AuthPage'
import { EventsDashboard } from './components/EventsDashboard'
import { MyBookingsPage } from './components/MyBookingsPage'
import {
  clearStoredAuth,
  fetchCurrentUser,
  getStoredAuth,
  saveStoredAuth,
} from './services/api'
import type { AuthUser } from './types/auth'

type AppTab = 'events' | 'bookings' | 'admin'

function App() {
  const initialAuth = getStoredAuth()
  const [token, setToken] = useState<string | null>(initialAuth?.token ?? null)
  const [user, setUser] = useState<AuthUser | null>(initialAuth?.user ?? null)
  const [activeTab, setActiveTab] = useState<AppTab>('events')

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
    setActiveTab('events')
  }

  function handleSignOut() {
    clearStoredAuth()
    setToken(null)
    setUser(null)
    setActiveTab('events')
  }

  if (!token || !user) {
    return <AuthPage onAuthSuccess={handleAuthSuccess} />
  }

  const isAdmin = user.role === 'admin'
  const currentTab: AppTab = !isAdmin && activeTab === 'admin' ? 'events' : activeTab

  return (
    <div className="min-h-screen bg-white text-black flex flex-col">
      <header className="w-full bg-white px-6 sm:px-10 lg:px-12 py-5 shadow-[0_1px_12px_rgba(0,0,0,0.05)]">
        <div className="flex w-full flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-6 sm:gap-8">
            <span className="font-cursive text-4xl font-bold tracking-normal text-black">
              EventPass
            </span>

            <nav aria-label="Primary navigation" className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('events')}
                className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                  currentTab === 'events'
                    ? 'bg-black text-white'
                    : 'text-neutral-600 hover:bg-neutral-100 hover:text-black'
                }`}
              >
                Upcoming Events
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('bookings')}
                className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                  currentTab === 'bookings'
                    ? 'bg-black text-white'
                    : 'text-neutral-600 hover:bg-neutral-100 hover:text-black'
                }`}
              >
                My Bookings
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setActiveTab('admin')}
                  className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                    currentTab === 'admin'
                      ? 'bg-black text-white'
                      : 'text-neutral-600 hover:bg-neutral-100 hover:text-black'
                  }`}
                >
                  Manage Events
                </button>
              )}
            </nav>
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
        {currentTab === 'admin' && isAdmin ? (
          <AdminEventsPage token={token} />
        ) : currentTab === 'bookings' ? (
          <MyBookingsPage
            token={token}
            onBrowseEvents={() => setActiveTab('events')}
          />
        ) : (
          <EventsDashboard
            token={token}
            onGoToBookings={() => setActiveTab('bookings')}
          />
        )}
      </main>
    </div>
  )
}

export default App
