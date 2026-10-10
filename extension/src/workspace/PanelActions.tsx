import type { ReactNode } from 'react'

import { useClipboardNotice } from '@/hooks/useClipboardNotice'
import { buildArtifactDocument } from '@/lib/buildArtifactDocument'

import type { PanelView } from './panelRun'
import { downloadFile, fileStem } from './downloadFile'
import { Button, Icon, Text } from './kit'
import { panelMarkdown, partsToSpeech } from './panelText'
import { SourcesChip } from './parts/cite/SourcesChip'

type ActionButtonProps = {
  label: string
  onClick: () => void
  disabled?: boolean
  children: ReactNode
}

function ActionButton({ label, onClick, disabled, children }: ActionButtonProps) {
  return (
    <Button variant="icon" title={label} aria-label={label} onClick={onClick} disabled={disabled}>
      <Icon>{children}</Icon>
    </Button>
  )
}

type PanelActionsProps = {
  view: PanelView
  onSpeak: (text: string) => void
  onRegenerate: () => void
}

export function PanelActions({ view, onSpeak, onRegenerate }: PanelActionsProps) {
  const { notice, copyToClipboard } = useClipboardNotice()
  const building = view.status === 'building'

  function download() {
    const html = buildArtifactDocument({
      eyebrow: `Bui · ${view.source.title}`,
      markdown: panelMarkdown(view.parts, view.citations, view.web),
      fallbackTitle: view.goal,
    })
    downloadFile(html, 'text/html', `bui-${fileStem(view.goal, 'panel')}.html`)
  }

  return (
    <div
      data-panel-footer
      className="mx-auto mt-6 flex w-full max-w-[820px] flex-none items-center gap-1 border-t border-white/10 pt-2.5"
    >
      <ActionButton label="Regenerate" onClick={onRegenerate} disabled={building || !view.request}>
        <path d="M21 12a9 9 0 1 1-2.64-6.36" />
        <path d="M21 3v6h-6" />
      </ActionButton>
      <ActionButton
        label={notice === 'Copied' ? 'Copied' : 'Copy'}
        onClick={() =>
          copyToClipboard(
            panelMarkdown(view.parts, view.citations, view.web),
            'Nothing to copy',
            'Copied',
          )
        }
      >
        {notice === 'Copied' ? (
          <path d="M20 6 9 17l-5-5" />
        ) : (
          <>
            <rect x="9" y="9" width="12" height="12" rx="2" />
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
          </>
        )}
      </ActionButton>
      <ActionButton label="Download" onClick={download} disabled={building}>
        <path d="M12 3v12" />
        <path d="m7 11 5 5 5-5" />
        <path d="M5 21h14" />
      </ActionButton>
      <ActionButton
        label="Speak"
        onClick={() => onSpeak(partsToSpeech(view.parts))}
        disabled={building}
      >
        <path d="M11 5 6 9H2v6h4l5 4Z" />
        <path d="M15.5 8.5a5 5 0 0 1 0 7" />
        <path d="M18.5 5.5a9 9 0 0 1 0 13" />
      </ActionButton>
      {view.web.length > 0 && (
        <span className="ml-auto flex items-center gap-1.5">
          <Text variant="meta" tone="muted">
            Searched the web
          </Text>
          <SourcesChip citations={view.web} above />
        </span>
      )}
    </div>
  )
}
