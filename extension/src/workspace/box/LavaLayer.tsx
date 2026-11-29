import { usePresence } from 'motion/react'
import { useEffect, useRef } from 'react'

import type { Point } from '@/lib/geometry'

import { runLava } from './lavaRun'

const GOO_ID = 'bui-box-goo'

function GooFilter() {
  return (
    <svg aria-hidden width="0" height="0" className="absolute">
      <filter id={GOO_ID} colorInterpolationFilters="sRGB">
        <feGaussianBlur in="SourceGraphic" stdDeviation="10" result="blur" />
        <feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 22 -9" />
      </filter>
    </svg>
  )
}

export function LavaLayer({ cursor }: { cursor: () => Point }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [present, safeToRemove] = usePresence()
  useEffect(() => {
    const element = canvas.current
    if (!element) return
    return runLava(element, present, cursor, () => safeToRemove?.())
  }, [present, cursor, safeToRemove])
  return (
    <>
      <GooFilter />
      <canvas
        ref={canvas}
        aria-hidden
        className="pointer-events-none fixed inset-0 h-full w-full"
        style={{ filter: `url(#${GOO_ID})` }}
      />
    </>
  )
}
