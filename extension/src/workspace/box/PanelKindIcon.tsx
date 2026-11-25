import type { PanelPart } from '../parts/panelPart'
import { Icon } from '../kit'
import { KIND_PATHS, panelKindOf } from './panelKind'

export function PanelKindIcon({ parts }: { parts: PanelPart[] }) {
  return (
    <Icon size={18}>
      <path d={KIND_PATHS[panelKindOf(parts)]} />
    </Icon>
  )
}
