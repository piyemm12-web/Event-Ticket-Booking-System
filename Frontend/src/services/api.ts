import type {
  AuthCredentials,
  AuthUser,
  LoginResponse,
  RegisterResponse,
} from '../types/auth'
import type { BookingItem } from '../types/booking'
import type {
  EventItem,
  EventPayload,
  EventSearchParams,
  PaginatedEventsResponse,
} from '../types/event'

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? ''
const AUTH_STORAGE_KEY = 'eventpass_auth'

interface StoredAuth {
  token: string
  user: AuthUser
}

async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  token?: string
): Promise<T> {
  const headers = new Headers(options.headers)
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  })

  const data = await response.json().catch(() => ({}))

  if (!response.ok) {
    const message =
      typeof data?.error === 'string' && data.error.trim().length > 0
        ? data.error
        : `Request failed with status ${response.status}`
    throw new Error(message)
  }

  return data as T
}

export function registerUser(credentials: AuthCredentials): Promise<RegisterResponse> {
  return apiRequest<RegisterResponse>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(credentials),
  })
}

export function loginUser(credentials: AuthCredentials): Promise<LoginResponse> {
  return apiRequest<LoginResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(credentials),
  })
}

export function fetchCurrentUser(token: string): Promise<{ user: AuthUser }> {
  return apiRequest<{ user: AuthUser }>('/api/auth/me', {}, token)
}

export function fetchEvents(limit = 100): Promise<PaginatedEventsResponse> {
  return apiRequest<PaginatedEventsResponse>(`/api/events?limit=${limit}`)
}

export function searchEvents(
  filters: EventSearchParams
): Promise<PaginatedEventsResponse> {
  const params = new URLSearchParams()
  const { limit, cursor, ...searchOnly } = filters
  let hasSearchFilter = false

  for (const [key, value] of Object.entries(searchOnly)) {
    if (typeof value === 'string' && value.trim().length > 0) {
      params.set(key, value.trim())
      hasSearchFilter = true
    }
  }

  if (typeof limit === 'number' && limit > 0) {
    params.set('limit', String(limit))
  }
  if (typeof cursor === 'string' && cursor.trim().length > 0) {
    params.set('cursor', cursor.trim())
  }

  const query = params.toString()
  const basePath = hasSearchFilter ? '/api/events/search' : '/api/events'
  return apiRequest<PaginatedEventsResponse>(query ? `${basePath}?${query}` : basePath)
}

export function createEvent(
  token: string,
  payload: EventPayload
): Promise<{ message: string; event: EventItem }> {
  return apiRequest<{ message: string; event: EventItem }>(
    '/api/events',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    token
  )
}

export function updateEvent(
  token: string,
  id: string,
  payload: EventPayload
): Promise<{ message: string; event: EventItem }> {
  return apiRequest<{ message: string; event: EventItem }>(
    `/api/events/${id}`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
    token
  )
}

export function deleteEvent(
  token: string,
  id: string
): Promise<{ message: string }> {
  return apiRequest<{ message: string }>(
    `/api/events/${id}`,
    {
      method: 'DELETE',
    },
    token
  )
}

export function addEventSeats(
  token: string,
  id: string,
  seats: number
): Promise<{ message: string; event: EventItem }> {
  return apiRequest<{ message: string; event: EventItem }>(
    `/api/events/${id}/add-seats`,
    {
      method: 'POST',
      body: JSON.stringify({ seats }),
    },
    token
  )
}

export function bookEvent(
  token: string,
  eventId: string,
  tickets: number
): Promise<{ message: string; booking: BookingItem }> {
  return apiRequest<{ message: string; booking: BookingItem }>(
    `/api/events/${eventId}/book`,
    {
      method: 'POST',
      body: JSON.stringify({ tickets }),
    },
    token
  )
}

export function fetchMyBookings(
  token: string
): Promise<{ bookings: BookingItem[] }> {
  return apiRequest<{ bookings: BookingItem[] }>('/api/bookings/me', {}, token)
}

export function cancelBooking(
  token: string,
  bookingId: string
): Promise<{ message: string; booking: BookingItem }> {
  return apiRequest<{ message: string; booking: BookingItem }>(
    `/api/bookings/${bookingId}/cancel`,
    {
      method: 'POST',
    },
    token
  )
}

export function getStoredAuth(): StoredAuth | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<StoredAuth>
    if (typeof parsed.token === 'string' && parsed.user?.id && parsed.user?.username) {
      return { token: parsed.token, user: parsed.user }
    }
    return null
  } catch {
    return null
  }
}

export function saveStoredAuth(auth: StoredAuth): void {
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(auth))
}

export function clearStoredAuth(): void {
  localStorage.removeItem(AUTH_STORAGE_KEY)
}
