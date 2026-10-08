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
export interface LocateRequest {
  goal: string
  userWords?: string
  steps?: string[]
  image: string
  width: number
  height: number
}
export interface LocateResult {
  found: boolean
  x: number
  y: number
  action?: LocateAction
  label?: string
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
export type TurnType =
  | typeof TurnTypeReply
  | typeof TurnTypeDoing
  | typeof TurnTypeAnnotate
  | typeof TurnTypeDiscover
  | typeof TurnTypeBackgroundTask
  | typeof TurnTypeOpen
  | typeof TurnTypeResearch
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
export type TurnMode = string
export const TurnModeDemo: TurnMode = 'demo'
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
export const BlockKindComponent = 'component'
export const BlockKindText = 'text'
export type BlockKind = typeof BlockKindComponent | typeof BlockKindText
export const TurnEventNameTranscript = 'transcript.final'
export const TurnEventNameAcknowledgment = 'acknowledgment'
export const TurnEventNameSentence = 'reply.sentence'
export const TurnEventNameAudioChunk = 'audio.chunk'
export const TurnEventNameBlock = 'ui.block'
export const TurnEventNameReveal = 'ui.reveal'
export const TurnEventNameAction = 'action'
export const TurnEventNameError = 'error'
export const TurnEventNameDone = 'done'
export type TurnEventName =
  | typeof TurnEventNameTranscript
  | typeof TurnEventNameAcknowledgment
  | typeof TurnEventNameSentence
  | typeof TurnEventNameAudioChunk
  | typeof TurnEventNameBlock
  | typeof TurnEventNameReveal
  | typeof TurnEventNameAction
  | typeof TurnEventNameError
  | typeof TurnEventNameDone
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
export const LocateActionClick = 'click'
export const LocateActionType = 'type'
export type LocateAction = typeof LocateActionClick | typeof LocateActionType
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
export type FollowUpKind = string
export const FollowUpKindEnding: FollowUpKind = 'ending'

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

export interface JobStatusResponse {
  id: number
  agentName: AgentName
  type: TaskType
  status: JobStatus
  result: unknown
  error: string
  progress: unknown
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
export interface UIBlockInstruction {
  kind: BlockKind
  component?: string
  data?: unknown
  caption?: string
  text?: string
  afterSentence: number
}
export interface UIBlockEvent {
  id: string
  kind: BlockKind
  component?: string
  data?: unknown
  caption?: string
  text?: string
}
export interface UIRevealEvent {
  id: string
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
  pendingReply?: PendingReply
  pageChanges?: PageChange[]
  journey?: JourneyPage[]
  proactive?: boolean
  pendingJobId?: number
  followUp?: TaskFollowUp
}
export interface TaskFollowUp {
  question: string
  kind?: FollowUpKind
  pages?: ResearchedPage[]
}
export type RefList = string[]
export type TextValues = { [key: string]: string }
export interface ResearchedPage {
  url: string
  title: string
  text: string
}
