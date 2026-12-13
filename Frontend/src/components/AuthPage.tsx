import { useState } from 'react'
import type { FormEvent } from 'react'
import { loginUser, registerUser } from '../services/api'
import type { AuthMode, AuthUser } from '../types/auth'

interface AuthPageProps {
  onAuthSuccess: (token: string, user: AuthUser) => void
}

const HIGHLIGHTS = [
  {
    code: '01',
    title: 'Browse Live Events',
    description: 'Explore upcoming concerts, conferences, and shows in real time.',
  },
  {
    code: '02',
    title: 'Pick Your Seats',
    description: 'Select how many tickets you need with instant availability.',
  },
  {
    code: '03',
    title: 'Get Your Pass',
    description: 'View all your confirmed passes or cancel anytime.',
  },
]

function SeatStepBadge({ stepNumber }: { stepNumber: string }) {
  return (
    <div className="relative z-10 flex h-12 w-12 shrink-0 items-center justify-center">
      <svg
        viewBox="0 0 48 48"
        className="h-12 w-12 text-white drop-shadow-sm"
        fill="none"
        aria-hidden="true"
      >
        {/* Seat backrest */}
        <rect x="11" y="6" width="26" height="24" rx="7" fill="currentColor" />
        {/* Left & right armrests */}
        <rect x="6" y="18" width="4" height="15" rx="2" fill="currentColor" fillOpacity="0.85" />
        <rect x="38" y="18" width="4" height="15" rx="2" fill="currentColor" fillOpacity="0.85" />
        {/* Seat cushion */}
        <rect x="10" y="32" width="28" height="7" rx="3.5" fill="currentColor" fillOpacity="0.92" />
        {/* Seat base legs */}
        <rect x="14" y="39" width="3" height="4" rx="1.5" fill="currentColor" fillOpacity="0.65" />
        <rect x="31" y="39" width="3" height="4" rx="1.5" fill="currentColor" fillOpacity="0.65" />
      </svg>
      <span className="absolute top-[11px] font-mono text-xs font-extrabold text-black">
        {stepNumber}
      </span>
    </div>
  )
}

function EyeIcon({ open }: { open: boolean }) {
  if (open) {
    return (
      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 3l18 18" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M10.58 10.58a2 2 0 002.83 2.83" />
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M9.88 5.09A9.77 9.77 0 0112 4.88c5 0 9.27 3.11 10.5 7.12a11.06 11.06 0 01-2.16 3.59M6.61 6.61A10.94 10.94 0 001.5 12c1.23 4.01 5.5 7.12 10.5 7.12a9.9 9.9 0 004.39-1.02"
        />
      </svg>
    )
  }

  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M1.5 12S5.5 4.88 12 4.88 22.5 12 22.5 12 18.5 19.12 12 19.12 1.5 12 1.5 12z"
      />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
}

export function AuthPage({ onAuthSuccess }: AuthPageProps) {
  const [mode, setMode] = useState<AuthMode>('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  const isRegister = mode === 'register'

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode)
    setErrorMessage(null)
    setSuccessMessage(null)
    setPassword('')
    setConfirmPassword('')
    setShowPassword(false)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage(null)
    setSuccessMessage(null)

    const trimmedUsername = username.trim()
    if (!trimmedUsername) {
      setErrorMessage('Please enter a username.')
      return
    }
    if (!password) {
      setErrorMessage('Please enter a password.')
      return
    }
    if (isRegister && password.length < 6) {
      setErrorMessage('Password must be at least 6 characters long.')
      return
    }
    if (isRegister && password !== confirmPassword) {
      setErrorMessage('Passwords do not match.')
      return
    }

    setIsSubmitting(true)
    try {
      if (isRegister) {
        await registerUser({ username: trimmedUsername, password })
        setMode('login')
        setUsername(trimmedUsername)
        setPassword('')
        setConfirmPassword('')
        setSuccessMessage('Account created successfully. Sign in to continue.')
      } else {
        const result = await loginUser({ username: trimmedUsername, password })
        onAuthSuccess(result.token, result.user)
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Something went wrong.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="relative min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-white text-black">
      {/* Center-split EventPass wordmark across black (left) and white (right) */}
      <div className="pointer-events-none hidden lg:grid lg:grid-cols-2 absolute inset-x-0 top-8 z-20">
        <div className="flex justify-end pr-0.5">
          <span className="font-cursive text-5xl xl:text-6xl font-bold tracking-normal text-white">
            Event
          </span>
        </div>
        <div className="flex justify-start pl-0.5">
          <span className="font-cursive text-5xl xl:text-6xl font-bold tracking-normal text-black">
            Pass
          </span>
        </div>
      </div>

      {/* Left Brand Panel — Black */}
      <aside className="relative flex flex-col justify-center bg-black text-white p-8 sm:p-12 lg:p-16 lg:pt-28 overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />

        {/* Mobile centered split wordmark */}
        <div className="relative z-10 flex justify-center lg:hidden mb-8">
          <span className="font-cursive inline-flex items-center overflow-hidden rounded-lg text-4xl font-bold tracking-normal">
            <span className="bg-black px-2.5 py-1 text-white">Event</span>
            <span className="bg-white px-2.5 py-1 text-black">Pass</span>
          </span>
        </div>

        <div className="relative z-10 max-w-xl space-y-7">
          <div className="space-y-3">
            <h1 className="text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.1] text-white">
              Reserve your seat. Experience the moment.
            </h1>
            <p className="text-base leading-relaxed text-neutral-400">
              Discover upcoming live events, secure your tickets in seconds, and manage all your
              bookings from one clean workspace.
            </p>
          </div>

          {/* Event-ticket shaped step list */}
          <div className="relative ml-3 sm:ml-6 rounded-2xl bg-white/[0.07] px-7 py-7 sm:px-9 sm:py-8 overflow-hidden">
            {/* Ticket notch cutouts */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -left-3 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full bg-black"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-3 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full bg-black"
            />

            {/* Subtle background event-ticket watermark */}
            <svg
              aria-hidden="true"
              viewBox="0 0 240 160"
              className="pointer-events-none absolute -right-6 -bottom-4 h-44 w-56 text-white/[0.04]"
              fill="currentColor"
            >
              <path d="M24 20h192a12 12 0 0 1 12 12v28a16 16 0 0 0 0 32v28a12 12 0 0 1-12 12H24a12 12 0 0 1-12-12V92a16 16 0 0 0 0-32V32a12 12 0 0 1 12-12zm132 16v88h6v-88h-6z" />
            </svg>

            <div className="relative z-10 mb-6 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-[0.2em] text-neutral-300">
                How It Works · 3 Steps
              </span>
              <span className="text-xs font-mono text-neutral-500">ADMIT ONE</span>
            </div>

            <ol className="relative z-10 space-y-6 list-none m-0 p-0">
              {HIGHLIGHTS.map((item, index) => (
                <li
                  key={item.code}
                  className="relative flex items-start gap-4"
                >
                  {index < HIGHLIGHTS.length - 1 && (
                    <span
                      aria-hidden="true"
                      className="absolute left-[23px] top-12 flex flex-col items-center h-[calc(100%-24px)]"
                    >
                      <span className="w-px flex-1 bg-white/30" />
                      <svg
                        viewBox="0 0 12 8"
                        className="h-2 w-3 text-white/60"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.6"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" d="M2 2l4 4 4-4" />
                      </svg>
                    </span>
                  )}
                  <SeatStepBadge stepNumber={item.code} />
                  <div className="space-y-1 pt-0.5">
                    <span className="inline-block text-[11px] font-mono font-semibold uppercase tracking-[0.18em] text-neutral-400">
                      Step {item.code}
                    </span>
                    <h2 className="text-base sm:text-lg font-semibold tracking-tight text-white">
                      {item.title}
                    </h2>
                    <p className="text-sm leading-relaxed text-neutral-300">
                      {item.description}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </aside>

      {/* Right Form Panel — White */}
      <main className="flex items-center justify-center bg-white p-8 sm:p-12 lg:p-16 lg:pt-28">
        <div className="w-full max-w-md rounded-2xl bg-white p-8 sm:p-10 shadow-[0_24px_64px_-12px_rgba(0,0,0,0.12)] transition-all duration-300">
          <div key={mode} className="mb-8 space-y-2 animate-mode-fade">
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-black">
              {isRegister ? 'Create an account' : 'Welcome back'}
            </h2>
            <p className="text-sm text-neutral-500">
              {isRegister
                ? 'Register with a username and password to book upcoming events.'
                : 'Sign in with your EventPass credentials to continue.'}
            </p>
          </div>

          {/* Mode Toggle with sliding active indicator */}
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="relative mb-6 grid grid-cols-2 rounded-xl bg-neutral-100 p-1"
          >
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-lg bg-black shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isRegister ? 'translate-x-full' : 'translate-x-0'
              }`}
            />
            <button
              type="button"
              role="tab"
              aria-selected={!isRegister}
              onClick={() => switchMode('login')}
              className={`relative z-10 rounded-lg py-2.5 px-4 text-sm font-medium transition-colors duration-300 ${
                !isRegister ? 'text-white' : 'text-neutral-600 hover:text-black'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isRegister}
              onClick={() => switchMode('register')}
              className={`relative z-10 rounded-lg py-2.5 px-4 text-sm font-medium transition-colors duration-300 ${
                isRegister ? 'text-white' : 'text-neutral-600 hover:text-black'
              }`}
            >
              Register
            </button>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="mb-6 rounded-xl bg-black px-4 py-3 text-sm text-white animate-mode-fade"
            >
              {errorMessage}
            </div>
          )}

          {successMessage && (
            <div
              role="status"
              className="mb-6 rounded-xl bg-neutral-100 px-4 py-3 text-sm font-medium text-black animate-mode-fade"
            >
              {successMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate>
            <div className="space-y-5">
              <div>
                <label
                  htmlFor="auth-username"
                  className="mb-2 block text-xs font-semibold uppercase tracking-wider text-neutral-700"
                >
                  Username
                </label>
                <input
                  id="auth-username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  placeholder="e.g. Jon doe"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  disabled={isSubmitting}
                  className="w-full rounded-xl bg-neutral-100 px-4 py-3 text-sm text-black placeholder:text-neutral-400 outline-none transition focus:bg-neutral-50 focus:ring-2 focus:ring-black/20 disabled:opacity-60"
                />
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="mb-2 block text-xs font-semibold uppercase tracking-wider text-neutral-700"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={isRegister ? 'new-password' : 'current-password'}
                    placeholder={isRegister ? 'Minimum 6 characters' : 'Enter your password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl bg-neutral-100 px-4 py-3 pr-11 text-sm text-black placeholder:text-neutral-400 outline-none transition focus:bg-neutral-50 focus:ring-2 focus:ring-black/20 disabled:opacity-60"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute inset-y-0 right-0 flex items-center px-3.5 text-neutral-500 hover:text-black transition"
                  >
                    <EyeIcon open={showPassword} />
                  </button>
                </div>
              </div>
            </div>

            <div
              aria-hidden={!isRegister}
              className={`grid transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isRegister
                  ? 'mt-5 grid-rows-[1fr] opacity-100'
                  : 'mt-0 grid-rows-[0fr] opacity-0 pointer-events-none'
              }`}
            >
              <div className="overflow-hidden">
                <label
                  htmlFor="auth-confirm-password"
                  className="mb-2 block text-xs font-semibold uppercase tracking-wider text-neutral-700"
                >
                  Confirm Password
                </label>
                <input
                  id="auth-confirm-password"
                  name="confirmPassword"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Re-enter your password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={isSubmitting || !isRegister}
                  tabIndex={isRegister ? 0 : -1}
                  className="w-full rounded-xl bg-neutral-100 px-4 py-3 text-sm text-black placeholder:text-neutral-400 outline-none transition focus:bg-neutral-50 focus:ring-2 focus:ring-black/20 disabled:opacity-60"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="mt-7 flex w-full items-center justify-center gap-2 rounded-xl bg-black px-6 py-3.5 text-sm font-medium text-white transition-all duration-200 hover:bg-neutral-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-neutral-400"
            >
              {isSubmitting ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                  <span>{isRegister ? 'Creating account...' : 'Signing in...'}</span>
                </>
              ) : (
                <span>{isRegister ? 'Create Account' : 'Sign In'}</span>
              )}
            </button>
          </form>

          <div className="mt-6 pt-4 text-center text-sm text-neutral-600">
            {isRegister ? (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="font-semibold text-black underline underline-offset-4 hover:text-neutral-700"
                >
                  Sign in
                </button>
              </>
            ) : (
              <>
                New to EventPass?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className="font-semibold text-black underline underline-offset-4 hover:text-neutral-700"
                >
                  Create an account
                </button>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}
