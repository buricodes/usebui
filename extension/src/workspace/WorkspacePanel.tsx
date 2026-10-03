import { useState } from 'react'
import { TamboProvider } from '@tambo-ai/react'

import { PanelSidebar } from '@/workspace/cards/PanelSidebar'
import { MinimizedPanelPill } from '@/workspace/cards/MinimizedPanelPill'
import { mockOverlayData } from '@/workspace/cards/mockup/mockData'
import { PanelWindowControls } from '@/workspace/cards/PanelWindowControls'
import { BUI_SANS_FONT } from '@/lib/buiFonts'
import { TAMBO_API_KEY } from '@/lib/env'

import { CardActionsBar } from './CardActionsBar'
import { tamboComponents } from './registry'
import { WorkspaceFlow } from './WorkspaceFlow'
import type { WorkspaceBlock } from './workspaceBlock'

type WorkspacePanelProps = {
  blocks: WorkspaceBlock[]
  onDismiss: () => void
}

export function WorkspacePanel({ blocks, onDismiss }: WorkspacePanelProps) {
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
              <PanelWindowControls onClose={onDismiss} onMinimize={() => setMinimized(true)} />
              <div className="flex min-h-0 flex-1">
                <PanelSidebar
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
                      <CardActionsBar blocks={blocks} />
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {minimized && <MinimizedPanelPill onRestore={() => setMinimized(false)} />}
      </div>
    </TamboProvider>
  )
}
