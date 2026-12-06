import { clearDrawnMarks, hasDrawnMarks } from './drawMarks'

const CHECK_MS = 300

export function watchStaleMarks(): () => void {
  let url = location.href
  const timer = setInterval(() => {
    if (location.href !== url && hasDrawnMarks()) clearDrawnMarks()
    url = location.href
  }, CHECK_MS)
  return () => clearInterval(timer)
}
