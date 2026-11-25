export type BoxTab = 'home' | 'made' | 'errands' | 'chat' | 'settings'

export const BOX_TABS: { id: BoxTab; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'made', label: 'Library' },
  { id: 'errands', label: 'Errands' },
  { id: 'chat', label: 'Chat' },
  { id: 'settings', label: 'Settings' },
]

const GREETINGS: [number, string][] = [
  [5, 'Hey, night owl'],
  [12, 'Good morning'],
  [17, 'Good afternoon'],
  [22, 'Good evening'],
]

export function greetingFor(hour: number): string {
  return GREETINGS.find(([until]) => hour < until)?.[1] ?? 'Hey, night owl'
}

function sameDay(a: Date, b: Date): boolean {
  return a.toDateString() === b.toDateString()
}

export function dayLabel(at: number, now: number): string {
  const day = new Date(at)
  if (sameDay(day, new Date(now))) return 'Today'
  return day.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
}

export function timeLabel(at: number): string {
  return new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
}

export function homeLine(running: number, made: number): string {
  const parts = [
    running > 0 && `${running} errand${running > 1 ? 's' : ''} on the go`,
    made > 0 && `${made} thing${made > 1 ? 's' : ''} in your library`,
  ].filter(Boolean)
  return parts.length > 0
    ? `${parts.join(', ')}.`
    : 'Nothing on the go. Just talk when you need me.'
}
