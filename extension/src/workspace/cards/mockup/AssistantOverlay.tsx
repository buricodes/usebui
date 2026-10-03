import { useState } from 'react'

import type { OverlayData, PageTarget } from '@/types/workspace'
import { PanelSidebar } from '@/workspace/cards/PanelSidebar'
import { MinimizedPanelPill } from '@/workspace/cards/MinimizedPanelPill'
import { PanelWindowControls } from '@/workspace/cards/PanelWindowControls'

import { MainColumn } from './MainColumn'
import { mockOverlayData } from './mockData'
import { OverlayFooterBar } from './OverlayFooterBar'
import { RightSidebar } from './RightSidebar'

type AssistantOverlayProps = {
  data?: OverlayData
  onClose?: () => void
  onPointTarget?: (target: PageTarget) => void
}

export function AssistantOverlay({
  data = mockOverlayData,
  onClose,
  onPointTarget,
}: AssistantOverlayProps) {
  const [minimized, setMinimized] = useState(false)

  return (
    <div
      className={`fixed inset-0 z-[2147483000] overflow-hidden font-[Roboto,system-ui,sans-serif] ${minimized ? 'pointer-events-none' : ''}`}
    >
      <div
        className="absolute inset-0 bg-black/46 transition-opacity duration-500 ease-out"
        style={{ opacity: minimized ? 0 : 1 }}
      />

      <div className="bui-overlay-in absolute top-1/2 left-1/2 flex h-[94%] w-[1220px] max-w-[92%]">
        <div
          className="flex min-w-0 flex-1 origin-bottom-right transition-all duration-500 ease-out"
          style={
            minimized
              ? { transform: 'translate(38%,42%) scale(.06)', opacity: 0 }
              : { transform: 'none', opacity: 1 }
          }
        >
          <div className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-[28px] border border-white/16 bg-[rgba(20,22,23,.66)] text-white shadow-[0_40px_100px_rgba(0,0,0,.55)] backdrop-blur-[42px]">
            <PanelWindowControls
              onClose={() => {
                onClose?.()
                setMinimized(true)
              }}
              onMinimize={() => setMinimized(true)}
            />

            <div className="flex min-h-0 flex-1">
              <PanelSidebar
                identity={data.identity}
                sources={data.sources}
                savedDocs={data.savedDocs}
                skills={data.skills}
                tip={data.tip}
              />
              <MainColumn
                statusHeadline={data.statusHeadline}
                stats={data.stats}
                trendRanges={data.trendRanges}
                trendBars={data.trendBars}
                trendTimeLabels={data.trendTimeLabels}
                infoChips={data.infoChips}
                workSteps={data.workSteps}
                targets={data.targets}
                quickActions={data.quickActions}
                onPointTarget={onPointTarget}
              />
              <RightSidebar transcript={data.transcript} prompts={data.prompts} />
            </div>

            <OverlayFooterBar footer={data.footer} />
          </div>
        </div>
      </div>

      {minimized && <MinimizedPanelPill onRestore={() => setMinimized(false)} />}
    </div>
  )
}
