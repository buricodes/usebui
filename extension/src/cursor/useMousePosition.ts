import { useEffect, useState } from 'react'
import { useMotionValue } from 'motion/react'

export function useMousePosition() {
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const [isVisible, setIsVisible] = useState(false)

  useEffect(() => {
    function reveal(event: MouseEvent) {
      x.set(event.clientX)
      y.set(event.clientY)
      setIsVisible(true)
    }

    function show() {
      setIsVisible(true)
    }

    function hide() {
      setIsVisible(false)
    }

    function handleVisibilityChange() {
      if (document.visibilityState === 'hidden') hide()
      else show()
    }

    window.addEventListener('mousemove', reveal, { capture: true })
    window.addEventListener('mousedown', reveal, { capture: true })
    document.addEventListener('mouseleave', hide)
    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('blur', hide)
    window.addEventListener('focus', show)

    return () => {
      window.removeEventListener('mousemove', reveal, { capture: true })
      window.removeEventListener('mousedown', reveal, { capture: true })
      document.removeEventListener('mouseleave', hide)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      window.removeEventListener('blur', hide)
      window.removeEventListener('focus', show)
    }
  }, [x, y])

  return { x, y, isVisible }
}
