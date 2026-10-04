import { flattenTree } from '@/browser/context/domTree'
import type { JourneyPage } from '@/services/journey/protocol'
import type { ContextNode } from '@/types/browserContext'

const MIN_REPEAT_NODES = 8
const PREVIEW_NAMES = 3

type Seen = Map<string, string>

function withoutCurrentMark(key: string, value: unknown) {
  return key === 'current' ? undefined : value
}

function signatureOf(node: ContextNode): string | null {
  return node.children && flattenTree(node).length >= MIN_REPEAT_NODES
    ? JSON.stringify(node, withoutCurrentMark)
    : null
}

function remember(node: ContextNode, where: string, seen: Seen) {
  const signature = signatureOf(node)
  if (signature && !seen.has(signature)) seen.set(signature, where)
  for (const child of node.children ?? []) remember(child, where, seen)
}

function describe(node: ContextNode): string {
  if (node.name) return `${node.role} "${node.name}"`
  const nodes = flattenTree(node)
  const names = nodes
    .slice(1)
    .flatMap((child) => (child.name ? [`"${child.name}"`] : []))
    .slice(0, PREVIEW_NAMES)
  return `${node.role} of ${nodes.length - 1} items (${names.join(', ')}, ...)`
}

function collapseRepeats(node: ContextNode, seen: Seen): ContextNode {
  const signature = signatureOf(node)
  const where = signature && seen.get(signature)
  if (where) return { role: 'statictext', name: `(same ${describe(node)} as ${where})` }
  if (!node.children) return node
  return { ...node, children: node.children.map((child) => collapseRepeats(child, seen)) }
}

export function collapseRepeatedBlocks(
  pages: JourneyPage[],
  currentContent: ContextNode | undefined,
): JourneyPage[] {
  const seen: Seen = new Map()
  if (currentContent) remember(currentContent, 'on the current page', seen)
  return pages.map((page, index) => {
    if (!page.content) return page
    const content = collapseRepeats(page.content, seen)
    remember(page.content, `on page ${index + 1}`, seen)
    return { ...page, content }
  })
}
