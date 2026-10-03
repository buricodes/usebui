export type SourcePanelItem = {
  name: string
  count: string
  dotColor: string
  active: boolean
}

export type SavedDocItem = {
  name: string
  meta: string
  tint: string
}

export type SkillItem = {
  name: string
  enabled: boolean
}

export type StatBreakdownItem = {
  label: string
  value: string
}

export type MetricCardData = {
  id: string
  label: string
  accentColor: string
  badge: string
  value: string
  unit: string
  progressPercent: number
  caption: string[]
  breakdown: StatBreakdownItem[]
  breakdownLayout: 'grouped' | 'stacked'
  sparkline?: number[]
  note?: string
}

export type TrendRange = 'Day' | 'Week' | 'Month'

export type WorkStepStatus = 'done' | 'active' | 'pending'

export type WorkStep = {
  name: string
  meta: string
  status: WorkStepStatus
}

export type PageTarget = {
  step: string
  name: string
  where: string
  tint: string
}

export type InfoChipItem = {
  label: string
  sublabel?: string
  background: string
  outline?: boolean
}

export type TranscriptSpeaker = 'assistant' | 'user'

export type TranscriptEntry = {
  who: string
  initial: string
  time: string
  text: string
  action: string
  speaker: TranscriptSpeaker
  accentColor: string
}

export type OverlayIdentity = {
  initial: string
  name: string
  context: string
}

export type SummaryPoint = {
  label: string
  labelColor: string
  description: string
}

export type OverlayFooterInfo = {
  fileName: string
  meta: string
  hint: string
}

export type OverlayData = {
  identity: OverlayIdentity
  statusHeadline: string
  sources: SourcePanelItem[]
  savedDocs: SavedDocItem[]
  skills: SkillItem[]
  tip: string
  stats: MetricCardData[]
  trendRanges: TrendRange[]
  trendBars: number[]
  trendTimeLabels: string[]
  infoChips: InfoChipItem[]
  workSteps: WorkStep[]
  targets: PageTarget[]
  quickActions: string[]
  transcript: TranscriptEntry[]
  prompts: string[]
  footer: OverlayFooterInfo
}
