import { useEffect, useState } from 'react'

type TypewriterTextProps = {
  text: string
  className?: string
  charsPerSecond?: number
  startDelayMs?: number
  onDone?: () => void
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}


export function TypewriterText({
  text,
  className,
  charsPerSecond = 55,
  startDelayMs = 0,
  onDone,
}: TypewriterTextProps) {
  const [reducedMotion] = useState(prefersReducedMotion)
  const [visibleCount, setVisibleCount] = useState(() => (reducedMotion ? text.length : 0))

  useEffect(() => {
    if (reducedMotion) return

    const msPerChar = 1000 / charsPerSecond
    let intervalId: ReturnType<typeof setInterval> | undefined

    const startTimeout = setTimeout(() => {
      intervalId = setInterval(() => {
        setVisibleCount((count) => {
          const next = Math.min(count + 1, text.length)
          if (next >= text.length && intervalId) clearInterval(intervalId)
          return next
        })
      }, msPerChar)
    }, startDelayMs)

    return () => {
      clearTimeout(startTimeout)
      if (intervalId) clearInterval(intervalId)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (visibleCount >= text.length) onDone?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleCount, text.length])

  return <p className={className}>{text.slice(0, visibleCount)}</p>
}
