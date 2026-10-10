import type { ReactElement } from 'react'

import { Icon, INK } from '../kit'
import type { PanelGlyphKind } from './sidebarData'

const GLYPHS: Record<PanelGlyphKind, ReactElement> = {
  table: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M3 10h18M9 4v16" />
    </>
  ),
  chart: <path d="M5 20v-7M12 20V5M19 20v-11M3 20h18" />,
  items: (
    <>
      <path d="M9 6h12M9 12h12M9 18h12" />
      <rect x="3" y="4" width="3.5" height="3.5" rx="1" />
      <rect x="3" y="10.25" width="3.5" height="3.5" rx="1" />
      <rect x="3" y="16.5" width="3.5" height="3.5" rx="1" />
    </>
  ),
  gallery: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <circle cx="9" cy="10" r="2" />
      <path d="m21 16-5-5-9 9" />
    </>
  ),
  metric: <path d="m3 17 6-6 4 4 8-8M15 7h6v6" />,
  text: <path d="M4 6h16M4 12h16M4 18h10" />,
}

export function PanelGlyph({ kind, tint }: { kind: PanelGlyphKind; tint: string }) {
  return (
    <span
      className="grid h-6 w-6 flex-none place-items-center rounded-[7px]"
      style={{ background: tint, color: INK }}
    >
      <Icon size={14}>{GLYPHS[kind]}</Icon>
    </span>
  )
}
