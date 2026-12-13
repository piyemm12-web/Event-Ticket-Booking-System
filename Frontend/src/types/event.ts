export interface EventItem {
  id: string
  event_code: string
  name: string
  venue: string
  category: string
  event_datetime: string
  ticket_price: number
  seats_available: number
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
}
