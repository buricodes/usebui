import type { ReactElement } from 'react'

import type { MemoryKind } from '@/types/api/models.generated'

import { Icon, INK } from '../kit'

const GLYPHS: Record<MemoryKind, ReactElement> = {
  about_me: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
    </>
  ),
  preference: <path d="M12 21s-7-4.5-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.5-9 9-9 9Z" />,
  contact: (
    <>
      <circle cx="9" cy="9" r="3.5" />
      <path d="M3 20c0-3 3-5 6-5s6 2 6 5M16 7h5M16 11h5" />
    </>
  ),
  item: (
    <>
      <path d="M3 12V4h8l10 10-8 8L3 12Z" />
      <circle cx="7.5" cy="8.5" r="1.5" />
    </>
  ),
  snippet: <path d="m8 7-5 5 5 5M16 7l5 5-5 5" />,
  link: (
    <path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1" />
  ),
  note: <path d="M5 3h10l4 4v14H5ZM9 12h6M9 16h6" />,
}

export function MemoryGlyph({ kind, tint }: { kind: MemoryKind; tint: string }) {
  return (
    <span
      className="grid h-6 w-6 flex-none place-items-center rounded-[7px]"
      style={{ background: tint, color: INK }}
    >
      <Icon size={13}>{GLYPHS[kind]}</Icon>
    </span>
  )
}
