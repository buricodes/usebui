import { AnimatePresence, motion, useSpring } from 'motion/react'
import type { MotionValue } from 'motion/react'

const CURSOR_SPRING = { stiffness: 300, damping: 20, mass: 0.5 }
const SWAP_TRANSITION = { duration: 0.15 }

export type CursorMode = 'pointer' | 'listening' | 'processing' | 'sleeping'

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

  return (
    <motion.div
      className={['bui-cursor', hasAudioError && 'bui-cursor--audio-error']
        .filter(Boolean)
        .join(' ')}
      style={{ x: cursorX, y: cursorY }}
      animate={{ opacity: visible ? 1 : 0 }}
      transition={SWAP_TRANSITION}
    >
      <AnimatePresence mode="wait">
        {mode === 'listening' ? (
          <motion.div
            key="listening"
            className="bui-waveform"
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.5 }}
            transition={SWAP_TRANSITION}
          >
            <span className="bui-waveform-bar" />
            <span className="bui-waveform-bar" />
            <span className="bui-waveform-bar" />
            <span className="bui-waveform-bar" />
          </motion.div>
        ) : mode === 'processing' ? (
          <motion.div
            key="processing"
            className="bui-loader"
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.5 }}
            transition={SWAP_TRANSITION}
          />
        ) : mode === 'sleeping' ? (
          <motion.div
            key="sleeping"
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.5 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
          >
            <div className="bui-cursor-glow" style={{ background: '#FF8038' }} />
            <div className="bui-cursor-sleep-zs">
              <span className="bui-cursor-sleep-z">z</span>
              <span className="bui-cursor-sleep-z">z</span>
              <span className="bui-cursor-sleep-z">z</span>
            </div>
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              className="bui-cursor-triangle bui-cursor-triangle--sleeping"
              style={{ filter: 'drop-shadow(0 1px 10px rgba(255,124,52,.6))' }}
            >
              <defs>
                <linearGradient
                  id="buiGrad"
                  x1="0"
                  y1="0"
                  x2="1"
                  y2="1"
                  gradientUnits="objectBoundingBox"
                >
                  <stop offset="0" stopColor="#FFE7CB" />
                  <stop offset=".5" stopColor="#FFB878" />
                  <stop offset="1" stopColor="#FF8038" />
                </linearGradient>
              </defs>
              <polygon
                points="12,4 20,19 4,19"
                fill="url(#buiGrad)"
                stroke="url(#buiGrad)"
                strokeWidth="3"
                strokeLinejoin="round"
              />
            </svg>
          </motion.div>
        ) : (
          <motion.div
            key="pointer"
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: 1, scale: pressed ? 0.7 : 1 }}
            exit={{ opacity: 0, scale: 0.5 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
          >
            <div className="bui-cursor-glow" style={{ background: '#FF5F1E' }} />
            {anticipating && (
              <div className="bui-cursor-anticipate" style={{ borderColor: color }} />
            )}
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              className="bui-cursor-triangle"
              style={{ filter: 'drop-shadow(0 1px 10px rgba(255,124,52,.6))' }}
            >
              <defs>
                <linearGradient
                  id="buiGradAwake"
                  x1="0"
                  y1="0"
                  x2="1"
                  y2="1"
                  gradientUnits="objectBoundingBox"
                >
                  <stop offset="0" stopColor="#FFF6EA" />
                  <stop offset=".45" stopColor="#FFA85F" />
                  <stop offset="1" stopColor="#FF5F1E" />
                </linearGradient>
              </defs>
              <polygon
                points="12,4 20,19 4,19"
                fill="url(#buiGradAwake)"
                stroke="url(#buiGradAwake)"
                strokeWidth="3"
                strokeLinejoin="round"
              />
            </svg>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}
