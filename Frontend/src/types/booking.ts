export type BookingStatus = 'confirmed' | 'cancelled'

export interface BookingItem {
  id: string
  user_id: string
  event_id: string
  tickets: number
  total_price: number
  booked_at: string
  status: BookingStatus
  created_at?: string
  updated_at?: string
  event_code: string
  name: string
  venue: string
  category: string
  event_datetime: string
  ticket_price: number
}
