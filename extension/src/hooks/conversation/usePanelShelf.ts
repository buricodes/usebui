import { useRef } from 'react'

import type { KeptPanel } from '@/types/api/models.generated'
import type { PanelTarget } from '@/workspace/panelShelf'

import { loadPanelShelf, showPanelPart } from './panelShow'
import type { ShowPanelDeps } from './panelShow'

export function usePanelShelf(deps: ShowPanelDeps) {
  const targetsRef = useRef<Record<string, PanelTarget>>({})
  return {
    load: async (): Promise<KeptPanel[]> => {
      const shelf = await loadPanelShelf()
      targetsRef.current = shelf.targets
      return shelf.panels
    },
    show: (ref: string) => void showPanelPart(ref, targetsRef.current, deps),
    target: (ref: string | undefined): PanelTarget | undefined =>
      ref ? targetsRef.current[ref] : undefined,
  }
}
