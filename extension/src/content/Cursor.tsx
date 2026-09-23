import { AnimatePresence, motion, useSpring } from 'motion/react'
import type { MotionValue } from 'motion/react'

const CURSOR_SPRING = { stiffness: 300, damping: 20, mass: 0.5 }
const PEN_SPRING = { stiffness: 1600, damping: 70, mass: 0.2 }
const SWAP_TRANSITION = { duration: 0.15 }

export type CursorMode =
  'pointer' | 'listening' | 'processing' | 'speaking' | 'drawing' | 'sleeping'

type CursorProps = {
  color: string
  x: MotionValue<number>
  y: MotionValue<number>
  visible: boolean
  pressed: boolean
  anticipating?: boolean
  mode: CursorMode
  hasAudioError?: boolean
}

function CursorGlyph({
  dimmed,
  glow = true,
  face = false,
}: {
  dimmed?: boolean
  glow?: boolean
  face?: boolean
}) {
  const gradientId = dimmed ? 'buiGrad' : 'buiGradAwake'
  return (
    <>
      {glow && (
        <div
          className={['bui-cursor-glow', dimmed && 'bui-cursor-glow--dimmed']
            .filter(Boolean)
            .join(' ')}
        />
      )}
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        className={[
          'bui-cursor-triangle',
          dimmed && 'bui-cursor-triangle--sleeping',
          !glow && 'bui-cursor-triangle--no-glow',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <defs>
          <linearGradient
            id={gradientId}
            x1="0"
            y1="0"
            x2="1"
            y2="1"
            gradientUnits="objectBoundingBox"
          >
            {dimmed ? (
              <>
                <stop offset="0" className="bui-cursor-grad-dimmed-1" />
                <stop offset=".5" className="bui-cursor-grad-dimmed-2" />
                <stop offset="1" className="bui-cursor-grad-dimmed-3" />
              </>
            ) : (
              <>
                <stop offset="0" className="bui-cursor-grad-awake-1" />
                <stop offset=".45" className="bui-cursor-grad-awake-2" />
                <stop offset="1" className="bui-cursor-grad-awake-3" />
              </>
            )}
          </linearGradient>
        </defs>
        <polygon
          points="12,4 20,19 4,19"
          fill={`url(#${gradientId})`}
          stroke={`url(#${gradientId})`}
          strokeWidth="3"
          strokeLinejoin="round"
        />
        {face && (
          <>
            <circle cx="9.3" cy="13.6" r="1" fill="var(--bui-ink)" />
            <circle cx="14.7" cy="13.6" r="1" fill="var(--bui-ink)" />
            <path
              d="M9.6 16.3 Q12 18 14.4 16.3"
              fill="none"
              stroke="var(--bui-ink)"
              strokeWidth="1.1"
              strokeLinecap="round"
            />
          </>
        )}
      </svg>
    </>
  )
}

function SpinnerBadge() {
  return (
    <div className="bui-cursor-badge">
      <div className="bui-cursor-badge-spinner">
        <svg viewBox="0 0 12 12" width="12" height="12">
          <circle
            className="bui-cursor-badge-spinner-ring"
            cx="6"
            cy="6"
            r="4.4"
            fill="none"
            stroke="var(--bui-primary)"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeDasharray="18 9"
          />
        </svg>
      </div>
    </div>
  )
}

const LISTEN_WAVES = [
  { d: 'M-15 -5 Q-19 0 -15 5', delay: '0s' },
  { d: 'M-15 -5 Q-19 0 -15 5', delay: '0.33s' },
  { d: 'M-15 -5 Q-19 0 -15 5', delay: '0.66s' },
]
const LISTEN_TICKS = [
  { d: 'M15 -9 L19 -12', delay: '0s' },
  { d: 'M18 -3 L23 -4', delay: '0.15s' },
  { d: 'M15 3 L19 6', delay: '0.3s' },
]

function ListeningBadge() {
  return (
    <svg
      viewBox="-32 -18 64 36"
      className="bui-cursor-listen-fx"
      xmlns="http://www.w3.org/2000/svg"
    >
      {LISTEN_WAVES.map(({ d, delay }, i) => (
        <path
          key={i}
          className="bui-cursor-listen-wave"
          d={d}
          fill="none"
          stroke="var(--bui-primary)"
          strokeWidth="2.2"
          strokeLinecap="round"
          style={{ animationDelay: delay, transformOrigin: '-15px 0px' }}
        />
      ))}
      {LISTEN_TICKS.map(({ d, delay }, i) => (
        <path
          key={i}
          className="bui-cursor-listen-tick"
          d={d}
          stroke="var(--bui-primary)"
          strokeWidth="2.2"
          strokeLinecap="round"
          style={{ animationDelay: delay }}
        />
      ))}
    </svg>
  )
}

function SpeakingBadge() {
  return (
    <div className="bui-cursor-badge">
      <div className="bui-cursor-badge-waveform">
        <span className="bui-cursor-badge-waveform-bar" />
        <span className="bui-cursor-badge-waveform-bar" />
        <span className="bui-cursor-badge-waveform-bar" />
      </div>
    </div>
  )
}

function PencilBadge() {
  return (
    <div className="bui-cursor-badge bui-cursor-badge--pencil">
      <svg viewBox="0 0 16 16" width="14" height="14" className="bui-cursor-badge-pencil">
        <path
          d="M3 13 L3.8 10.2 L10.9 3.1 Q11.6 2.4 12.3 3.1 L12.9 3.7 Q13.6 4.4 12.9 5.1 L5.8 12.2 Z"
          fill="var(--bui-primary)"
        />
        <path d="M3 13 L3.8 10.2 L5.8 12.2 Z" fill="var(--bui-ink-on)" />
      </svg>
      <svg viewBox="0 0 20 6" width="20" height="6" className="bui-cursor-badge-scribble">
        <path
          d="M1 4 Q4 1 7 4 T13 4 T19 3"
          fill="none"
          stroke="var(--bui-primary)"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </svg>
    </div>
  )
}

export function Cursor({
  color,
  x,
  y,
  visible,
  pressed,
  anticipating,
  mode,
  hasAudioError,
}: CursorProps) {
  const cursorX = useSpring(x, CURSOR_SPRING)
  const cursorY = useSpring(y, CURSOR_SPRING)
  const penX = useSpring(x, PEN_SPRING)
  const penY = useSpring(y, PEN_SPRING)
  const isPen = mode === 'drawing'

  return (
    <motion.div
      className={['bui-cursor', hasAudioError && 'bui-cursor--audio-error']
        .filter(Boolean)
        .join(' ')}
      style={{ x: isPen ? penX : cursorX, y: isPen ? penY : cursorY }}
      animate={{ opacity: visible ? 1 : 0 }}
      transition={SWAP_TRANSITION}
    >
      <AnimatePresence mode="wait">
        {mode === 'listening' ? (
          <motion.div
            key="listening"
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.5 }}
            transition={SWAP_TRANSITION}
          >
            <CursorGlyph face />
            <ListeningBadge />
          </motion.div>
        ) : mode === 'processing' ? (
          <motion.div
            key="processing"
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.5 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
          >
            <CursorGlyph glow={false} />
            <SpinnerBadge />
          </motion.div>
        ) : mode === 'speaking' ? (
          <motion.div
            key="speaking"
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.5 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
          >
            <CursorGlyph />
            <SpeakingBadge />
          </motion.div>
        ) : mode === 'drawing' ? (
          <motion.div
            key="drawing"
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.5 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
          >
            <CursorGlyph />
            <PencilBadge />
          </motion.div>
        ) : mode === 'sleeping' ? (
          <motion.div
            key="sleeping"
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.5 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
          >
            <CursorGlyph dimmed />
            <div className="bui-cursor-sleep-zs">
              <span className="bui-cursor-sleep-z">z</span>
              <span className="bui-cursor-sleep-z">z</span>
              <span className="bui-cursor-sleep-z">z</span>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="pointer"
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: 1, scale: pressed ? 0.7 : 1 }}
            exit={{ opacity: 0, scale: 0.5 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
          >
            <CursorGlyph />
            {anticipating && (
              <div className="bui-cursor-anticipate" style={{ borderColor: color }} />
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}
