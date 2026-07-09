import { motion, useSpring, useTransform } from 'motion/react'
import type { MotionValue } from 'motion/react'

const CURSOR_OFFSET_X = 20
const CURSOR_OFFSET_Y = 20

const CURSOR_SPRING = { stiffness: 300, damping: 20, mass: 0.5 }

type CursorProps = {
  color: string
  x: MotionValue<number>
  y: MotionValue<number>
  visible: boolean
}

export function Cursor({ color, x, y, visible }: CursorProps) {
  const targetX = useTransform(x, (value) => value + CURSOR_OFFSET_X)
  const targetY = useTransform(y, (value) => value + CURSOR_OFFSET_Y)
  const cursorX = useSpring(targetX, CURSOR_SPRING)
  const cursorY = useSpring(targetY, CURSOR_SPRING)

  return (
    <motion.div
      className="bui-cursor"
      style={{ x: cursorX, y: cursorY }}
      animate={{ opacity: visible ? 1 : 0 }}
      transition={{ duration: 0.15 }}
    >
      <div className="bui-cursor-glow" style={{ background: color }} />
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
  )
}
