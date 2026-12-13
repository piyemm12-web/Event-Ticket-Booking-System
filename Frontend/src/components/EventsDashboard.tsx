import { useCallback, useEffect, useRef, useState } from 'react'
import { bookEvent, searchEvents } from '../services/api'
import type { EventItem, EventSearchParams } from '../types/event'
import { EVENT_CATEGORIES, formatDisplayDate, formatPrice } from '../utils/format'

interface EventsDashboardProps {
  token: string
  onGoToBookings: () => void
}

interface FilterState {
  name: string
  venue: string
  category: string
  startDate: string
  endDate: string
  minPrice: string
  maxPrice: string
}

const PAGE_SIZE = 9

const INITIAL_FILTERS: FilterState = {
  name: '',
  venue: '',
  category: '',
  startDate: '',
  endDate: '',
  minPrice: '',
  maxPrice: '',
}

function buildSearchParams(filters: FilterState): {
  params?: EventSearchParams
  validationError?: string
} {
  const minPriceNum = filters.minPrice.trim() ? Number(filters.minPrice) : null
  const maxPriceNum = filters.maxPrice.trim() ? Number(filters.maxPrice) : null

  if (minPriceNum !== null && (!Number.isFinite(minPriceNum) || minPriceNum < 0)) {
    return { validationError: 'Min price must be 0 or greater.' }
  }
  if (maxPriceNum !== null && (!Number.isFinite(maxPriceNum) || maxPriceNum < 0)) {
    return { validationError: 'Max price must be 0 or greater.' }
  }
  if (minPriceNum !== null && maxPriceNum !== null && minPriceNum > maxPriceNum) {
    return { validationError: 'Min price cannot be greater than max price.' }
  }
  if (filters.startDate && filters.endDate && filters.startDate > filters.endDate) {
    return { validationError: 'From date cannot be after To date.' }
  }

  return {
    params: {
      name: filters.name,
      venue: filters.venue,
      category: filters.category,
      startDate: filters.startDate
        ? new Date(`${filters.startDate}T00:00:00`).toISOString()
        : '',
      endDate: filters.endDate
        ? new Date(`${filters.endDate}T23:59:59.999`).toISOString()
        : '',
      minPrice: filters.minPrice,
      maxPrice: filters.maxPrice,
    },
  }
}

export function EventsDashboard({ token, onGoToBookings }: EventsDashboardProps) {
  const [events, setEvents] = useState<EventItem[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)

  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTERS)
  const [ticketCounts, setTicketCounts] = useState<Record<string, number>>({})
  const [bookingEventId, setBookingEventId] = useState<string | null>(null)
  const [bookingSuccess, setBookingSuccess] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())

  const [isLoading, setIsLoading] = useState(true)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [refreshTick, setRefreshTick] = useState(0)

  const sentinelRef = useRef<HTMLDivElement | null>(null)
  const loadingMoreRef = useRef(false)
  const requestSeqRef = useRef(0)

  const hasActiveFilters = Object.values(filters).some((value) => value.trim().length > 0)

  // Keep current time updated so events that start while open disable booking
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 30000)
    return () => window.clearInterval(interval)
  }, [])

  // Initial load & filter-driven reset
  useEffect(() => {
    const { params, validationError } = buildSearchParams(filters)
    if (validationError) {
      const timer = window.setTimeout(() => {
        setErrorMessage(validationError)
        setIsLoading(false)
      }, 0)
      return () => window.clearTimeout(timer)
    }

    let active = true
    const seq = ++requestSeqRef.current
    const delay = hasActiveFilters ? 250 : 0

    const timer = window.setTimeout(() => {
      setIsLoading(true)
      setErrorMessage(null)

      searchEvents({ ...(params ?? {}), limit: PAGE_SIZE })
        .then((data) => {
          if (!active || seq !== requestSeqRef.current) return
          setEvents(data.events)
          setTotalCount(data.pagination.total)
          setNextCursor(data.pagination.nextCursor)
          setHasMore(data.pagination.hasMore)
        })
        .catch((err) => {
          if (!active || seq !== requestSeqRef.current) return
          setErrorMessage(err instanceof Error ? err.message : 'Failed to load events.')
        })
        .finally(() => {
          if (active && seq === requestSeqRef.current) {
            setIsLoading(false)
          }
        })
    }, delay)

    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [filters, hasActiveFilters, refreshTick])

  const loadMore = useCallback(async () => {
    if (loadingMoreRef.current || !hasMore || !nextCursor) return

    const { params, validationError } = buildSearchParams(filters)
    if (validationError) return

    const seq = requestSeqRef.current
    loadingMoreRef.current = true
    setIsLoadingMore(true)

    try {
      const data = await searchEvents({
        ...(params ?? {}),
        limit: PAGE_SIZE,
        cursor: nextCursor,
      })
      if (seq !== requestSeqRef.current) return

      setEvents((prev) => {
        const seen = new Set(prev.map((item) => item.id))
        const incoming = data.events.filter((item) => !seen.has(item.id))
        return [...prev, ...incoming]
      })
      setTotalCount(data.pagination.total)
      setNextCursor(data.pagination.nextCursor)
      setHasMore(data.pagination.hasMore)
    } catch (err) {
      if (seq === requestSeqRef.current) {
        setErrorMessage(err instanceof Error ? err.message : 'Failed to load more events.')
      }
    } finally {
      loadingMoreRef.current = false
      setIsLoadingMore(false)
    }
  }, [filters, hasMore, nextCursor])

  // Infinite scroll observer
  useEffect(() => {
    const sentinel = sentinelRef.current
    if (!sentinel || !hasMore || isLoading) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void loadMore()
        }
      },
      { rootMargin: '220px' }
    )

    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [hasMore, isLoading, loadMore])

  function updateFilter<K extends keyof FilterState>(key: K, value: FilterState[K]) {
    setFilters((prev) => ({ ...prev, [key]: value }))
  }

  function clearFilters() {
    setFilters(INITIAL_FILTERS)
    setErrorMessage(null)
  }

  function getSelectedTickets(ev: EventItem): number {
    const raw = ticketCounts[ev.id] ?? 1
    if (ev.seats_available <= 0) return 1
    return Math.min(Math.max(1, raw), ev.seats_available)
  }

  function setSelectedTickets(ev: EventItem, nextValue: number) {
    const clamped =
      ev.seats_available > 0
        ? Math.min(Math.max(1, Math.floor(nextValue)), ev.seats_available)
        : 1
    setTicketCounts((prev) => ({ ...prev, [ev.id]: clamped }))
  }

  async function handleBook(ev: EventItem) {
    const tickets = getSelectedTickets(ev)
    setErrorMessage(null)
    setBookingSuccess(null)
    setBookingEventId(ev.id)

    try {
      const res = await bookEvent(token, ev.id, tickets)
      setEvents((prev) =>
        prev.map((item) => {
          if (item.id !== ev.id) return item
          const nextAvailable = Math.max(0, item.seats_available - tickets)
          const nextBooked = (item.booked_seats ?? 0) + tickets
          return {
            ...item,
            seats_available: nextAvailable,
            booked_seats: nextBooked,
            total_seats: item.total_seats ?? nextAvailable + nextBooked,
          }
        })
      )
      setTicketCounts((prev) => ({ ...prev, [ev.id]: 1 }))
      const totalBooked = res.booking?.tickets ?? tickets
      setBookingSuccess(
        totalBooked > tickets
          ? `Added ${tickets} ticket${tickets === 1 ? '' : 's'} for "${ev.name}" (${totalBooked} total).`
          : `Booked ${tickets} ticket${tickets === 1 ? '' : 's'} for "${ev.name}".`
      )
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to book tickets.')
    } finally {
      setBookingEventId(null)
    }
  }

  return (
    <div className="w-full px-6 sm:px-10 lg:px-12 py-8 space-y-6">
      {/* Header Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-black">
            Upcoming events
          </h1>
          <span className="text-sm text-neutral-500">
            {isLoading
              ? 'Loading...'
              : totalCount > events.length
                ? `Showing ${events.length} of ${totalCount} upcoming`
                : `${totalCount} event${totalCount === 1 ? '' : 's'} available`}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setRefreshTick((tick) => tick + 1)}
          disabled={isLoading || isLoadingMore}
          className="self-start sm:self-auto rounded-lg bg-neutral-100 px-4 py-2.5 text-sm font-medium text-black transition hover:bg-neutral-200 disabled:opacity-50"
        >
          {isLoading ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      {/* Search & Filters Panel */}
      <section aria-label="Search and filter events" className="rounded-xl bg-neutral-50 p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2">
            <label htmlFor="search-name" className="mb-1 block text-xs font-medium text-neutral-700">
              Search event
            </label>
            <input
              id="search-name"
              type="search"
              placeholder="Name or keyword..."
              value={filters.name}
              onChange={(e) => updateFilter('name', e.target.value)}
              className="w-full rounded-lg bg-white px-3.5 py-2.5 text-sm text-black placeholder:text-neutral-400 outline-none transition focus:ring-2 focus:ring-black/20"
            />
          </div>

          <div>
            <label htmlFor="search-venue" className="mb-1 block text-xs font-medium text-neutral-700">
              Venue
            </label>
            <input
              id="search-venue"
              type="search"
              placeholder="City or hall..."
              value={filters.venue}
              onChange={(e) => updateFilter('venue', e.target.value)}
              className="w-full rounded-lg bg-white px-3.5 py-2.5 text-sm text-black placeholder:text-neutral-400 outline-none transition focus:ring-2 focus:ring-black/20"
            />
          </div>

          <div>
            <label htmlFor="filter-start-date" className="mb-1 block text-xs font-medium text-neutral-700">
              From date
            </label>
            <input
              id="filter-start-date"
              type="date"
              value={filters.startDate}
              onChange={(e) => updateFilter('startDate', e.target.value)}
              className="w-full rounded-lg bg-white px-3.5 py-2.5 text-sm text-black outline-none transition focus:ring-2 focus:ring-black/20"
            />
          </div>

          <div>
            <label htmlFor="filter-end-date" className="mb-1 block text-xs font-medium text-neutral-700">
              To date
            </label>
            <input
              id="filter-end-date"
              type="date"
              value={filters.endDate}
              onChange={(e) => updateFilter('endDate', e.target.value)}
              className="w-full rounded-lg bg-white px-3.5 py-2.5 text-sm text-black outline-none transition focus:ring-2 focus:ring-black/20"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="filter-min-price" className="mb-1 block text-xs font-medium text-neutral-700">
                Min ₹
              </label>
              <input
                id="filter-min-price"
                type="number"
                min="0"
                placeholder="0"
                value={filters.minPrice}
                onChange={(e) => updateFilter('minPrice', e.target.value)}
                className="w-full rounded-lg bg-white px-3 py-2.5 text-sm text-black placeholder:text-neutral-400 outline-none transition focus:ring-2 focus:ring-black/20"
              />
            </div>
            <div>
              <label htmlFor="filter-max-price" className="mb-1 block text-xs font-medium text-neutral-700">
                Max ₹
              </label>
              <input
                id="filter-max-price"
                type="number"
                min="0"
                placeholder="Any"
                value={filters.maxPrice}
                onChange={(e) => updateFilter('maxPrice', e.target.value)}
                className="w-full rounded-lg bg-white px-3 py-2.5 text-sm text-black placeholder:text-neutral-400 outline-none transition focus:ring-2 focus:ring-black/20"
              />
            </div>
          </div>
        </div>

        {/* Category Pills & Clear */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by category">
            <button
              type="button"
              onClick={() => updateFilter('category', '')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
                filters.category === ''
                  ? 'bg-black text-white'
                  : 'bg-white text-neutral-700 hover:text-black'
              }`}
            >
              All categories
            </button>
            {EVENT_CATEGORIES.map((category) => (
              <button
                key={category}
                type="button"
                onClick={() =>
                  updateFilter('category', filters.category === category ? '' : category)
                }
                className={`rounded-lg px-3.5 py-1.5 text-xs font-medium capitalize transition ${
                  filters.category === category
                    ? 'bg-black text-white'
                    : 'bg-white text-neutral-700 hover:text-black'
                }`}
              >
                {category}
              </button>
            ))}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="rounded-lg bg-neutral-200 px-3.5 py-1.5 text-xs font-medium text-black transition hover:bg-neutral-300"
            >
              Clear filters
            </button>
          )}
        </div>
      </section>

      {errorMessage && (
        <div role="alert" className="rounded-lg bg-black px-4 py-3 text-sm text-white">
          {errorMessage}
        </div>
      )}

      {bookingSuccess && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-neutral-100 px-4 py-3 text-sm text-black"
        >
          <span className="font-medium">{bookingSuccess}</span>
          <button
            type="button"
            onClick={onGoToBookings}
            className="rounded-lg bg-black px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-neutral-800"
          >
            View My Bookings
          </button>
        </div>
      )}

      {/* Events Grid */}
      {isLoading ? (
        <div className="rounded-xl bg-neutral-50 p-12 text-center text-sm text-neutral-500">
          Loading upcoming events...
        </div>
      ) : events.length === 0 ? (
        <div className="rounded-xl bg-neutral-50 p-12 text-center space-y-2">
          <p className="text-base font-medium text-black">No upcoming events match your search</p>
          <p className="text-sm text-neutral-500">
            {hasActiveFilters
              ? 'Try adjusting or clearing your filters to see more events.'
              : 'Check back soon for newly published events.'}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="mt-2 rounded-lg bg-black px-4 py-2 text-xs font-medium text-white transition hover:bg-neutral-800"
            >
              Reset filters
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {events.map((ev) => {
              const isSoldOut = ev.seats_available <= 0
              const eventTime = Date.parse(ev.event_datetime)
              const hasStarted = Number.isNaN(eventTime) || eventTime <= now
              const isBookDisabled = isSoldOut || hasStarted
              const isLowSeats = !isSoldOut && ev.seats_available <= 10
              const selectedTickets = getSelectedTickets(ev)
              const isBookingThis = bookingEventId === ev.id
              const totalPrice = ev.ticket_price * selectedTickets
              const bookedSeats = ev.booked_seats ?? 0
              const totalSeats = ev.total_seats ?? ev.seats_available + bookedSeats
              const bookedPercent =
                totalSeats > 0 ? Math.min(100, Math.round((bookedSeats / totalSeats) * 100)) : 0

              return (
                <article
                  key={ev.id}
                  className="flex flex-col justify-between gap-5 rounded-xl bg-neutral-50 p-6 transition-colors hover:bg-neutral-100/90"
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-black px-2 py-0.5 font-mono text-[11px] font-medium text-white">
                          {ev.event_code}
                        </span>
                        <span className="rounded bg-white px-2.5 py-0.5 text-xs capitalize text-neutral-700">
                          {ev.category}
                        </span>
                      </div>

                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          isSoldOut || hasStarted
                            ? 'bg-black text-white'
                            : isLowSeats
                              ? 'bg-neutral-200 text-black'
                              : 'bg-white text-neutral-700'
                        }`}
                      >
                        {hasStarted
                          ? 'Started'
                          : isSoldOut
                            ? 'Sold out'
                            : `${ev.seats_available} seats left`}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <h2 className="text-lg font-semibold tracking-tight text-black">
                        {ev.name}
                      </h2>
                      <p className="text-sm text-neutral-600">{ev.venue}</p>
                    </div>
                  </div>

                  <div className="space-y-4 pt-2">
                    <div className="flex items-end justify-between gap-4">
                      <div className="space-y-0.5">
                        <p className="text-xs text-neutral-500">Date &amp; time</p>
                        <p className="text-sm font-medium text-black">
                          {formatDisplayDate(ev.event_datetime)}
                        </p>
                      </div>

                      <div className="text-right space-y-0.5">
                        <p className="text-xs text-neutral-500">Ticket</p>
                        <p className="text-lg font-bold text-black">
                          {formatPrice(ev.ticket_price)}
                        </p>
                      </div>
                    </div>

                    {/* Booked vs Total Seats */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-neutral-600">
                          Booked <span className="font-semibold text-black">{bookedSeats}</span> /{' '}
                          {totalSeats}
                        </span>
                        <span className="text-neutral-500">
                          {ev.seats_available} open
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white">
                        <div
                          className="h-full rounded-full bg-black transition-all duration-300"
                          style={{ width: `${bookedPercent}%` }}
                        />
                      </div>
                    </div>

                    {/* Ticket selector + Book button */}
                    <div className="flex items-center justify-between gap-3 pt-2">
                      <div
                        className={`inline-flex items-center rounded-lg bg-white p-1 ${
                          isBookDisabled ? 'opacity-50' : ''
                        }`}
                      >
                        <button
                          type="button"
                          aria-label={`Decrease tickets for ${ev.name}`}
                          disabled={isBookDisabled || selectedTickets <= 1 || isBookingThis}
                          onClick={() => setSelectedTickets(ev, selectedTickets - 1)}
                          className="flex h-8 w-8 items-center justify-center rounded-md text-sm font-semibold text-black transition hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          −
                        </button>
                        <label htmlFor={`tickets-${ev.id}`} className="sr-only">
                          Number of tickets for {ev.name}
                        </label>
                        <input
                          id={`tickets-${ev.id}`}
                          type="number"
                          min={1}
                          max={Math.max(1, ev.seats_available)}
                          step={1}
                          value={selectedTickets}
                          disabled={isBookDisabled || isBookingThis}
                          onChange={(e) => {
                            const val = Number(e.target.value)
                            if (Number.isFinite(val)) {
                              setSelectedTickets(ev, val)
                            }
                          }}
                          className="w-12 bg-transparent text-center text-sm font-semibold text-black outline-none"
                        />
                        <button
                          type="button"
                          aria-label={`Increase tickets for ${ev.name}`}
                          disabled={
                            isBookDisabled ||
                            selectedTickets >= ev.seats_available ||
                            isBookingThis
                          }
                          onClick={() => setSelectedTickets(ev, selectedTickets + 1)}
                          className="flex h-8 w-8 items-center justify-center rounded-md text-sm font-semibold text-black transition hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          +
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={isBookDisabled || isBookingThis}
                        onClick={() => void handleBook(ev)}
                        className="flex-1 rounded-lg bg-black px-4 py-2.5 text-sm font-medium text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:bg-neutral-300 disabled:text-neutral-600"
                      >
                        {isBookingThis
                          ? 'Booking...'
                          : hasStarted
                            ? 'Started'
                            : isSoldOut
                              ? 'Sold Out'
                              : ev.ticket_price === 0
                                ? 'Book Free'
                                : `Book · ${formatPrice(totalPrice)}`}
                      </button>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>

          {/* Infinite Scroll Sentinel & Status */}
          <div ref={sentinelRef} className="flex flex-col items-center justify-center pt-4 pb-2">
            {isLoadingMore ? (
              <div className="flex items-center gap-2 text-sm text-neutral-500">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-neutral-300 border-t-black" />
                <span>Loading more events...</span>
              </div>
            ) : hasMore ? (
              <button
                type="button"
                onClick={() => void loadMore()}
                className="rounded-lg bg-neutral-100 px-5 py-2.5 text-sm font-medium text-black transition hover:bg-neutral-200"
              >
                Load more events
              </button>
            ) : (
              <p className="text-xs text-neutral-400">
                All {totalCount} upcoming event{totalCount === 1 ? '' : 's'} loaded
              </p>
            )}
          </div>
        </>
      )}
    </div>
  )
}
