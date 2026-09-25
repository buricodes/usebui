import { useEffect, useRef } from 'react'
import { Compass } from 'lucide-react'
import { motion, useMotionValue, useSpring } from 'motion/react'
import type { MotionValue } from 'motion/react'

import { shortTitle } from '@/discovery/pageName'
import type { DiscoveryUpdate } from '@/types/discovery'

const PANEL_WIDTH = 320
const CURSOR_GAP = 22
const EDGE_MARGIN = 8
const FOLLOW_SPRING = { stiffness: 300, damping: 20, mass: 0.5 }

type DiscoveryPanelProps = {
  update: DiscoveryUpdate
  x: MotionValue<number>
  y: MotionValue<number>
}

function Bar({ value, className }: { value: number; className: string }) {
  return (
    <div className="h-[6px] flex-1 overflow-hidden rounded-full bg-white/10">
      <div
        className={`h-full rounded-full transition-[width] duration-300 ${className}`}
        style={{ width: `${Math.round(Math.min(Math.max(value, 0), 1) * 100)}%` }}
      />
    </div>
  )
}

function formatProbability(value: number): string {
  return value.toFixed(2)
}

function Trail({ trail }: { trail: string[] }) {
  if (trail.length === 0) return null
  return <div className="truncate text-[11px] text-white/45">{trail.join(' › ')}</div>
}

function headline(update: DiscoveryUpdate): string {
  switch (update.status) {
    case 'found':
      return 'Found it'
    case 'ambiguous':
      return 'Two likely pages'
    case 'not-found':
      return `Couldn't find it in ${update.pagesVisited} pages`
    case 'failed':
      return 'Search failed'
    default:
      return `Searching for ${update.goal}`
  }
}

export function DiscoveryPanel({ update, x, y }: DiscoveryPanelProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const followX = useSpring(x, FOLLOW_SPRING)
  const followY = useSpring(y, FOLLOW_SPRING)
  const left = useMotionValue(x.get() + CURSOR_GAP)
  const top = useMotionValue(y.get() + CURSOR_GAP)
  const isExploring = update.status === 'exploring'

  useEffect(() => {
    function place() {
      const height = panelRef.current?.offsetHeight ?? 240
      const cursorX = followX.get()
      const cursorY = followY.get()
      const right = cursorX + CURSOR_GAP
      const below = cursorY + CURSOR_GAP
      const nextLeft =
        right + PANEL_WIDTH + EDGE_MARGIN > window.innerWidth
          ? cursorX - CURSOR_GAP - PANEL_WIDTH
          : right
      const nextTop =
        below + height + EDGE_MARGIN > window.innerHeight ? cursorY - CURSOR_GAP - height : below
      left.set(Math.max(EDGE_MARGIN, nextLeft))
      top.set(Math.max(EDGE_MARGIN, nextTop))
    }
    place()
    const stopX = followX.on('change', place)
    const stopY = followY.on('change', place)
    return () => {
      stopX()
      stopY()
    }
  }, [followX, followY, left, top])

  const focus = update.result ?? update.alternatives[0]

  return (
    <motion.div
      ref={panelRef}
      className="pointer-events-none fixed top-0 left-0 z-[2147483646] rounded-2xl border border-white/10 bg-[#161618]/95 p-3 font-sans text-[13px] text-white shadow-2xl backdrop-blur-md"
      style={{ x: left, y: top, width: PANEL_WIDTH }}
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.15 }}
    >
      <div className="flex items-center gap-2">
        <Compass className="size-3.5 shrink-0 text-white/55" strokeWidth={2} />
        <div className="min-w-0 flex-1 truncate font-medium">{headline(update)}</div>
        {!isExploring && (
          <span className="shrink-0 font-mono text-[11px] text-white/40">
            {update.result ? '↵ open · esc' : 'esc'}
          </span>
        )}
      </div>

      {isExploring ? (
        <div className="mt-1 flex items-center gap-2 text-white/75">
          <span className="text-white/40">•</span>
          <div className="min-w-0 flex-1">
            <div className="truncate">{update.currentTitle}</div>
            <Trail trail={update.trail} />
          </div>
        </div>
      ) : (
        focus && (
          <div className="mt-1 flex items-center gap-2 text-white/75">
            {update.status === 'found' ? (
              <span className="text-emerald-400">✓</span>
            ) : (
              <span className="text-white/40">•</span>
            )}
            <div className="min-w-0 flex-1">
              <div className="truncate">{shortTitle(focus.title)}</div>
              <Trail trail={focus.trail} />
            </div>
          </div>
        )
      )}

      <div className="my-2 h-px bg-white/10" />

      <div className="flex items-center justify-between font-mono text-[11px] text-white/55 tabular-nums">
        <span>
          step {update.step} · {update.linksDetected} detected
        </span>
        <span>
          {isExploring ? `${update.lastLatencyMs}ms` : `${(update.elapsedMs / 1000).toFixed(1)}s`} $
          {update.totalCostUsd.toFixed(4)}
        </span>
      </div>

      <div className="mt-2 flex items-center gap-2 font-mono text-[11px] text-white/60 tabular-nums">
        <span>found</span>
        <Bar value={update.isTarget} className="bg-emerald-400" />
        <span className="w-8 text-right">{formatProbability(update.isTarget)}</span>
        <span className="ml-1">none</span>
        <Bar value={update.noneProbability} className="bg-amber-400" />
        <span className="w-8 text-right">{formatProbability(update.noneProbability)}</span>
      </div>

      <div className="mt-2 flex flex-col gap-1.5">
        {update.choices.map((choice, index) => (
          <div key={`${choice.label}-${index}`} className="flex items-center gap-2">
            <span
              className={[
                'w-[118px] truncate',
                index === 0 ? 'font-semibold text-white' : 'text-white/70',
              ].join(' ')}
            >
              {choice.label}
            </span>
            <Bar
              value={choice.probability}
              className={index === 0 ? 'bg-[#4f8cff]' : 'bg-[#4f8cff]/60'}
            />
            <span
              className={[
                'w-8 text-right font-mono text-[11px] tabular-nums',
                index === 0 ? 'text-white' : 'text-white/50',
              ].join(' ')}
            >
              {formatProbability(choice.probability)}
            </span>
          </div>
        ))}
      </div>
    </motion.div>
  )
}
