import { useEffect, useRef } from 'react'
import { motion } from 'motion/react'

import { targetRingBox, useTargetRing } from '@/execution/fast/targetRing'

const PAD_PX = 6

export function TargetRingView() {
  const ring = useTargetRing()
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!ring) return
    let frame = 0
    const place = () => {
      const box = targetRingBox(ring)
      const element = ref.current
      if (box && element) {
        element.style.transform = `translate(${box.left - PAD_PX}px, ${box.top - PAD_PX}px)`
        element.style.width = `${box.right - box.left + PAD_PX * 2}px`
        element.style.height = `${box.bottom - box.top + PAD_PX * 2}px`
      }
      frame = requestAnimationFrame(place)
    }
    place()
    return () => cancelAnimationFrame(frame)
  }, [ring])

  if (!ring) return null
  return (
    <div ref={ref} className="pointer-events-none fixed top-0 left-0 z-[2147483645]">
      <motion.div
        key={ring.id}
        className="h-full w-full rounded-xl border-[3px] border-[var(--bui-primary)] shadow-[0_0_0_4px_rgba(207,90,34,0.25)]"
        initial={{ opacity: 0, scale: 1.15 }}
        animate={{ opacity: [1, 0.55, 1], scale: [1, 1.05, 1] }}
        transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
      />
    </div>
  )
}
