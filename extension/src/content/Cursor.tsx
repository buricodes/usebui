import { motion, useSpring } from 'motion/react'
import type { MotionValue } from 'motion/react'

const CURSOR_SPRING = { stiffness: 300, damping: 20, mass: 0.5 }

type CursorProps = {
  color: string
  x: MotionValue<number>
  y: MotionValue<number>
  visible: boolean
  pressed: boolean
}

export function Cursor({ color, x, y, visible, pressed }: CursorProps) {
  const cursorX = useSpring(x, CURSOR_SPRING)
  const cursorY = useSpring(y, CURSOR_SPRING)

  return (
    <motion.div
      className="bui-cursor"
      style={{ x: cursorX, y: cursorY }}
      animate={{ opacity: visible ? 1 : 0 }}
      transition={{ duration: 0.15 }}
    >
      <div className="bui-cursor-glow" style={{ background: color }} />
      <motion.div
        animate={{ scale: pressed ? 0.7 : 1 }}
        transition={{ duration: 0.15, ease: 'easeOut' }}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          className="bui-cursor-triangle"
        >
          <polygon
            points="12,4 20,19 4,19"
            fill={color}
            stroke={color}
            strokeWidth="3"
            strokeLinejoin="round"
          />
        </svg>
      </motion.div>
    </motion.div>
  )
}
