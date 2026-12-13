import { useEffect, useMemo, useState } from 'react'
import { cancelBooking, fetchMyBookings } from '../services/api'
import type { BookingItem } from '../types/booking'
import { formatDisplayDate, formatPrice } from '../utils/format'

interface MyBookingsPageProps {
  token: string
  onBrowseEvents: () => void
}

type StatusFilter = 'all' | 'confirmed' | 'cancelled'

export function MyBookingsPage({ token, onBrowseEvents }: MyBookingsPageProps) {
  const [bookings, setBookings] = useState<BookingItem[]>([])
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [isLoading, setIsLoading] = useState(true)
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null)
  const [cancellingId, setCancellingId] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 30000)
    return () => window.clearInterval(interval)
  }, [])

  useEffect(() => {
    let active = true
    fetchMyBookings(token)
      .then((data) => {
        if (!active) return
        setBookings(data.bookings)
      })
      .catch((err) => {
        if (!active) return
        setErrorMessage(err instanceof Error ? err.message : 'Failed to load bookings.')
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [token])

  async function handleRefresh() {
    setIsLoading(true)
    setErrorMessage(null)
    try {
      const data = await fetchMyBookings(token)
      setBookings(data.bookings)
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to load bookings.')
    } finally {
      setIsLoading(false)
    }
  }

  async function handleCancel(booking: BookingItem) {
    setErrorMessage(null)
    setSuccessMessage(null)
    setCancellingId(booking.id)

    try {
      const res = await cancelBooking(token, booking.id)
      setBookings((prev) =>
        prev.map((item) =>
          item.id === booking.id ? { ...item, status: res.booking.status } : item
        )
      )
      setConfirmCancelId(null)
      setSuccessMessage(
        `Cancelled booking for "${booking.name}". ${booking.tickets} seat${
          booking.tickets === 1 ? '' : 's'
        } restored.`
      )
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to cancel booking.')
    } finally {
      setCancellingId(null)
    }
  }

  const counts = useMemo(() => {
    let confirmed = 0
    let cancelled = 0
    for (const item of bookings) {
      if (item.status === 'confirmed') confirmed += 1
      else cancelled += 1
    }
    return { confirmed, cancelled }
  }, [bookings])

  const filteredBookings = useMemo(() => {
    if (statusFilter === 'all') return bookings
    return bookings.filter((item) => item.status === statusFilter)
  }, [bookings, statusFilter])

  return (
    <div className="w-full px-6 sm:px-10 lg:px-12 py-8 space-y-6">
      {/* Header Row */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-black">
            My bookings
          </h1>
          <span className="text-sm text-neutral-500">
            {counts.confirmed} confirmed · {counts.cancelled} cancelled
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-neutral-100 p-1">
            {(['all', 'confirmed', 'cancelled'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition ${
                  statusFilter === status
                    ? 'bg-black text-white'
                    : 'text-neutral-600 hover:text-black'
                }`}
              >
                {status}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={isLoading}
            className="rounded-lg bg-neutral-100 px-4 py-2 text-sm font-medium text-black transition hover:bg-neutral-200 disabled:opacity-50"
          >
            {isLoading ? 'Loading...' : 'Refresh'}
          </button>
        </div>
      </div>

      {errorMessage && (
        <div role="alert" className="rounded-lg bg-black px-4 py-3 text-sm text-white">
          {errorMessage}
        </div>
      )}

      {successMessage && (
        <div role="status" className="rounded-lg bg-neutral-100 px-4 py-3 text-sm font-medium text-black">
          {successMessage}
        </div>
      )}

      {isLoading ? (
        <div className="rounded-xl bg-neutral-50 p-12 text-center text-sm text-neutral-500">
          Loading your bookings...
        </div>
      ) : filteredBookings.length === 0 ? (
        <div className="rounded-xl bg-neutral-50 p-12 text-center space-y-3">
          <p className="text-base font-medium text-black">
            {statusFilter === 'all' ? 'No bookings yet' : `No ${statusFilter} bookings`}
          </p>
          <p className="text-sm text-neutral-500">
            {statusFilter === 'all'
              ? 'Browse upcoming events to reserve your seats.'
              : 'Switch the filter above to view your other bookings.'}
          </p>
          {statusFilter === 'all' && (
            <button
              type="button"
              onClick={onBrowseEvents}
              className="mt-2 rounded-lg bg-black px-5 py-2.5 text-xs font-medium text-white transition hover:bg-neutral-800"
            >
              Browse upcoming events
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredBookings.map((booking) => {
            const eventTime = Date.parse(booking.event_datetime)
            const hasStarted = Number.isNaN(eventTime) || eventTime <= now
            const canCancel = booking.status === 'confirmed' && !hasStarted
            const isConfirming = confirmCancelId === booking.id
            const isCancelling = cancellingId === booking.id

            return (
              <article
                key={booking.id}
                className="rounded-xl bg-neutral-50 px-6 py-5 transition-colors hover:bg-neutral-100/80"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="text-base sm:text-lg font-semibold text-black">
                        {booking.name}
                      </h2>
                      <span className="rounded bg-black px-2 py-0.5 font-mono text-[11px] font-medium text-white">
                        {booking.event_code}
                      </span>
                      <span className="rounded bg-white px-2.5 py-0.5 text-xs capitalize text-neutral-700">
                        {booking.category}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
                          booking.status === 'confirmed'
                            ? 'bg-black text-white'
                            : 'bg-neutral-200 text-neutral-700'
                        }`}
                      >
                        {booking.status}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-neutral-600">
                      <span>{booking.venue}</span>
                      <span className="text-neutral-300">·</span>
                      <span>Event: {formatDisplayDate(booking.event_datetime)}</span>
                      <span className="text-neutral-300">·</span>
                      <span className="font-medium text-black">
                        {booking.tickets} ticket{booking.tickets === 1 ? '' : 's'}
                      </span>
                      <span className="text-neutral-300">·</span>
                      <span className="font-semibold text-black">
                        {formatPrice(booking.total_price)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {canCancel ? (
                      isConfirming ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleCancel(booking)}
                            disabled={isCancelling}
                            className="rounded-lg bg-black px-4 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 disabled:opacity-50"
                          >
                            {isCancelling ? 'Cancelling...' : 'Confirm cancel'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmCancelId(null)}
                            disabled={isCancelling}
                            className="rounded-lg bg-neutral-200 px-3.5 py-2 text-xs font-medium text-black transition hover:bg-neutral-300"
                          >
                            Keep
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmCancelId(booking.id)}
                          className="rounded-lg bg-black px-4 py-2 text-xs font-medium text-white transition hover:bg-neutral-800"
                        >
                          Cancel
                        </button>
                      )
                    ) : booking.status === 'confirmed' && hasStarted ? (
                      <span className="rounded-lg bg-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-600">
                        Event started
                      </span>
                    ) : null}
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
