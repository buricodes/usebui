import type { TamboRenderInstruction } from './buildComponentContent'

export type ComponentWidth = 'small' | 'medium' | 'full'

type ComponentMeta = {
  width: ComponentWidth
  title: string
  extractText: (data: Record<string, unknown>) => string
}

function extractSummaryCard(data: Record<string, unknown>): string {
  const paragraphs = Array.isArray(data.paragraphs) ? (data.paragraphs as string[]) : []
  const points = Array.isArray(data.points)
    ? (data.points as { label: string; description: string }[])
    : []
  const note = typeof data.note === 'string' ? data.note : undefined
  const suggestedActions = Array.isArray(data.suggestedActions)
    ? (data.suggestedActions as string[])
    : []

  const sections = [paragraphs.join('\n\n')]

  if (points.length > 0) {
    sections.push(points.map((point) => `- **${point.label}**: ${point.description}`).join('\n'))
  }
  if (note) sections.push(note)
  if (suggestedActions.length > 0) {
    sections.push(
      `Suggested next steps:\n${suggestedActions.map((action) => `- ${action}`).join('\n')}`,
    )
  }

  return sections.filter(Boolean).join('\n\n')
}

function extractMetricCard(data: Record<string, unknown>): string {
  const stat = (data.stat ?? {}) as Record<string, unknown>
  const caption = Array.isArray(stat.caption) ? (stat.caption as string[]) : []
  const breakdown = Array.isArray(stat.breakdown)
    ? (stat.breakdown as { label: string; value: string }[])
    : []

  const lines = [
    `${stat.label ?? ''}: ${stat.value ?? ''}${stat.unit ?? ''} (${stat.badge ?? ''})`,
    ...caption,
  ]
  if (breakdown.length > 0) {
    lines.push('', ...breakdown.map((item) => `- ${item.label}: ${item.value}`))
  }
  if (typeof stat.note === 'string') lines.push('', stat.note)

  return lines.filter(Boolean).join('\n')
}

function extractTimeSeriesCard(data: Record<string, unknown>): string {
  const title = typeof data.title === 'string' ? data.title : ''
  const bars = Array.isArray(data.bars) ? (data.bars as number[]) : []
  const timeLabels = Array.isArray(data.timeLabels) ? (data.timeLabels as string[]) : []
  const lines = timeLabels.map((label, index) => `${label}: ${bars[index] ?? ''}`)
  return [title, ...lines].filter(Boolean).join('\n')
}

function extractProgressStepsCard(data: Record<string, unknown>): string {
  const steps = Array.isArray(data.steps)
    ? (data.steps as { name: string; meta: string; status: string }[])
    : []
  const title = typeof data.title === 'string' ? data.title : ''
  const lines = steps.map((step) => `- [${step.status}] ${step.name} — ${step.meta}`)
  return [title, ...lines].filter(Boolean).join('\n')
}

function extractPageLocationsCard(data: Record<string, unknown>): string {
  const targets = Array.isArray(data.targets)
    ? (data.targets as { step: string; name: string; where: string }[])
    : []
  const quickActions = Array.isArray(data.quickActions) ? (data.quickActions as string[]) : []
  const title = typeof data.title === 'string' ? data.title : ''
  const note = typeof data.note === 'string' ? data.note : ''

  const lines = [
    [title, note].filter(Boolean).join(' — '),
    ...targets.map((target) => `${target.step}. ${target.name} (${target.where})`),
  ]
  if (quickActions.length > 0) {
    lines.push('', 'Quick actions:', ...quickActions.map((action) => `- ${action}`))
  }
  return lines.filter(Boolean).join('\n')
}

function extractTipCallout(data: Record<string, unknown>): string {
  return typeof data.text === 'string' ? data.text : ''
}

const COMPONENT_META: Record<string, ComponentMeta> = {
  SummaryCard: { width: 'full', title: 'Summary', extractText: extractSummaryCard },
  MetricCard: { width: 'small', title: 'Stat', extractText: extractMetricCard },
  TimeSeriesCard: { width: 'medium', title: 'Trend', extractText: extractTimeSeriesCard },
  ProgressStepsCard: {
    width: 'medium',
    title: 'Working On It',
    extractText: extractProgressStepsCard,
  },
  PageLocationsCard: {
    width: 'medium',
    title: 'Show Me On The Page',
    extractText: extractPageLocationsCard,
  },
  TipCallout: { width: 'small', title: 'Tip', extractText: extractTipCallout },
}

export function widthFor(component: string): ComponentWidth {
  return COMPONENT_META[component]?.width ?? 'full'
}

export function titleFor(component: string): string {
  return COMPONENT_META[component]?.title ?? component
}

export function extractInstructionText(instruction: TamboRenderInstruction): string {
  const data =
    typeof instruction.data === 'object' && instruction.data !== null
      ? (instruction.data as Record<string, unknown>)
      : {}

  const extractor = COMPONENT_META[instruction.component]?.extractText
  if (extractor) return extractor(data)

  return JSON.stringify(instruction.data, null, 2)
}
