export interface EventItem {
  id: string
  event_code: string
  name: string
  venue: string
  category: string
  event_datetime: string
  ticket_price: number
  seats_available: number
  booked_seats?: number
  total_seats?: number
  title?: string
  location?: string
  event_date?: string
  capacity?: number
  created_by?: string
  created_at?: string
  updated_at?: string
}

export interface EventPayload {
  event_code: string
  name: string
  venue: string
  category: string
  event_datetime: string
  ticket_price: number
  seats_available: number
  booked_seats?: number
  total_seats?: number
}

export interface EventSearchParams {
  name?: string
  venue?: string
  category?: string
  startDate?: string
  endDate?: string
  minPrice?: string
  maxPrice?: string
  limit?: number
  cursor?: string
}

export interface PaginationMeta {
  limit: number
  total: number
  hasMore: boolean
  nextCursor: string | null
}

export interface PaginatedEventsResponse {
  events: EventItem[]
  pagination: PaginationMeta
}
