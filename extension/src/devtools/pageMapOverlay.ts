import {
  buildContextSnapshot,
  FIELD_ROLES,
  flattenTree,
  hitArea,
  isUnnamed,
  TEXT_ROLE,
} from '@/browser/context/domTree'
import type { ContextSnapshot } from '@/browser/context/domTree'
import { markAsBuiUi } from '@/browser/dom'
import { PAGE_MAP_OVERLAY_ID } from '@/const/dom'
import { truncate } from '@/lib/text'
import { wait } from '@/lib/timing'
import type { ContextNode } from '@/types/browserContext'

import { runDetailedPageAudit } from './pageAudit'
import type { PageAudit } from './pageAudit'
import { capturePage, suggestCaptureName } from './pageCapture'

const REBUILD_MS = 1000
const MAX_LABEL_CHARS = 48
const ITEM_ROLES = new Set(['checkbox', 'radio', 'option'])

type Box = { element: HTMLElement; node: ContextNode; trimmed: boolean }
type AuditBox = { element: HTMLElement; colour: string; label: string }

const MISSING_COLOUR = '#ff9f0a'
const TEXT_COLOUR = '#5ac8fa'
const CAPTURE_COUNTDOWN_S = 3
const BEHIND_COLOUR = '#ff2d95'

let root: HTMLDivElement | null = null
let boxes: Box[] = []
let boxLayer: HTMLDivElement | null = null
let legend: HTMLDivElement | null = null
let summary: HTMLDivElement | null = null
let auditLine: HTMLDivElement | null = null
let auditBoxes: AuditBox[] = []
let textBoxes: AuditBox[] = []
let rebuildTimer: ReturnType<typeof setInterval> | null = null
let frame: number | null = null
let latest: { sent: ContextSnapshot; full: ContextSnapshot } | null = null

function colourFor(box: Box): string {
  if (box.trimmed) return '#8a8a8a'
  if (isUnnamed(box.node)) return '#ff3b30'
  const { role } = box.node
  if (FIELD_ROLES.has(role)) return '#2f7bff'
  if (ITEM_ROLES.has(role)) return '#a15cff'
  if (role === 'row') return '#9a9a9a'
  return '#1fb86a'
}

function labelFor(node: ContextNode): string {
  const parts = [node.ref ?? '', node.role]
  if (node.name) parts.push(`"${node.name}"`)
  if (node.value) parts.push(`= "${node.value}"`)
  return parts.join(' ')
}

function refEntries(snapshot: ContextSnapshot) {
  const byRef = new Map<string, { node: ContextNode; element: HTMLElement }>()
  for (const node of flattenTree(snapshot.tree)) {
    const element = snapshot.elements.get(node)
    if (node.ref && element) byRef.set(node.ref, { node, element })
  }
  return byRef
}

function textBoxesOf(snapshot: ContextSnapshot): AuditBox[] {
  return flattenTree(snapshot.tree).flatMap((node) => {
    const element = snapshot.elements.get(node)
    return node.role === TEXT_ROLE && element
      ? [{ element, colour: TEXT_COLOUR, label: node.name ?? '' }]
      : []
  })
}

function rebuild() {
  const sent = buildContextSnapshot()
  const full = buildContextSnapshot({ capLeaves: false })
  latest = { sent, full }
  const sentRefs = refEntries(sent)
  const fullRefs = refEntries(full)

  textBoxes = textBoxesOf(sent)
  boxes = []
  for (const [ref, entry] of fullRefs) {
    boxes.push({ ...entry, trimmed: !sentRefs.has(ref) })
  }
  draw()

  const sentBoxes = boxes.filter((box) => !box.trimmed && isUnnamed(box.node))
  const unnamed = sentBoxes.filter((box) => FIELD_ROLES.has(box.node.role)).length
  const unnamedControls = sentBoxes.length - unnamed
  const trimmed = boxes.filter((box) => box.trimmed).length
  if (summary) {
    summary.textContent = `Page map · sent ${sentRefs.size} · not sent (covered or over the cap) ${trimmed} · unnamed fields ${unnamed} · unnamed controls ${unnamedControls} · Ctrl+Shift to close`
  }
}

function percent(score: number): string {
  return `${Math.round(score * 100)}%`
}

function describeAudit(audit: PageAudit): string {
  const { scores } = audit
  return [
    `clickable in map ${percent(scores.clickableCoverage)} (${audit.missingClickables.length} missing, orange)`,
    `reachable ${percent(scores.reachable)} (${audit.coveredRefs.length} behind something, pink)`,
    `fields named ${percent(scores.fieldsNamed)}`,
    `values shown ${percent(scores.fieldValuesShown)}`,
    `text reaching Jev ${percent(scores.textCoverage)}`,
  ].join(' · ')
}

function runAudit() {
  rebuild()
  const { audit, missingElements, coveredElements } = runDetailedPageAudit(
    latest?.sent,
    latest?.full,
  )
  auditBoxes = [
    ...missingElements.map((element, index) => {
      const item = audit.missingClickables[index]
      return {
        element,
        colour: MISSING_COLOUR,
        label: `not in map: ${item?.tag ?? ''} ${item?.hint ?? item?.text ?? ''}`.trim(),
      }
    }),
    ...coveredElements.map((element, index) => ({
      element,
      colour: BEHIND_COLOUR,
      label: `behind ${audit.coveredRefs[index]?.coveredBy.tag ?? 'something'}: ${audit.coveredRefs[index]?.label ?? ''}`,
    })),
  ]
  if (auditLine) auditLine.textContent = describeAudit(audit)
  console.log('[bui] page audit', audit)
  draw()
}

async function savePage() {
  const name = window.prompt('Name this page for the corpus', suggestCaptureName())
  if (!name || !root) return
  for (let left = CAPTURE_COUNTDOWN_S; left > 0; left--) {
    if (auditLine) {
      auditLine.textContent = `saving in ${left}… put the page in the state you want (hover, open menus)`
    }
    await wait(1000)
  }
  if (!root) return
  root.style.display = 'none'
  const result = await capturePage(name).finally(() => {
    if (root) root.style.display = ''
  })
  if (auditLine) {
    auditLine.textContent = result.ok ? `saved to ${result.folder}` : `save failed: ${result.error}`
  }
}

function button(label: string, onClick: () => void): HTMLButtonElement {
  const element = document.createElement('button')
  element.textContent = label
  element.addEventListener('click', onClick)
  Object.assign(element.style, {
    marginLeft: '8px',
    font: 'inherit',
    color: '#fff',
    background: '#3a3a3e',
    border: '0',
    borderRadius: '6px',
    padding: '2px 8px',
    cursor: 'pointer',
    pointerEvents: 'auto',
  })
  return element
}

function draw() {
  if (!boxLayer) return
  const fragment = document.createDocumentFragment()
  const all = [
    ...boxes.map((box) => ({
      element: box.element,
      colour: colourFor(box),
      label: labelFor(box.node),
      dashed: box.trimmed,
    })),
    ...textBoxes.map((box) => ({ ...box, dashed: true })),
    ...auditBoxes.map((box) => ({ ...box, dashed: box.colour === MISSING_COLOUR })),
  ]
  for (const box of all) {
    const rect = hitArea(box.element)?.getBoundingClientRect()
    if (!rect) continue
    if (rect.bottom < 0 || rect.top > window.innerHeight) continue
    const colour = box.colour
    const outline = document.createElement('div')
    Object.assign(outline.style, {
      position: 'fixed',
      left: `${rect.left}px`,
      top: `${rect.top}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
      border: `${box.dashed ? 2 : 1.5}px ${box.dashed ? 'dashed' : 'solid'} ${colour}`,
      borderRadius: '3px',
      boxSizing: 'border-box',
    })
    const tag = document.createElement('div')
    tag.textContent = truncate(box.label, MAX_LABEL_CHARS)
    Object.assign(tag.style, {
      position: 'absolute',
      left: '-1px',
      top: rect.top > 14 ? '-14px' : '100%',
      maxWidth: '320px',
      overflow: 'hidden',
      whiteSpace: 'nowrap',
      textOverflow: 'ellipsis',
      font: '10px/13px ui-monospace, monospace',
      color: '#fff',
      background: colour,
      padding: '0 3px',
      borderRadius: '2px',
      opacity: box.dashed && colour !== MISSING_COLOUR ? '0.7' : '0.92',
    })
    outline.appendChild(tag)
    fragment.appendChild(outline)
  }
  boxLayer.replaceChildren(fragment)
}

function scheduleDraw() {
  if (frame !== null) return
  frame = requestAnimationFrame(() => {
    frame = null
    draw()
  })
}

export function startPageMapOverlay() {
  if (root) return
  root = document.createElement('div')
  root.id = PAGE_MAP_OVERLAY_ID
  markAsBuiUi(root)
  Object.assign(root.style, {
    position: 'fixed',
    inset: '0',
    pointerEvents: 'none',
    zIndex: '2147483645',
  })
  boxLayer = document.createElement('div')
  legend = document.createElement('div')
  Object.assign(legend.style, {
    position: 'fixed',
    left: '12px',
    bottom: '12px',
    font: '12px/16px ui-monospace, monospace',
    color: '#fff',
    background: 'rgba(22, 22, 24, 0.92)',
    padding: '6px 10px',
    borderRadius: '8px',
  })
  summary = document.createElement('div')
  const controls = document.createElement('div')
  auditLine = document.createElement('div')
  auditLine.textContent = 'Audit checks what the map misses. Save page stores it for the corpus.'
  Object.assign(auditLine.style, { opacity: '0.8' })
  controls.append(
    button('Audit', runAudit),
    button('Save page', () => void savePage()),
  )
  Object.assign(controls.style, { display: 'inline-block' })
  const firstLine = document.createElement('div')
  Object.assign(firstLine.style, { display: 'flex', alignItems: 'center' })
  firstLine.append(summary, controls)
  legend.append(firstLine, auditLine)
  root.append(boxLayer, legend)
  document.documentElement.appendChild(root)

  rebuild()
  rebuildTimer = setInterval(rebuild, REBUILD_MS)
  window.addEventListener('scroll', scheduleDraw, { capture: true, passive: true })
  window.addEventListener('resize', scheduleDraw)
}

export function stopPageMapOverlay() {
  if (rebuildTimer) clearInterval(rebuildTimer)
  rebuildTimer = null
  if (frame !== null) cancelAnimationFrame(frame)
  frame = null
  window.removeEventListener('scroll', scheduleDraw, { capture: true })
  window.removeEventListener('resize', scheduleDraw)
  root?.remove()
  root = null
  boxLayer = null
  legend = null
  summary = null
  auditLine = null
  boxes = []
  auditBoxes = []
  textBoxes = []
  latest = null
}
