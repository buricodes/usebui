import type { Info } from './apperr.generated'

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
export interface ContextVerification {
  urlChanged: boolean
  titleChanged: boolean
  focusedElementChanged: boolean
  dialogsChanged: boolean
  contextChanged: boolean
  fieldValueConfirmed?: boolean
  targetFound?: boolean
  trustedInput?: TrustedInputResult
}
export interface ObservationEvent {
  type: ObservationEventType
  label?: string
}
export interface BuiActionInput {
  type: string
  target?: string
  value?: string
  query?: string
  text?: string
  key?: string
  to?: number
}
export interface LastInteraction {
  userRequest: string
  action?: BuiActionInput
  verification?: ContextVerification
  events?: ObservationEvent[]
  contextChanges?: string[]
  tripwires?: string[]
  expected?: string
  steps?: string[]
  outcome?: string
}
export interface ConversationTurn {
  user: string
  bui: string
  page: string
  did?: string[]
}
export interface PendingReply {
  unspokenText: string
  pageTitle: string
  offered?: boolean
}

export interface DecideRequest {
  context: BrowserContext
  userRequest: string
  userWords?: string
  lastInteraction?: LastInteraction
  focusRefs?: string[]
  selectedRefs?: string[]
  taskId?: string
  history?: string[]
  plan?: string[]
  memory?: string
  needsLook?: string
  recipes?: SiteRecipe[]
  laterSteps?: string[]
}
export interface SiteRecipe {
  task: string
  steps: string[]
}
export interface TraceRequest {
  taskId: string
  event: string
  text: string
}
export interface RankedChoice {
  id: string
  label: string
  probability: number
}
export interface DecideResult {
  isActionable: number
  action: DecideAction
  key?: PressKey
  target?: string
  confidence: number
  goalProbability: number
  stuckProbability: number
  actionProbabilities?: { [key: string]: number }
  targetConfidence: number
  targetRanking?: RankedChoice[]
  candidateCount: number
  focused: boolean
  goalDone: number
  lastStepOk: number
  multipleItems: number
  itemCount?: string
  stage?: string
  blocker?: string
  blockerConfidence: number
  expected?: string
  latencyMs: number
  costUsd: number
  inputTokens: number
  source?: DecideSource
  plan?: string[]
  memory?: string
  note?: string
  elsewhere?: boolean
  recipe?: SiteRecipe
  recipeUsed?: string
}
export interface FormValue {
  label: string
  value: string
}
export interface FieldValueRequest {
  goal: string
  userWords?: string
  fieldLabel: string
  placeholder?: string
  fieldKind?: string
  values?: { [key: string]: string }
  options?: string[]
  range?: SliderRange
  formValues?: FormValue[]
  progress?: string[]
}
export interface SliderRange {
  min: number
  max: number
  now: number
  text?: string
}
export interface FieldValueResponse {
  value: string
}
export interface FillPlanField {
  ref: string
  label: string
  placeholder?: string
  kind?: string
  options?: string[]
  required?: boolean
}
export interface FillPlanRequest {
  goal: string
  userWords?: string
  values?: { [key: string]: string }
  fields: FillPlanField[]
  formValues?: FormValue[]
  progress?: string[]
}
export interface FillPlanEntry {
  ref: string
  value: string
}
export interface FillPlanResponse {
  fills: FillPlanEntry[]
}
export interface TaskStepsRequest {
  goal: string
  userWords?: string
  values?: { [key: string]: string }
}
export interface TaskStepsResponse {
  steps: string[]
}
export interface PlannedTaskSteps {
  results: number
  steps: string[]
}

export interface DiscoverHeading {
  id: string
  text: string
  level: number
}
export interface DiscoverLink {
  id: string
  label: string
  href: string
  landmark: Landmark
  path?: string
  description?: string
}
export interface DiscoverPage {
  url: string
  title: string
  headings: DiscoverHeading[]
  text: string
  links: DiscoverLink[]
}
export interface DiscoverStepRequest {
  goal: string
  synonyms?: string[]
  page: DiscoverPage
}
export interface DiscoverStepResult {
  isTarget: number
  deadEnd: number
  isRecordPage: number
  section?: string
  sectionProbability: number
  linkProbabilities: { [key: string]: number }
  noneProbability: number
  latencyMs: number
  costUsd: number
  inputTokens: number
}

export const TurnTypeReply = 'reply'
export const TurnTypeDoing = 'doing'
export const TurnTypeAnnotate = 'annotate'
export const TurnTypeDiscover = 'discover'
export const TurnTypeBackgroundTask = 'background_task'
export const TurnTypeOpen = 'open'
export const TurnTypeResearch = 'research'
export const TurnTypePanel = 'panel'
export const TurnTypeShowPanel = 'show_panel'
export const TurnTypeRemember = 'remember'
export const TurnTypeForget = 'forget'
export const TurnTypeWeb = 'web'
export type TurnType =
  | typeof TurnTypeReply
  | typeof TurnTypeDoing
  | typeof TurnTypeAnnotate
  | typeof TurnTypeDiscover
  | typeof TurnTypeBackgroundTask
  | typeof TurnTypeOpen
  | typeof TurnTypeResearch
  | typeof TurnTypePanel
  | typeof TurnTypeShowPanel
  | typeof TurnTypeRemember
  | typeof TurnTypeForget
  | typeof TurnTypeWeb
export const FinalActionSend = 'send'
export const FinalActionPost = 'post'
export const FinalActionSave = 'save'
export const FinalActionDelete = 'delete'
export const FinalActionInvite = 'invite'
export type FinalAction =
  | typeof FinalActionSend
  | typeof FinalActionPost
  | typeof FinalActionSave
  | typeof FinalActionDelete
  | typeof FinalActionInvite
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
export const TurnModeDemo = 'demo'
export const TurnModeQuick = 'quick'
export const TurnModeQuiet = 'quiet'
export type TurnMode = typeof TurnModeDemo | typeof TurnModeQuick | typeof TurnModeQuiet
export const AgentNameWren = 'Wren'
export const AgentNameFig = 'Fig'
export const AgentNameMoss = 'Moss'
export const AgentNameAsh = 'Ash'
export const AgentNameSable = 'Sable'
export type AgentName =
  | typeof AgentNameWren
  | typeof AgentNameFig
  | typeof AgentNameMoss
  | typeof AgentNameAsh
  | typeof AgentNameSable
export type TaskType = string
export const TaskTypeDownloadMarkdown: TaskType = 'download_markdown'
export const JobStatusPending = 'pending'
export const JobStatusRunning = 'running'
export const JobStatusSucceeded = 'succeeded'
export const JobStatusFailed = 'failed'
export const JobStatusCancelled = 'cancelled'
export type JobStatus =
  | typeof JobStatusPending
  | typeof JobStatusRunning
  | typeof JobStatusSucceeded
  | typeof JobStatusFailed
  | typeof JobStatusCancelled
export const ErrorStageSTT = 'stt'
export const ErrorStageLLM = 'llm'
export const ErrorStageTTS = 'tts'
export const ErrorStageJob = 'job'
export type ErrorStage =
  typeof ErrorStageSTT | typeof ErrorStageLLM | typeof ErrorStageTTS | typeof ErrorStageJob
export const TurnEventNameTranscript = 'transcript.final'
export const TurnEventNameAcknowledgment = 'acknowledgment'
export const TurnEventNameSentence = 'reply.sentence'
export const TurnEventNameAudioChunk = 'audio.chunk'
export const TurnEventNameAction = 'action'
export const TurnEventNameError = 'error'
export const TurnEventNameDone = 'done'
export type TurnEventName =
  | typeof TurnEventNameTranscript
  | typeof TurnEventNameAcknowledgment
  | typeof TurnEventNameSentence
  | typeof TurnEventNameAudioChunk
  | typeof TurnEventNameAction
  | typeof TurnEventNameError
  | typeof TurnEventNameDone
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
export const ObservationEventTypeModalOpened = 'ModalOpened'
export const ObservationEventTypeModalClosed = 'ModalClosed'
export const ObservationEventTypeTargetNotFound = 'TargetNotFound'
export const ObservationEventTypeFieldValueConfirmed = 'FieldValueConfirmed'
export const ObservationEventTypeFieldValueNotConfirmed = 'FieldValueNotConfirmed'
export type ObservationEventType =
  | typeof ObservationEventTypeModalOpened
  | typeof ObservationEventTypeModalClosed
  | typeof ObservationEventTypeTargetNotFound
  | typeof ObservationEventTypeFieldValueConfirmed
  | typeof ObservationEventTypeFieldValueNotConfirmed
export const LandmarkSidebar = 'sidebar'
export const LandmarkTopNav = 'top nav'
export const LandmarkBody = 'body'
export const LandmarkFooter = 'footer'
export type Landmark =
  typeof LandmarkSidebar | typeof LandmarkTopNav | typeof LandmarkBody | typeof LandmarkFooter
export const DecideActionPoint = 'point'
export const DecideActionScroll = 'scroll'
export const DecideActionClick = 'click'
export const DecideActionFill = 'fill'
export const DecideActionSearch = 'search'
export const DecideActionPress = 'press'
export const DecideActionCheck = 'check'
export const DecideActionUncheck = 'uncheck'
export const DecideActionBack = 'back'
export const DecideActionSlide = 'slide'
export const DecideActionDone = 'done'
export type DecideAction =
  | typeof DecideActionPoint
  | typeof DecideActionScroll
  | typeof DecideActionClick
  | typeof DecideActionFill
  | typeof DecideActionSearch
  | typeof DecideActionPress
  | typeof DecideActionCheck
  | typeof DecideActionUncheck
  | typeof DecideActionBack
  | typeof DecideActionSlide
  | typeof DecideActionDone
export const DecideSourceJev = 'jev'
export const DecideSourceNavigator = 'navigator'
export type DecideSource = typeof DecideSourceJev | typeof DecideSourceNavigator
export const PressKeyEnter = 'Enter'
export const PressKeyEscape = 'Escape'
export const PressKeyTab = 'Tab'
export const PressKeyArrowDown = 'ArrowDown'
export const PressKeyArrowUp = 'ArrowUp'
export const PressKeyArrowLeft = 'ArrowLeft'
export const PressKeyArrowRight = 'ArrowRight'
export type PressKey =
  | typeof PressKeyEnter
  | typeof PressKeyEscape
  | typeof PressKeyTab
  | typeof PressKeyArrowDown
  | typeof PressKeyArrowUp
  | typeof PressKeyArrowLeft
  | typeof PressKeyArrowRight
export const TrustedInputResultDone = 'done'
export const TrustedInputResultCancelled = 'cancelled'
export const TrustedInputResultUnavailable = 'unavailable'
export const TrustedInputResultBlocked = 'blocked'
export const TrustedInputResultFailed = 'failed'
export type TrustedInputResult =
  | typeof TrustedInputResultDone
  | typeof TrustedInputResultCancelled
  | typeof TrustedInputResultUnavailable
  | typeof TrustedInputResultBlocked
  | typeof TrustedInputResultFailed
export const FollowUpKindEnding = 'ending'
export const FollowUpKindLookup = 'lookup'
export type FollowUpKind = typeof FollowUpKindEnding | typeof FollowUpKindLookup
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
export const ShortcutTalk = 'talk'
export const ShortcutPoint = 'point'
export const ShortcutPanel = 'panel'
export const ShortcutClose = 'close'
export type Shortcut =
  typeof ShortcutTalk | typeof ShortcutPoint | typeof ShortcutPanel | typeof ShortcutClose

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

export interface JobStatusResponse {
  id: number
  agentName: AgentName
  type: TaskType
  status: JobStatus
  result: unknown
  error: string
  progress: unknown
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
}

export interface RealtimeTokenResponse {
  token: string
}

export interface TranscriptEvent {
  text: string
}
export interface ReplySentenceEvent {
  index: number
  text: string
  refs?: string[]
  keys?: Shortcut[]
}
export interface AudioChunkEvent {
  sentenceIndex: number
  seq: number
  mime: string
  b64: string
}
export interface AcknowledgmentEvent {
  text: string
  mime: string
  b64: string
}
export interface TurnAction {
  type: TurnType
  text?: string
  goal?: string
  synonyms?: string[]
  values?: TextValues
  finalAction?: FinalAction
  mode?: TurnMode
  answerAfter?: string
  url?: string
  refs?: RefList
}
export interface ActionEvent extends TurnAction {
  agentName?: AgentName
  jobId?: number
  taskType?: TaskType
}
export interface ErrorEvent extends Info {
  stage: ErrorStage
  message: string
}
export interface PendingJobStatus {
  jobId: number
  status: JobStatus
}
export interface DoneEvent {
  totalSentences: number
  summary?: string
  pendingJob?: PendingJobStatus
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
export interface TurnPayload {
  context: BrowserContext
  transcript?: string
  clientSttMs?: number
  historySummary?: string
  recentTurns?: ConversationTurn[]
  lastInteraction?: LastInteraction
  gestureCandidates?: GestureCandidate[]
  gestures?: Gesture[]
  pendingReply?: PendingReply
  pageChanges?: PageChange[]
  journey?: JourneyPage[]
  proactive?: boolean
  pendingJobId?: number
  followUp?: TaskFollowUp
  panels?: KeptPanel[]
  device?: Device
}
export interface KeptPanelPart {
  ref: string
  kind: PanelPartKind
  label: string
}
export interface KeptPanel {
  ref: string
  goal: string
  ago: string
  page?: string
  parts?: KeptPanelPart[]
}
export interface TaskFollowUp {
  question: string
  kind?: FollowUpKind
  pages?: ResearchedPage[]
  notOnSite?: boolean
}
export type RefList = string[]
export type TextValues = { [key: string]: string }
export interface ResearchedPage {
  url: string
  title: string
  text: string
}
