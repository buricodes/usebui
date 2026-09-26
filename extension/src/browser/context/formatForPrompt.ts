import type { BrowserContext, ContextNode, MediaSurface } from '@/types/browserContext'

import { findDialogNode } from './domTree'

function describeNode(node: ContextNode): string {
  const parts = [node.role]
  if (node.name) parts.push(`"${node.name}"`)
  if (node.selected) parts.push('(currently selected)')
  if (node.current) parts.push('(current page)')
  if (node.expanded) parts.push('(expanded)')
  if (node.checked) parts.push('(checked)')
  if (node.disabled) parts.push('(disabled)')
  if (node.required) parts.push('(required)')
  if (node.placeholder) parts.push(`(placeholder: "${node.placeholder}")`)
  if (node.ref) parts.push(node.ref)
  return parts.join(' ')
}

function renderNode(node: ContextNode, depth: number, lines: string[]): void {
  const indent = '  '.repeat(depth)
  if (node.role !== 'root') lines.push(`${indent}${describeNode(node)}`)

  for (const child of node.children ?? []) {
    renderNode(child, node.role === 'root' ? depth : depth + 1, lines)
  }
}

function renderTree(tree: ContextNode): string {
  const lines: string[] = []
  renderNode(tree, 0, lines)
  return lines.length > 0 ? lines.join('\n') : '(nothing structural found on this page)'
}

function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

function describeMedia(media: MediaSurface[]): string {
  const parts = media.map((m) => {
    let part = `${m.kind}${m.label ? ` "${m.label}"` : ''} covering ${m.share}% of the viewport`
    if (m.paused !== undefined && m.time !== undefined) {
      part += `, ${m.paused ? 'paused' : 'playing'} at ${clock(m.time)}`
      if (m.duration !== undefined) part += ` of ${clock(m.duration)}`
    }
    return part
  })
  return `Visual media on screen (its contents are not in this snapshot): ${parts.join('; ')}`
}

export function formatBrowserContext(context: BrowserContext): string {
  const dialog = findDialogNode(context.tree)

  const lines = [
    `Page: "${context.title}" (${context.url})`,
    context.selection ? `Selected text: "${context.selection}"` : null,
    context.primaryContent ? `Primary content: "${context.primaryContent}"` : null,
    context.focusedElement
      ? `Currently focused: ${context.focusedElement.label ?? context.focusedElement.type}` +
        (context.focusedElement.value ? ` (current value: "${context.focusedElement.value}")` : '')
      : null,
    context.media ? describeMedia(context.media) : null,
    'Page structure (interactive elements carry a #ref you can use as the action target):',
    renderTree(context.tree),
  ]

  if (dialog) {
    lines.push(
      `A dialog titled "${dialog.name}" is currently open — it's the "dialog" node above. The ` +
        'rest of the page is not directly interactable while this dialog is open — prefer a ' +
        'target from inside the dialog instead.',
    )
  }

  return lines.filter((line): line is string => line !== null).join('\n')
}
