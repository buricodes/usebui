import type { Info, Provider } from './apperr.generated'

export interface ActRequest {
  context: BrowserContext
  sessionId: string
  transcript?: string
  goal?: string
  steer?: string
  round: number
  done?: string[]
  lastResult?: string
  screenshot?: string
  shotWidth?: number
  shotHeight?: number
  recentTurns?: ConversationTurn[]
  tabs?: ActTab[]
  gestures?: Gesture[]
  activity?: SpokenActivity
  device?: Device
  streamAudio?: boolean
}
export interface SpokenActivity {
  pageChanges?: PageChange[]
  journey?: JourneyPage[]
}
export interface ActStep {
  index: number
  kind: ActKind
  text?: string
  ref?: string
  value?: string
  key?: string
  url?: string
  dy?: number
  x?: number
  y?: number
  toRef?: string
  toX?: number
  toY?: number
  count?: number
  right?: boolean
  tabId?: number
}
export interface ActTab {
  id: number
  title: string
  url: string
  active?: boolean
}
export interface ActAudio {
  index: number
  b64: string
  format?: AudioFormat
  sampleRate?: number
  part?: number
  last?: boolean
}
export interface ActEnd {
  next: boolean
  goal?: string
  summary?: string
  steps: number
  firstTokenMs: number
  totalMs: number
}
export interface ActError {
  stage: ErrorStage
  message: string
}

export interface AgentStartRequest {
  task: string
  label: string
  page?: string
  depth?: AgentDepth
}
export interface AgentTellRequest {
  text: string
}
export interface AgentPlanStep {
  step: string
  status: AgentStepStatus
}
export interface AgentQuestion {
  text: string
  choices?: string[]
}
export interface AgentJob {
  id: string
  label: string
  task: string
  depth: AgentDepth
  status: AgentStatus
  plan: AgentPlanStep[]
  question?: AgentQuestion
  result?: string
  error?: string
  createdAt: unknown
  updatedAt: unknown
}
export interface AgentJobList {
  jobs: AgentJob[]
}
export interface AgentEvent {
  seq: number
  kind: AgentEventKind
  text?: string
  plan?: AgentPlanStep[]
  question?: AgentQuestion
  status?: AgentStatus
  call?: AgentCall
  images?: AgentImage[]
}
export interface AgentImage {
  src: string
  title: string
  url: string
}
export interface AgentCall {
  id: string
  op: AgentBrowserOp
  args: { [key: string]: unknown }
}
export interface AgentCallResult {
  callId: string
  text: string
  context?: BrowserContext
  image?: string
}

export interface AnnotationBox {
  x: number
  y: number
  w: number
  h: number
}
export interface AnnotationTarget {
  box: AnnotationBox
}
export interface AnnotationPoint {
  x: number
  y: number
}
export interface Annotation {
  id: string
  type: AnnotationPrimitive
  target: AnnotationTarget
  points?: AnnotationPoint[]
  dashed?: boolean
  arrow?: boolean
  space?: AnnotationSpace
  confidence?: AnnotationConfidence
  role?: AnnotationRole
  fill?: boolean
  tone?: number
  text?: string
  emphasis: AnnotationEmphasis
  cue: number
}
export interface AnnotateStep {
  index: number
  text: string
  annotations: Annotation[]
  keep?: boolean
}
export interface AnnotateStepEvent extends AnnotateStep {
  mime?: string
  b64?: string
}
export interface AnnotateDoneEvent {
  steps: number
}
export interface AnnotatePayload {
  question: string
  imageWidth: number
  imageHeight: number
  context?: BrowserContext
}

export interface ContextNode {
  role: string
  name?: string
  ref?: string
  placeholder?: string
  value?: string
  required?: boolean
  selected?: boolean
  current?: boolean
  checked?: boolean
  pressed?: boolean
  expanded?: boolean
  disabled?: boolean
  modal?: boolean
  children?: ContextNode[]
}
export interface FocusedElementInfo {
  type: string
  label?: string
  placeholder?: string
  value?: string
}
export interface ViewportInfo {
  scrollY: number
  width: number
  height: number
}
export interface BrowserContext {
  url: string
  title: string
  viewport: ViewportInfo
  selection?: string
  primaryContent?: string
  focusedElement?: FocusedElementInfo
  media?: MediaSurface[]
  tree: ContextNode
  timestamp: number
}
export interface MediaSurface {
  kind: MediaKind
  share: number
  label?: string
  paused?: boolean
  time?: number
  duration?: number
}
export interface ConversationTurn {
  user: string
  bui: string
  page: string
  did?: string[]
}

export const GestureKindPoint = 'point'
export const GestureKindRegion = 'region'
export const GestureKindLine = 'line'
export type GestureKind =
  typeof GestureKindPoint | typeof GestureKindRegion | typeof GestureKindLine
export const GestureSurfaceDOM = 'dom'
export const GestureSurfaceVideo = 'video'
export const GestureSurfaceCanvas = 'canvas'
export const GestureSurfaceImage = 'image'
export const GestureSurfaceEmbed = 'embed'
export const GestureSurfaceMixed = 'mixed'
export type GestureSurface =
  | typeof GestureSurfaceDOM
  | typeof GestureSurfaceVideo
  | typeof GestureSurfaceCanvas
  | typeof GestureSurfaceImage
  | typeof GestureSurfaceEmbed
  | typeof GestureSurfaceMixed
export const ErrorStageLLM = 'llm'
export const ErrorStageTTS = 'tts'
export type ErrorStage = typeof ErrorStageLLM | typeof ErrorStageTTS
export type TurnEventName = string
export const TurnEventNameError: TurnEventName = 'error'
export const ActEventNameStep = 'act.step'
export const ActEventNameAudio = 'act.audio'
export const ActEventNameError = 'act.error'
export const ActEventNameEnd = 'act.end'
export type ActEventName =
  | typeof ActEventNameStep
  | typeof ActEventNameAudio
  | typeof ActEventNameError
  | typeof ActEventNameEnd
export type AudioFormat = string
export const AudioFormatPCM16: AudioFormat = 'pcm16'
export const ActKindSay = 'say'
export const ActKindPoint = 'point'
export const ActKindClick = 'click'
export const ActKindFill = 'fill'
export const ActKindPress = 'press'
export const ActKindScroll = 'scroll'
export const ActKindOpen = 'open'
export const ActKindWait = 'wait'
export const ActKindDrag = 'drag'
export const ActKindHover = 'hover'
export const ActKindType = 'type'
export const ActKindPaste = 'paste'
export const ActKindBack = 'back'
export const ActKindForward = 'forward'
export const ActKindTarget = 'target'
export const ActKindNewTab = 'newtab'
export const ActKindSwitchTab = 'switchtab'
export const ActKindCloseTab = 'closetab'
export const ActKindHelper = 'helper'
export const ActKindTell = 'tell'
export const ActKindStopHelper = 'stophelper'
export const ActKindHandOff = 'handoff'
export const ActKindDraw = 'draw'
export const ActKindNext = 'next'
export const ActKindDone = 'done'
export type ActKind =
  | typeof ActKindSay
  | typeof ActKindPoint
  | typeof ActKindClick
  | typeof ActKindFill
  | typeof ActKindPress
  | typeof ActKindScroll
  | typeof ActKindOpen
  | typeof ActKindWait
  | typeof ActKindDrag
  | typeof ActKindHover
  | typeof ActKindType
  | typeof ActKindPaste
  | typeof ActKindBack
  | typeof ActKindForward
  | typeof ActKindTarget
  | typeof ActKindNewTab
  | typeof ActKindSwitchTab
  | typeof ActKindCloseTab
  | typeof ActKindHelper
  | typeof ActKindTell
  | typeof ActKindStopHelper
  | typeof ActKindHandOff
  | typeof ActKindDraw
  | typeof ActKindNext
  | typeof ActKindDone
export const ActShapeUnderline = 'underline'
export const ActShapeHighlight = 'highlight'
export const ActShapeBox = 'box'
export const ActShapeArrow = 'arrow'
export const ActShapeNote = 'note'
export type ActShape =
  | typeof ActShapeUnderline
  | typeof ActShapeHighlight
  | typeof ActShapeBox
  | typeof ActShapeArrow
  | typeof ActShapeNote
export const PanelEventNameStart = 'start'
export const PanelEventNameActivity = 'activity'
export const PanelEventNameWeb = 'web'
export const PanelEventNameRead = 'read'
export const PanelEventNameDelta = 'delta'
export const PanelEventNamePart = 'part'
export const PanelEventNameDone = 'done'
export const PanelEventNameError = 'error'
export type PanelEventName =
  | typeof PanelEventNameStart
  | typeof PanelEventNameActivity
  | typeof PanelEventNameWeb
  | typeof PanelEventNameRead
  | typeof PanelEventNameDelta
  | typeof PanelEventNamePart
  | typeof PanelEventNameDone
  | typeof PanelEventNameError
export const AnnotateEventNameStep = 'step'
export const AnnotateEventNameDone = 'done'
export const AnnotateEventNameError = 'error'
export type AnnotateEventName =
  typeof AnnotateEventNameStep | typeof AnnotateEventNameDone | typeof AnnotateEventNameError
export const AnnotationPrimitiveBox = 'box'
export const AnnotationPrimitiveHighlight = 'highlight'
export const AnnotationPrimitiveUnderline = 'underline'
export const AnnotationPrimitiveArrow = 'arrow'
export const AnnotationPrimitiveCircle = 'circle'
export const AnnotationPrimitiveLabel = 'label'
export const AnnotationPrimitiveStrike = 'strike'
export const AnnotationPrimitiveBracket = 'bracket'
export const AnnotationPrimitiveLine = 'line'
export const AnnotationPrimitiveCurve = 'curve'
export const AnnotationPrimitiveMarker = 'marker'
export const AnnotationPrimitiveText = 'text'
export type AnnotationPrimitive =
  | typeof AnnotationPrimitiveBox
  | typeof AnnotationPrimitiveHighlight
  | typeof AnnotationPrimitiveUnderline
  | typeof AnnotationPrimitiveArrow
  | typeof AnnotationPrimitiveCircle
  | typeof AnnotationPrimitiveLabel
  | typeof AnnotationPrimitiveStrike
  | typeof AnnotationPrimitiveBracket
  | typeof AnnotationPrimitiveLine
  | typeof AnnotationPrimitiveCurve
  | typeof AnnotationPrimitiveMarker
  | typeof AnnotationPrimitiveText
export const AnnotationEmphasisPrimary = 'primary'
export const AnnotationEmphasisSecondary = 'secondary'
export const AnnotationEmphasisMuted = 'muted'
export type AnnotationEmphasis =
  | typeof AnnotationEmphasisPrimary
  | typeof AnnotationEmphasisSecondary
  | typeof AnnotationEmphasisMuted
export const AnnotationSpaceFrame = 'frame'
export const AnnotationSpaceRelation = 'relation'
export const AnnotationSpaceFreehand = 'freehand'
export const AnnotationSpaceSketch = 'sketch'
export type AnnotationSpace =
  | typeof AnnotationSpaceFrame
  | typeof AnnotationSpaceRelation
  | typeof AnnotationSpaceFreehand
  | typeof AnnotationSpaceSketch
export const AnnotationConfidenceHigh = 'high'
export const AnnotationConfidenceMedium = 'medium'
export const AnnotationConfidenceLow = 'low'
export type AnnotationConfidence =
  | typeof AnnotationConfidenceHigh
  | typeof AnnotationConfidenceMedium
  | typeof AnnotationConfidenceLow
export type AnnotationRole = string
export const AnnotationRoleConstruction: AnnotationRole = 'construction'
export const MediaKindVideo = 'video'
export const MediaKindCanvas = 'canvas'
export const MediaKindImage = 'image'
export const MediaKindEmbed = 'embed'
export type MediaKind =
  typeof MediaKindVideo | typeof MediaKindCanvas | typeof MediaKindImage | typeof MediaKindEmbed
export const PanelPartKindHeading = 'heading'
export const PanelPartKindParagraph = 'paragraph'
export const PanelPartKindList = 'list'
export const PanelPartKindPoints = 'points'
export const PanelPartKindItems = 'items'
export const PanelPartKindGallery = 'gallery'
export const PanelPartKindTable = 'table'
export const PanelPartKindChart = 'chart'
export const PanelPartKindMetric = 'metric'
export const PanelPartKindSteps = 'steps'
export const PanelPartKindCallout = 'callout'
export const PanelPartKindChoices = 'choices'
export const PanelPartKindSuggestions = 'suggestions'
export type PanelPartKind =
  | typeof PanelPartKindHeading
  | typeof PanelPartKindParagraph
  | typeof PanelPartKindList
  | typeof PanelPartKindPoints
  | typeof PanelPartKindItems
  | typeof PanelPartKindGallery
  | typeof PanelPartKindTable
  | typeof PanelPartKindChart
  | typeof PanelPartKindMetric
  | typeof PanelPartKindSteps
  | typeof PanelPartKindCallout
  | typeof PanelPartKindChoices
  | typeof PanelPartKindSuggestions
export const ChartKindBar = 'bar'
export const ChartKindLine = 'line'
export type ChartKind = typeof ChartKindBar | typeof ChartKindLine
export const CalloutToneTip = 'tip'
export const CalloutToneNote = 'note'
export const CalloutToneWarning = 'warning'
export type CalloutTone = typeof CalloutToneTip | typeof CalloutToneNote | typeof CalloutToneWarning
export const StepStatusDone = 'done'
export const StepStatusActive = 'active'
export const StepStatusPending = 'pending'
export type StepStatus = typeof StepStatusDone | typeof StepStatusActive | typeof StepStatusPending
export const TableFilterOpEquals = 'equals'
export const TableFilterOpContains = 'contains'
export const TableFilterOpAbove = 'above'
export const TableFilterOpBelow = 'below'
export type TableFilterOp =
  | typeof TableFilterOpEquals
  | typeof TableFilterOpContains
  | typeof TableFilterOpAbove
  | typeof TableFilterOpBelow
export const MemoryKindAboutMe = 'about_me'
export const MemoryKindPreference = 'preference'
export const MemoryKindContact = 'contact'
export const MemoryKindItem = 'item'
export const MemoryKindSnippet = 'snippet'
export const MemoryKindLink = 'link'
export const MemoryKindNote = 'note'
export type MemoryKind =
  | typeof MemoryKindAboutMe
  | typeof MemoryKindPreference
  | typeof MemoryKindContact
  | typeof MemoryKindItem
  | typeof MemoryKindSnippet
  | typeof MemoryKindLink
  | typeof MemoryKindNote
export const PlanNameFree = 'free'
export const PlanNamePlus = 'plus'
export const PlanNamePro = 'pro'
export type PlanName = typeof PlanNameFree | typeof PlanNamePlus | typeof PlanNamePro
export const DeviceMac = 'mac'
export const DeviceWindows = 'windows'
export const DeviceLinux = 'linux'
export const DeviceChromeOS = 'chromeos'
export type Device =
  typeof DeviceMac | typeof DeviceWindows | typeof DeviceLinux | typeof DeviceChromeOS
export const AgentStatusRunning = 'running'
export const AgentStatusWaiting = 'waiting'
export const AgentStatusDone = 'done'
export const AgentStatusFailed = 'failed'
export const AgentStatusCancelled = 'cancelled'
export type AgentStatus =
  | typeof AgentStatusRunning
  | typeof AgentStatusWaiting
  | typeof AgentStatusDone
  | typeof AgentStatusFailed
  | typeof AgentStatusCancelled
export const AgentDepthQuick = 'quick'
export const AgentDepthCompare = 'compare'
export const AgentDepthDeep = 'deep'
export type AgentDepth = typeof AgentDepthQuick | typeof AgentDepthCompare | typeof AgentDepthDeep
export const AgentStepStatusPending = 'pending'
export const AgentStepStatusInProgress = 'in_progress'
export const AgentStepStatusCompleted = 'completed'
export type AgentStepStatus =
  typeof AgentStepStatusPending | typeof AgentStepStatusInProgress | typeof AgentStepStatusCompleted
export const AgentEventKindPlan = 'plan'
export const AgentEventKindProgress = 'progress'
export const AgentEventKindQuestion = 'question'
export const AgentEventKindAnswer = 'answer'
export const AgentEventKindStatus = 'status'
export const AgentEventKindError = 'error'
export const AgentEventKindBrowser = 'browser'
export type AgentEventKind =
  | typeof AgentEventKindPlan
  | typeof AgentEventKindProgress
  | typeof AgentEventKindQuestion
  | typeof AgentEventKindAnswer
  | typeof AgentEventKindStatus
  | typeof AgentEventKindError
  | typeof AgentEventKindBrowser
export type AgentEventName = string
export const AgentEventNameEvent: AgentEventName = 'agent.event'
export const AgentBrowserOpOpen = 'open'
export const AgentBrowserOpTabs = 'tabs'
export const AgentBrowserOpSnapshot = 'snapshot'
export const AgentBrowserOpClick = 'click'
export const AgentBrowserOpFill = 'fill'
export const AgentBrowserOpPress = 'press'
export const AgentBrowserOpType = 'type'
export const AgentBrowserOpPaste = 'paste'
export const AgentBrowserOpScroll = 'scroll'
export const AgentBrowserOpBack = 'back'
export const AgentBrowserOpBatch = 'batch'
export const AgentBrowserOpWaitFor = 'wait_for'
export const AgentBrowserOpScreenshot = 'screenshot'
export const AgentBrowserOpKeep = 'keep'
export const AgentBrowserOpClose = 'close'
export type AgentBrowserOp =
  | typeof AgentBrowserOpOpen
  | typeof AgentBrowserOpTabs
  | typeof AgentBrowserOpSnapshot
  | typeof AgentBrowserOpClick
  | typeof AgentBrowserOpFill
  | typeof AgentBrowserOpPress
  | typeof AgentBrowserOpType
  | typeof AgentBrowserOpPaste
  | typeof AgentBrowserOpScroll
  | typeof AgentBrowserOpBack
  | typeof AgentBrowserOpBatch
  | typeof AgentBrowserOpWaitFor
  | typeof AgentBrowserOpScreenshot
  | typeof AgentBrowserOpKeep
  | typeof AgentBrowserOpClose

export interface GestureRect {
  left: number
  top: number
  width: number
  height: number
}
export interface GestureStyle {
  color: string
  backgroundColor: string
  fontSize: string
  display: string
  visibility: string
}
export interface GestureCandidate {
  score: number
  tag: string
  role?: string
  text?: string
  value?: string
  url?: string
  rect: GestureRect
  style: GestureStyle
}
export interface Gesture {
  kind: GestureKind
  surface: GestureSurface
  circledText?: string
  videoTime?: number
  candidates: GestureCandidate[]
  closeUp?: string
  overview?: string
}

export interface Memory {
  id: number
  kind: MemoryKind
  personal: boolean
  title: string
  content: string
  data?: { [key: string]: string }
  keywords?: string[]
  sourceUrl?: string
  sourceTitle?: string
  createdAt: unknown
  updatedAt: unknown
}
export interface MemoryList {
  memories: Memory[]
}
export interface MemoryDraft {
  kind: MemoryKind
  personal: boolean
  title: string
  content: string
  data?: { [key: string]: string }
  keywords?: string[]
}
export interface MemorySource {
  url?: string
  title?: string
}

export interface PageSection {
  heading?: string
  text: string
}
export interface PageTable {
  caption?: string
  columns: string[]
  rows: string[][]
  total: number
}
export interface PageImage {
  src: string
  alt?: string
  near?: string
  link?: string
  width: number
  height: number
}
export interface PageLink {
  text: string
  href: string
}
export interface PageRead {
  url: string
  title: string
  site?: string
  icon?: string
  sections: PageSection[]
  tables: PageTable[]
  images: PageImage[]
  links?: PageLink[]
  truncated?: boolean
}

export interface PanelPayload {
  goal: string
  page: PageRead
  historySummary?: string
  recentTurns?: ConversationTurn[]
  journey?: JourneyPage[]
  linked?: ResearchedPage[]
  previous?: string
}
export interface PanelCitation {
  id: string
  title: string
  url: string
  site: string
  icon?: string
}
export interface PanelPartEvent {
  index: number
  part: unknown
  citations?: PanelCitation[]
}
export interface PanelStartEvent {
  index: number
  kind: PanelPartKind
}
export interface PanelActivityEvent {
  text: string
}
export interface PanelReadEvent {
  pages: PanelCitation[]
}
export interface PanelWebEvent {
  pages: PanelCitation[]
}
export interface PanelDoneEvent {
  parts: number
  dropped: number
}
export interface HeadingPart {
  kind: typeof PanelPartKindHeading
  text: string
}
export interface ParagraphPart {
  kind: typeof PanelPartKindParagraph
  text: string
  lead?: boolean
}
export interface ListPart {
  kind: typeof PanelPartKindList
  items: string[]
  ordered?: boolean
}
export interface PanelPoint {
  label: string
  text: string
}
export interface PointsPart {
  kind: typeof PanelPartKindPoints
  items: PanelPoint[]
}
export interface PanelItem {
  title: string
  text?: string
  image?: string
  chip?: string
  facts?: MetricFigure[]
  url?: string
}
export interface ItemsPart {
  kind: typeof PanelPartKindItems
  items: PanelItem[]
}
export interface PanelImage {
  src: string
  caption?: string
  url?: string
}
export interface GalleryPart {
  kind: typeof PanelPartKindGallery
  images: PanelImage[]
}
export interface TableFilter {
  column: string
  op: TableFilterOp
  value: string
}
export interface TableQuery {
  table: string
  columns?: string[]
  where?: TableFilter[]
  sortBy?: string
  descending?: boolean
  limit?: number
}
export interface TablePart {
  kind: typeof PanelPartKindTable
  caption?: string
  columns: string[]
  rows: string[][]
}
export interface ChartSeries {
  name: string
  values: number[]
}
export interface ChartPart {
  kind: typeof PanelPartKindChart
  chart: ChartKind
  title: string
  labels: string[]
  series: ChartSeries[]
  unit?: string
  xAxis?: string
  yAxis?: string
}
export interface MetricFigure {
  label: string
  value: string
}
export interface MetricPart {
  kind: typeof PanelPartKindMetric
  label: string
  value: string
  unit?: string
  badge?: string
  progressPercent?: number
  caption?: string[]
  breakdown?: MetricFigure[]
  sparkline?: number[]
  note?: string
}
export interface PanelStep {
  name: string
  status: StepStatus
  note?: string
}
export interface StepsPart {
  kind: typeof PanelPartKindSteps
  title?: string
  items: PanelStep[]
}
export interface CalloutPart {
  kind: typeof PanelPartKindCallout
  tone: CalloutTone
  text: string
}
export interface ChoicesPart {
  kind: typeof PanelPartKindChoices
  question: string
  options: string[]
  multiple?: boolean
}
export interface SuggestionsPart {
  kind: typeof PanelPartKindSuggestions
  items: string[]
}

export interface PlanStatus {
  plan: PlanName
  questions: number
  questionsLeft: number
  todayLeft?: number
  fullQualityLeft?: number
  resetsAt: string
}

export interface SpeechRequest {
  text: string
  stream?: boolean
}

export interface TraceRequest {
  taskId: string
  event: string
  text: string
}

export interface RealtimeTokenResponse {
  token: string
  provider: Provider
}
export interface TranscribeRequest {
  audio: string
  contentType: string
}
export interface TranscribeResponse {
  transcript: string
}

export interface ErrorEvent extends Info {
  stage: ErrorStage
  message: string
}
export interface PageChange {
  atMs: number
  line: string
  content?: ContextNode
}
export interface JourneyPage {
  atMs: number
  title: string
  address: string
  passedThrough?: boolean
  content?: ContextNode
  changes?: PageChange[]
}
export interface ResearchedPage {
  url: string
  title: string
  text: string
}
