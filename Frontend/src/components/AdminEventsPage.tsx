import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import {
  addEventSeats,
  createEvent,
  deleteEvent,
  fetchEvents,
  updateEvent,
} from '../services/api'
import type { EventItem, EventPayload } from '../types/event'
import { EVENT_CATEGORIES, formatDisplayDate, formatPrice } from '../utils/format'

interface AdminEventsPageProps {
  token: string
}

interface EventFormState {
  event_code: string
  name: string
  venue: string
  category: string
  event_datetime: string
  ticket_price: string
  seats_available: string
}

const EMPTY_FORM: EventFormState = {
  event_code: '',
  name: '',
  venue: '',
  category: 'concert',
  event_datetime: '',
  ticket_price: '0',
  seats_available: '50',
}

function toLocalDateTimeInput(isoString: string): string {
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function AdminEventsPage({ token }: AdminEventsPageProps) {
  const [events, setEvents] = useState<EventItem[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')

  const [form, setForm] = useState<EventFormState>(EMPTY_FORM)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  const [seatInputs, setSeatInputs] = useState<Record<string, string>>({})
  const [addingSeatsId, setAddingSeatsId] = useState<string | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    fetchEvents()
      .then((data) => {
        if (!active) return
        setEvents(data.events)
      })
      .catch((err) => {
        if (!active) return
        setErrorMessage(err instanceof Error ? err.message : 'Failed to load events.')
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  async function handleRefresh() {
    setIsLoading(true)
    setErrorMessage(null)
    try {
      const data = await fetchEvents()
      setEvents(data.events)
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to load events.')
    } finally {
      setIsLoading(false)
    }
  }

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return events
    return events.filter(
      (ev) =>
        ev.name.toLowerCase().includes(q) ||
        ev.event_code.toLowerCase().includes(q) ||
        ev.venue.toLowerCase().includes(q) ||
        ev.category.toLowerCase().includes(q)
    )
  }, [events, searchQuery])

  const stats = useMemo(() => {
    const totalOpen = events.reduce((sum, ev) => sum + (ev.seats_available || 0), 0)
    const totalBooked = events.reduce((sum, ev) => sum + (ev.booked_seats || 0), 0)
    const totalCapacity = events.reduce(
      (sum, ev) => sum + (ev.total_seats ?? (ev.seats_available || 0) + (ev.booked_seats || 0)),
      0
    )
    const avgPrice =
      events.length > 0
        ? events.reduce((sum, ev) => sum + (ev.ticket_price || 0), 0) / events.length
        : 0
    return {
      totalEvents: events.length,
      totalOpen,
      totalBooked,
      totalCapacity,
      avgPrice,
    }
  }, [events])

  function resetForm() {
    setForm(EMPTY_FORM)
    setEditingId(null)
  }

  function startEdit(eventItem: EventItem) {
    setErrorMessage(null)
    setSuccessMessage(null)
    setConfirmDeleteId(null)
    setEditingId(eventItem.id)
    setForm({
      event_code: eventItem.event_code,
      name: eventItem.name,
      venue: eventItem.venue,
      category: eventItem.category || 'other',
      event_datetime: toLocalDateTimeInput(eventItem.event_datetime),
      ticket_price: String(eventItem.ticket_price),
      seats_available: String(eventItem.seats_available),
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function updateField<K extends keyof EventFormState>(key: K, value: EventFormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  async function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrorMessage(null)
    setSuccessMessage(null)

    const eventCode = form.event_code.trim()
    const name = form.name.trim()
    const venue = form.venue.trim()
    const category = form.category.trim()
    const parsedDate = Date.parse(form.event_datetime)
    const ticketPrice = Number(form.ticket_price)
    const seatsAvailable = Number(form.seats_available)

    if (!eventCode || !name || !venue || !category) {
      setErrorMessage('Event code, name, venue, and category are required.')
      return
    }
    if (!form.event_datetime || Number.isNaN(parsedDate)) {
      setErrorMessage('Please choose a valid event date and time.')
      return
    }
    if (!Number.isFinite(ticketPrice) || ticketPrice < 0) {
      setErrorMessage('Ticket price must be 0 or greater.')
      return
    }
    if (!Number.isSafeInteger(seatsAvailable) || seatsAvailable < 1) {
      setErrorMessage('Seats available must be a whole number of at least 1.')
      return
    }

    const payload: EventPayload = {
      event_code: eventCode,
      name,
      venue,
      category,
      event_datetime: new Date(parsedDate).toISOString(),
      ticket_price: ticketPrice,
      seats_available: seatsAvailable,
    }

    setIsSaving(true)
    try {
      if (editingId) {
        const res = await updateEvent(token, editingId, payload)
        setEvents((prev) =>
          prev
            .map((item) => (item.id === editingId ? res.event : item))
            .sort((a, b) => Date.parse(a.event_datetime) - Date.parse(b.event_datetime))
        )
        setSuccessMessage(`Updated "${res.event.name}" successfully.`)
        resetForm()
      } else {
        const res = await createEvent(token, payload)
        setEvents((prev) =>
          [...prev, res.event].sort(
            (a, b) => Date.parse(a.event_datetime) - Date.parse(b.event_datetime)
          )
        )
        setSuccessMessage(`Created "${res.event.name}" (${res.event.event_code}).`)
        resetForm()
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to save event.')
    } finally {
      setIsSaving(false)
    }
  }

  async function handleAddSeats(eventItem: EventItem) {
    setErrorMessage(null)
    setSuccessMessage(null)

    const rawSeats = seatInputs[eventItem.id] ?? '10'
    const seats = Number(rawSeats)
    if (!Number.isSafeInteger(seats) || seats < 1) {
      setErrorMessage('Seats to add must be a whole number of at least 1.')
      return
    }

    setAddingSeatsId(eventItem.id)
    try {
      const res = await addEventSeats(token, eventItem.id, seats)
      setEvents((prev) => prev.map((item) => (item.id === eventItem.id ? res.event : item)))
      if (editingId === eventItem.id) {
        setForm((prev) => ({
          ...prev,
          seats_available: String(res.event.seats_available),
        }))
      }
      setSuccessMessage(`Added ${seats} seat${seats === 1 ? '' : 's'} to "${res.event.name}".`)
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to add seats.')
    } finally {
      setAddingSeatsId(null)
    }
  }

  async function handleDelete(eventItem: EventItem) {
    setErrorMessage(null)
    setSuccessMessage(null)
    setDeletingId(eventItem.id)

    try {
      await deleteEvent(token, eventItem.id)
      setEvents((prev) => prev.filter((item) => item.id !== eventItem.id))
      if (editingId === eventItem.id) {
        resetForm()
      }
      setConfirmDeleteId(null)
      setSuccessMessage(`Deleted "${eventItem.name}".`)
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to delete event.')
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="w-full px-6 sm:px-10 lg:px-12 py-8 space-y-6">
      {/* Compact Workspace Top Bar */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-black">
            Events
          </h1>
          <p className="text-sm text-neutral-500">
            {stats.totalEvents} active · {stats.totalBooked} booked · {stats.totalOpen} open ·{' '}
            {stats.totalCapacity} total seats · avg {formatPrice(Math.round(stats.avgPrice))}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <input
            type="search"
            placeholder="Search by name, code, or venue..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full sm:w-80 rounded-lg bg-neutral-100 px-4 py-2.5 text-sm text-black placeholder:text-neutral-400 outline-none transition focus:bg-neutral-50 focus:ring-2 focus:ring-black/20"
          />
          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={isLoading}
            className="shrink-0 rounded-lg bg-neutral-100 px-4 py-2.5 text-sm font-medium text-black transition hover:bg-neutral-200 disabled:opacity-50"
          >
            {isLoading ? 'Loading...' : 'Refresh'}
          </button>
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-lg bg-black px-4 py-3 text-sm text-white"
        >
          {errorMessage}
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="rounded-lg bg-neutral-100 px-4 py-3 text-sm font-medium text-black"
        >
          {successMessage}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
        {/* Left: Add / Edit Event Form */}
        <section className="xl:col-span-4 rounded-xl bg-neutral-50 p-6 sm:p-7">
          <div className="mb-5 flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-black">
              {editingId ? 'Edit event' : 'New event'}
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="rounded-lg bg-neutral-200 px-3 py-1.5 text-xs font-medium text-black transition hover:bg-neutral-300"
              >
                Cancel edit
              </button>
            )}
          </div>

          <form onSubmit={handleFormSubmit} className="space-y-4" noValidate>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="event-code"
                  className="mb-1.5 block text-xs font-medium text-neutral-700"
                >
                  Event code
                </label>
                <input
                  id="event-code"
                  type="text"
                  placeholder="EVT-2026-01"
                  value={form.event_code}
                  onChange={(e) => updateField('event_code', e.target.value)}
                  disabled={isSaving}
                  className="w-full rounded-lg bg-white px-3.5 py-2.5 text-sm text-black placeholder:text-neutral-400 outline-none transition focus:ring-2 focus:ring-black/20"
                />
              </div>

              <div>
                <label
                  htmlFor="event-category"
                  className="mb-1.5 block text-xs font-medium text-neutral-700"
                >
                  Category
                </label>
                <select
                  id="event-category"
                  value={form.category}
                  onChange={(e) => updateField('category', e.target.value)}
                  disabled={isSaving}
                  className="w-full rounded-lg bg-white px-3.5 py-2.5 text-sm text-black capitalize outline-none transition focus:ring-2 focus:ring-black/20"
                >
                  {EVENT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="event-name"
                className="mb-1.5 block text-xs font-medium text-neutral-700"
              >
                Event name
              </label>
              <input
                id="event-name"
                type="text"
                placeholder="Midnight Symphony Live"
                value={form.name}
                onChange={(e) => updateField('name', e.target.value)}
                disabled={isSaving}
                className="w-full rounded-lg bg-white px-3.5 py-2.5 text-sm text-black placeholder:text-neutral-400 outline-none transition focus:ring-2 focus:ring-black/20"
              />
            </div>

            <div>
              <label
                htmlFor="event-venue"
                className="mb-1.5 block text-xs font-medium text-neutral-700"
              >
                Venue
              </label>
              <input
                id="event-venue"
                type="text"
                placeholder="Grand City Auditorium"
                value={form.venue}
                onChange={(e) => updateField('venue', e.target.value)}
                disabled={isSaving}
                className="w-full rounded-lg bg-white px-3.5 py-2.5 text-sm text-black placeholder:text-neutral-400 outline-none transition focus:ring-2 focus:ring-black/20"
              />
            </div>

            <div>
              <label
                htmlFor="event-datetime"
                className="mb-1.5 block text-xs font-medium text-neutral-700"
              >
                Date &amp; time
              </label>
              <input
                id="event-datetime"
                type="datetime-local"
                value={form.event_datetime}
                onChange={(e) => updateField('event_datetime', e.target.value)}
                disabled={isSaving}
                className="w-full rounded-lg bg-white px-3.5 py-2.5 text-sm text-black outline-none transition focus:ring-2 focus:ring-black/20"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="event-price"
                  className="mb-1.5 block text-xs font-medium text-neutral-700"
                >
                  Price (INR)
                </label>
                <input
                  id="event-price"
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.ticket_price}
                  onChange={(e) => updateField('ticket_price', e.target.value)}
                  disabled={isSaving}
                  className="w-full rounded-lg bg-white px-3.5 py-2.5 text-sm text-black outline-none transition focus:ring-2 focus:ring-black/20"
                />
              </div>

              <div>
                <label
                  htmlFor="event-seats"
                  className="mb-1.5 block text-xs font-medium text-neutral-700"
                >
                  Seats
                </label>
                <input
                  id="event-seats"
                  type="number"
                  min="1"
                  step="1"
                  value={form.seats_available}
                  onChange={(e) => updateField('seats_available', e.target.value)}
                  disabled={isSaving}
                  className="w-full rounded-lg bg-white px-3.5 py-2.5 text-sm text-black outline-none transition focus:ring-2 focus:ring-black/20"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSaving}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-black px-5 py-3 text-sm font-medium text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:bg-neutral-400"
            >
              {isSaving ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                  <span>{editingId ? 'Saving...' : 'Creating...'}</span>
                </>
              ) : (
                <span>{editingId ? 'Save changes' : 'Add event'}</span>
              )}
            </button>
          </form>
        </section>

        {/* Right: Clean Full-Width Events List */}
        <section className="xl:col-span-8">
          {isLoading ? (
            <div className="rounded-xl bg-neutral-50 p-12 text-center text-sm text-neutral-500">
              Loading events...
            </div>
          ) : filteredEvents.length === 0 ? (
            <div className="rounded-xl bg-neutral-50 p-12 text-center space-y-1.5">
              <p className="text-sm font-medium text-black">No events to show</p>
              <p className="text-sm text-neutral-500">
                {searchQuery
                  ? 'No events match your current search.'
                  : 'Create an event using the form on the left.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredEvents.map((ev) => {
                const isEditingThis = editingId === ev.id
                const isConfirmingDelete = confirmDeleteId === ev.id
                const isAdding = addingSeatsId === ev.id
                const isDeleting = deletingId === ev.id
                const seatValue = seatInputs[ev.id] ?? '10'
                const bookedSeats = ev.booked_seats ?? 0
                const totalSeats = ev.total_seats ?? ev.seats_available + bookedSeats

                return (
                  <article
                    key={ev.id}
                    className={`rounded-xl px-5 py-4 transition-colors ${
                      isEditingThis
                        ? 'bg-neutral-100 ring-2 ring-black'
                        : 'bg-neutral-50 hover:bg-neutral-100/80'
                    }`}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      {/* Event info */}
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <h3 className="text-base font-semibold text-black">{ev.name}</h3>
                          <span className="rounded bg-black px-2 py-0.5 font-mono text-[11px] font-medium text-white">
                            {ev.event_code}
                          </span>
                          <span className="rounded bg-white px-2 py-0.5 text-xs capitalize text-neutral-600">
                            {ev.category}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-neutral-600">
                          <span>{ev.venue}</span>
                          <span className="text-neutral-300">·</span>
                          <span>{formatDisplayDate(ev.event_datetime)}</span>
                          <span className="text-neutral-300">·</span>
                          <span className="font-medium text-black">
                            {formatPrice(ev.ticket_price)}
                          </span>
                          <span className="text-neutral-300">·</span>
                          <span className="font-medium text-black">
                            {bookedSeats} booked / {totalSeats} total ({ev.seats_available} open)
                          </span>
                        </div>
                      </div>

                      {/* Inline actions */}
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <div className="flex items-center gap-1.5 rounded-lg bg-white p-1">
                          <label htmlFor={`add-seats-${ev.id}`} className="sr-only">
                            Seats to add for {ev.name}
                          </label>
                          <input
                            id={`add-seats-${ev.id}`}
                            type="number"
                            min="1"
                            step="1"
                            value={seatValue}
                            onChange={(e) =>
                              setSeatInputs((prev) => ({
                                ...prev,
                                [ev.id]: e.target.value,
                              }))
                            }
                            disabled={isAdding}
                            className="w-16 rounded px-2 py-1 text-xs font-medium text-black outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => void handleAddSeats(ev)}
                            disabled={isAdding}
                            className="rounded-md bg-black px-3 py-1.5 text-xs font-medium text-white transition hover:bg-neutral-800 disabled:opacity-50"
                          >
                            {isAdding ? 'Adding...' : '+ Seats'}
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => startEdit(ev)}
                          className="rounded-lg bg-white px-3.5 py-2 text-xs font-medium text-black transition hover:bg-black hover:text-white"
                        >
                          {isEditingThis ? 'Editing' : 'Edit'}
                        </button>

                        {isConfirmingDelete ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleDelete(ev)}
                              disabled={isDeleting}
                              className="rounded-lg bg-black px-3 py-2 text-xs font-medium text-white transition hover:bg-neutral-800 disabled:opacity-50"
                            >
                              {isDeleting ? 'Deleting...' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              disabled={isDeleting}
                              className="rounded-lg bg-neutral-200 px-3 py-2 text-xs font-medium text-black transition hover:bg-neutral-300"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(ev.id)}
                            className="rounded-lg bg-neutral-200 px-3.5 py-2 text-xs font-medium text-black transition hover:bg-black hover:text-white"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
