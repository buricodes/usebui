import type { ReactNode } from 'react'

import { useClipboardNotice } from '@/hooks/useClipboardNotice'
import { buildArtifactDocument } from '@/lib/buildArtifactDocument'
import { pushDebugLogs } from '@/lib/debugLog'

import { extractInstructionText, titleFor } from './componentMeta'
import type { WorkspaceBlock } from './workspaceBlock'

function ActionIcon({ children }: { children: ReactNode }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  )
}

function downloadHtml(html: string, filename: string) {
  const blob = new Blob([html], { type: 'text/html' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

function extractWorkspaceText(blocks: WorkspaceBlock[]): string {
  return blocks
    .map((block) => {
      if (block.kind === 'text') return block.text
      const caption = block.instruction.caption
      const body = extractInstructionText(block.instruction)
      return caption ? `${caption}\n${body}` : body
    })
    .filter(Boolean)
    .join('\n\n')
}

function workspaceTitle(blocks: WorkspaceBlock[]): string {
  const first = blocks.find((block) => block.kind === 'component')
  if (!first || first.kind !== 'component') return 'Workspace'
  return titleFor(first.instruction.component)
}

type RevealActionsBarProps = {
  blocks: WorkspaceBlock[]
}

export function RevealActionsBar({ blocks }: RevealActionsBarProps) {
  const { notice, copyToClipboard } = useClipboardNotice()
  const copied = notice === 'Copied'

  function handleCopy() {
    copyToClipboard(extractWorkspaceText(blocks), 'Nothing to copy', 'Copied')
  }

  function handleDownload() {
    const fallbackTitle = workspaceTitle(blocks)
    const html = buildArtifactDocument({
      eyebrow: `Bui · ${fallbackTitle}`,
      markdown: extractWorkspaceText(blocks),
      fallbackTitle,
    })
    downloadHtml(html, `bui-workspace-${blocks[0]?.id ?? Date.now()}.html`)
  }

  function stub(label: string) {
    pushDebugLogs([`[tambo] "${label}" clicked — not wired to a real action yet`])
  }

  return (
    <div className="mt-6 flex-none border-t border-white/10 pt-2.5">
      <div className="flex items-center gap-1">
        <button
          type="button"
          title="Rewrite"
          aria-label="Rewrite"
          onClick={() => stub('Rewrite')}
          className="grid h-7 w-7 cursor-pointer place-items-center rounded-md border-none bg-transparent text-white/50 hover:bg-white/8 hover:text-white/90"
        >
          <ActionIcon>
            <path d="M12 20h9" />
            <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z" />
          </ActionIcon>
        </button>
        <button
          type="button"
          title="Regenerate"
          aria-label="Regenerate"
          onClick={() => stub('Regenerate')}
          className="grid h-7 w-7 cursor-pointer place-items-center rounded-md border-none bg-transparent text-white/50 hover:bg-white/8 hover:text-white/90"
        >
          <ActionIcon>
            <path d="M21 12a9 9 0 1 1-2.64-6.36" />
            <path d="M21 3v6h-6" />
          </ActionIcon>
        </button>
        <button
          type="button"
          title={copied ? 'Copied' : 'Copy'}
          aria-label="Copy"
          onClick={handleCopy}
          className="grid h-7 w-7 cursor-pointer place-items-center rounded-md border-none bg-transparent text-white/50 hover:bg-white/8 hover:text-white/90"
        >
          {copied ? (
            <ActionIcon>
              <path d="M20 6 9 17l-5-5" />
            </ActionIcon>
          ) : (
            <ActionIcon>
              <rect x="9" y="9" width="12" height="12" rx="2" />
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
            </ActionIcon>
          )}
        </button>
        <button
          type="button"
          title="Download"
          aria-label="Download"
          onClick={handleDownload}
          className="grid h-7 w-7 cursor-pointer place-items-center rounded-md border-none bg-transparent text-white/50 hover:bg-white/8 hover:text-white/90"
        >
          <ActionIcon>
            <path d="M12 3v12" />
            <path d="m7 11 5 5 5-5" />
            <path d="M5 21h14" />
          </ActionIcon>
        </button>
        <button
          type="button"
          title="Speak"
          aria-label="Speak"
          onClick={() => stub('Speak')}
          className="grid h-7 w-7 cursor-pointer place-items-center rounded-md border-none bg-transparent text-white/50 hover:bg-white/8 hover:text-white/90"
        >
          <ActionIcon>
            <path d="M11 5 6 9H2v6h4l5 4Z" />
            <path d="M15.5 8.5a5 5 0 0 1 0 7" />
            <path d="M18.5 5.5a9 9 0 0 1 0 13" />
          </ActionIcon>
        </button>
      </div>
    </div>
  )
}
