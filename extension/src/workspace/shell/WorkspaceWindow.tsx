import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'

import { BUI_SANS_FONT } from '@/lib/buiFonts'

import { DockIcon } from './DockIcon'

type WorkspaceWindowProps = {
  busy: boolean
  raised: number
  children: (minimize: () => void) => ReactNode
}

export function WorkspaceWindow({ busy, raised, children }: WorkspaceWindowProps) {
  const [minimized, setMinimized] = useState(false)
  const [seenRaise, setSeenRaise] = useState(raised)
  const [windowElement, setWindowElement] = useState<HTMLDivElement | null>(null)
  if (raised !== seenRaise) {
    setSeenRaise(raised)
    setMinimized(false)
  }
  useEffect(() => {
    if (!minimized) windowElement?.focus()
  }, [minimized, windowElement])
  const minimize = () => setMinimized(true)
  return (
    <div
      className={`fixed inset-0 z-[2147483000] overflow-hidden ${minimized ? 'pointer-events-none' : ''}`}
      style={{ fontFamily: BUI_SANS_FONT }}
      role="dialog"
      aria-modal={!minimized}
      aria-label="Bui"
    >
      {!minimized && <div className="absolute inset-0 bg-black/46" />}
      <div
        className={`bui-overlay-in absolute top-1/2 left-1/2 flex h-[80vh] w-[80vw] max-w-[1400px] ${minimized ? 'invisible' : ''}`}
      >
        <div
          ref={setWindowElement}
          tabIndex={-1}
          inert={minimized}
          onKeyDown={(event) => event.key === 'Escape' && minimize()}
          className="flex min-w-0 flex-1 outline-none"
        >
          <div className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-[28px] border border-white/16 bg-[#121415] text-white shadow-[0_40px_100px_rgba(0,0,0,.55)]">
            {children(minimize)}
          </div>
        </div>
      </div>
      {minimized && <DockIcon busy={busy} onRestore={() => setMinimized(false)} />}
    </div>
  )
}
