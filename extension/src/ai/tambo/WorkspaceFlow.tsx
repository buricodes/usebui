import { widthFor } from './componentMeta'
import { TamboRenderedContent } from './TamboRenderedContent'
import type { WorkspaceBlock } from './workspaceBlock'

const WIDTH_CLASS = {
  small: 'flex-[1_1_31%] min-w-[180px]',
  medium: 'flex-[1_1_48%] min-w-[260px]',
  full: 'flex-[1_1_100%]',
}

type WorkspaceFlowProps = {
  blocks: WorkspaceBlock[]
  threadId: string
}

export function WorkspaceFlow({ blocks, threadId }: WorkspaceFlowProps) {
  return (
    <div className="flex flex-wrap content-start gap-4">
      {blocks.map((block, index) =>
        block.kind === 'text' ? (
          <p
            key={block.id}
            className={`m-0 w-full text-[13px] leading-[1.5] font-normal text-pretty text-white/88 ${
              index > 0 ? 'border-t border-white/10 pt-4' : ''
            }`}
          >
            {block.text}
          </p>
        ) : (
          <div
            key={block.id}
            className={`flex flex-col ${WIDTH_CLASS[widthFor(block.instruction.component)]}`}
          >
            {block.instruction.caption && (
              <span className="mb-1.5 block text-[11px] leading-none font-medium tracking-[.04em] text-white/45 uppercase">
                {block.instruction.caption}
              </span>
            )}
            <TamboRenderedContent instruction={block.instruction} threadId={threadId} />
          </div>
        ),
      )}
    </div>
  )
}
