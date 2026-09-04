import { useState } from 'react'

import { TamboProvider } from '@tambo-ai/react'

import { LeftSidebar } from '@/components/overlay/LeftSidebar'
import { MinimizedCarry } from '@/components/overlay/MinimizedCarry'
import { mockOverlayData } from '@/components/overlay/mockData'
import { OverlayWindowHeader } from '@/components/overlay/OverlayWindowHeader'
import { BUI_SANS_FONT } from '@/lib/buiFonts'
import { TAMBO_API_KEY } from '@/lib/env'

import { RevealActionsBar } from './RevealActionsBar'
import { tamboComponents } from './registry'
import { WorkspaceFlow } from './WorkspaceFlow'
import type { WorkspaceBlock } from './workspaceBlock'

type TamboRevealPanelProps = {
  blocks: WorkspaceBlock[]
  onDismiss: () => void
}

export function TamboRevealPanel({ blocks, onDismiss }: TamboRevealPanelProps) {
  const [minimized, setMinimized] = useState(false)

  return (
    <TamboProvider apiKey={TAMBO_API_KEY} userKey="bui-content-script" components={tamboComponents}>
      <div
        className={`fixed inset-0 z-[2147483000] overflow-hidden ${minimized ? 'pointer-events-none' : ''}`}
        style={{ fontFamily: BUI_SANS_FONT }}
      >
        <div
          className="absolute inset-0 bg-black/46 transition-opacity duration-500 ease-out"
          style={{ opacity: minimized ? 0 : 1 }}
        />

        <div className="bui-overlay-in absolute top-1/2 left-1/2 flex h-[80vh] w-[80vw] max-w-[1200px]">
          <div
            className="flex min-w-0 flex-1 origin-bottom-right transition-all duration-500 ease-out"
            style={
              minimized
                ? { transform: 'translate(38%,42%) scale(.06)', opacity: 0 }
                : { transform: 'none', opacity: 1 }
            }
          >
            <div className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-[28px] border border-white/16 bg-[#121415] text-white shadow-[0_40px_100px_rgba(0,0,0,.55)]">
              <OverlayWindowHeader onClose={onDismiss} onMinimize={() => setMinimized(true)} />
              <div className="flex min-h-0 flex-1">
                <LeftSidebar
                  identity={mockOverlayData.identity}
                  sources={mockOverlayData.sources}
                  savedDocs={mockOverlayData.savedDocs}
                  skills={mockOverlayData.skills}
                  tip={mockOverlayData.tip}
                />
                <div className="flex min-w-0 flex-1 flex-col overflow-auto p-8">
                  {blocks.length === 0 ? (
                    <div className="bui-blink flex-1 text-[13px] leading-none font-normal text-white/45">
                      Getting that ready…
                    </div>
                  ) : (
                    <>
                      <WorkspaceFlow blocks={blocks} threadId="bui-reveal" />
                      <RevealActionsBar blocks={blocks} />
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {minimized && <MinimizedCarry onRestore={() => setMinimized(false)} />}
      </div>
    </TamboProvider>
  )
}
