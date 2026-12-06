import type { MotionValue } from 'motion/react'

import { useTaskCards } from '@/hooks/conversation/useTaskCards'

import { CursorGlance } from './CursorGlance'
import { ErrandPills } from './ErrandPills'

type ErrandsLayerProps = { x: MotionValue<number>; y: MotionValue<number> }

export function ErrandsLayer({ x, y }: ErrandsLayerProps) {
  const cards = useTaskCards()
  return (
    <>
      <ErrandPills cards={cards} />
      <CursorGlance cards={cards} x={x} y={y} />
    </>
  )
}
