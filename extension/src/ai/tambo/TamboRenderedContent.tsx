import { memo } from 'react'

import { ComponentRenderer } from '@tambo-ai/react'

import { buildTamboComponentContent } from './buildComponentContent'
import type { TamboRenderInstruction } from './buildComponentContent'

type TamboRenderedContentProps = {
  instruction: TamboRenderInstruction
  threadId: string
}

export const TamboRenderedContent = memo(function TamboRenderedContent({
  instruction,
  threadId,
}: TamboRenderedContentProps) {
  const result = buildTamboComponentContent(instruction)

  if (!result.ok) {
    return (
      <div
        style={{
          padding: 12,
          borderRadius: 8,
          border: '1px solid #c0392b',
          background: 'rgba(192,57,43,.12)',
          color: '#ff8a80',
          font: '12px/1.4 system-ui, sans-serif',
        }}
      >
        Couldn't show this: {result.reason}
      </div>
    )
  }

  return (
    <ComponentRenderer
      content={result.content}
      threadId={threadId}
      messageId={instruction.id}
      fallback={<div>Unknown component: {instruction.component}</div>}
    />
  )
})
