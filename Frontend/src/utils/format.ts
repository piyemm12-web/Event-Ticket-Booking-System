export const EVENT_CATEGORIES = [
  'concert',
  'conference',
  'workshop',
  'sports',
  'theater',
  'other',
] as const

export function formatDisplayDate(isoString: string): string {
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return isoString
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

export function formatPrice(amount: number): string {
  if (amount === 0) return 'Free'
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(amount)
}
