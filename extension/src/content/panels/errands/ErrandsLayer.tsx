import { useTaskCards } from '@/hooks/conversation/useTaskCards'

import { CursorGlance } from './CursorGlance'
import { ErrandPills } from './ErrandPills'

export function ErrandsLayer({ onOpen }: { onOpen: () => void }) {
  const cards = useTaskCards()
  return (
    <>
      <ErrandPills cards={cards} onOpen={onOpen} />
      <CursorGlance cards={cards} />
    </>
  )
}
