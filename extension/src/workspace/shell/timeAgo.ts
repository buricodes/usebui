const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

export function timeAgo(at: number, now: number): string {
  const gap = Math.max(0, now - at)
  if (gap < MINUTE) return 'just now'
  if (gap < HOUR) return `${Math.floor(gap / MINUTE)} min ago`
  if (gap < DAY) return `${Math.floor(gap / HOUR)} h ago`
  if (gap < 2 * DAY) return 'yesterday'
  return new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}
