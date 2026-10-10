import { createContext, useContext } from 'react'

import type { PanelCitation } from '@/types/api/models.generated'
import type { Citations } from '@/workspace/panelRun'

export const CitationsContext = createContext<Citations>({})

export function useCitations(ids: string[]): PanelCitation[] {
  const citations = useContext(CitationsContext)
  return ids.flatMap((id) => {
    const citation = citations[id]
    return citation ? [citation] : []
  })
}
