package models

type TurnType string

const (
	TurnTypeReply          TurnType = "reply"
	TurnTypeDoing          TurnType = "doing"
	TurnTypeAnnotate       TurnType = "annotate"
	TurnTypeDiscover       TurnType = "discover"
	TurnTypeBackgroundTask TurnType = "background_task"
	TurnTypeOpen           TurnType = "open"
	TurnTypeResearch       TurnType = "research"
	TurnTypePanel          TurnType = "panel"
	TurnTypeShowPanel      TurnType = "show_panel"
	TurnTypeRemember       TurnType = "remember"
	TurnTypeForget         TurnType = "forget"
	TurnTypeWeb            TurnType = "web"
)

type FinalAction string

const (
	FinalActionSend   FinalAction = "send"
	FinalActionPost   FinalAction = "post"
	FinalActionSave   FinalAction = "save"
	FinalActionDelete FinalAction = "delete"
	FinalActionInvite FinalAction = "invite"
)

type GestureKind string

const (
	GestureKindPoint  GestureKind = "point"
	GestureKindRegion GestureKind = "region"
	GestureKindLine   GestureKind = "line"
)

type GestureSurface string

const (
	GestureSurfaceDOM    GestureSurface = "dom"
	GestureSurfaceVideo  GestureSurface = "video"
	GestureSurfaceCanvas GestureSurface = "canvas"
	GestureSurfaceImage  GestureSurface = "image"
	GestureSurfaceEmbed  GestureSurface = "embed"
	GestureSurfaceMixed  GestureSurface = "mixed"
)

type TurnMode string

const (
	TurnModeDemo  TurnMode = "demo"
	TurnModeQuick TurnMode = "quick"
	TurnModeQuiet TurnMode = "quiet"
)

type AgentName string

const (
	AgentNameWren  AgentName = "Wren"
	AgentNameFig   AgentName = "Fig"
	AgentNameMoss  AgentName = "Moss"
	AgentNameAsh   AgentName = "Ash"
	AgentNameSable AgentName = "Sable"
)

var AgentNames = []AgentName{AgentNameWren, AgentNameFig, AgentNameMoss, AgentNameAsh, AgentNameSable}

type TaskType string

const TaskTypeDownloadMarkdown TaskType = "download_markdown"

type JobStatus string

const (
	JobStatusPending   JobStatus = "pending"
	JobStatusRunning   JobStatus = "running"
	JobStatusSucceeded JobStatus = "succeeded"
	JobStatusFailed    JobStatus = "failed"
	JobStatusCancelled JobStatus = "cancelled"
)

type ErrorStage string

const (
	ErrorStageSTT ErrorStage = "stt"
	ErrorStageLLM ErrorStage = "llm"
	ErrorStageTTS ErrorStage = "tts"
	ErrorStageJob ErrorStage = "job"
)

type TurnEventName string

const (
	TurnEventNameTranscript     TurnEventName = "transcript.final"
	TurnEventNameAcknowledgment TurnEventName = "acknowledgment"
	TurnEventNameSentence       TurnEventName = "reply.sentence"
	TurnEventNameAudioChunk     TurnEventName = "audio.chunk"
	TurnEventNameAction         TurnEventName = "action"
	TurnEventNameError          TurnEventName = "error"
	TurnEventNameDone           TurnEventName = "done"
)

type PanelEventName string

const (
	PanelEventNameStart    PanelEventName = "start"
	PanelEventNameActivity PanelEventName = "activity"
	PanelEventNameWeb      PanelEventName = "web"
	PanelEventNameRead     PanelEventName = "read"
	PanelEventNameDelta    PanelEventName = "delta"
	PanelEventNamePart     PanelEventName = "part"
	PanelEventNameDone     PanelEventName = "done"
	PanelEventNameError    PanelEventName = "error"
)

type AnnotateEventName string

const (
	AnnotateEventNameStep  AnnotateEventName = "step"
	AnnotateEventNameDone  AnnotateEventName = "done"
	AnnotateEventNameError AnnotateEventName = "error"
)

type AnnotationPrimitive string

const (
	AnnotationPrimitiveBox       AnnotationPrimitive = "box"
	AnnotationPrimitiveHighlight AnnotationPrimitive = "highlight"
	AnnotationPrimitiveUnderline AnnotationPrimitive = "underline"
	AnnotationPrimitiveArrow     AnnotationPrimitive = "arrow"
	AnnotationPrimitiveCircle    AnnotationPrimitive = "circle"
	AnnotationPrimitiveLabel     AnnotationPrimitive = "label"
	AnnotationPrimitiveStrike    AnnotationPrimitive = "strike"
	AnnotationPrimitiveBracket   AnnotationPrimitive = "bracket"
	AnnotationPrimitiveLine      AnnotationPrimitive = "line"
	AnnotationPrimitiveCurve     AnnotationPrimitive = "curve"
	AnnotationPrimitiveMarker    AnnotationPrimitive = "marker"
	AnnotationPrimitiveText      AnnotationPrimitive = "text"
)

type AnnotationEmphasis string

const (
	AnnotationEmphasisPrimary   AnnotationEmphasis = "primary"
	AnnotationEmphasisSecondary AnnotationEmphasis = "secondary"
	AnnotationEmphasisMuted     AnnotationEmphasis = "muted"
)

type AnnotationSpace string

const (
	AnnotationSpaceFrame    AnnotationSpace = "frame"
	AnnotationSpaceRelation AnnotationSpace = "relation"
	AnnotationSpaceFreehand AnnotationSpace = "freehand"
	AnnotationSpaceSketch   AnnotationSpace = "sketch"
)

type AnnotationConfidence string

const (
	AnnotationConfidenceHigh   AnnotationConfidence = "high"
	AnnotationConfidenceMedium AnnotationConfidence = "medium"
	AnnotationConfidenceLow    AnnotationConfidence = "low"
)

type AnnotationRole string

const (
	AnnotationRoleConstruction AnnotationRole = "construction"
)

type MediaKind string

const (
	MediaKindVideo  MediaKind = "video"
	MediaKindCanvas MediaKind = "canvas"
	MediaKindImage  MediaKind = "image"
	MediaKindEmbed  MediaKind = "embed"
)

type ObservationEventType string

const (
	ObservationEventTypeModalOpened            ObservationEventType = "ModalOpened"
	ObservationEventTypeModalClosed            ObservationEventType = "ModalClosed"
	ObservationEventTypeTargetNotFound         ObservationEventType = "TargetNotFound"
	ObservationEventTypeFieldValueConfirmed    ObservationEventType = "FieldValueConfirmed"
	ObservationEventTypeFieldValueNotConfirmed ObservationEventType = "FieldValueNotConfirmed"
)

type Landmark string

const (
	LandmarkSidebar Landmark = "sidebar"
	LandmarkTopNav  Landmark = "top nav"
	LandmarkBody    Landmark = "body"
	LandmarkFooter  Landmark = "footer"
)

type DecideAction string

const (
	DecideActionPoint   DecideAction = "point"
	DecideActionScroll  DecideAction = "scroll"
	DecideActionClick   DecideAction = "click"
	DecideActionFill    DecideAction = "fill"
	DecideActionSearch  DecideAction = "search"
	DecideActionPress   DecideAction = "press"
	DecideActionCheck   DecideAction = "check"
	DecideActionUncheck DecideAction = "uncheck"
	DecideActionBack    DecideAction = "back"
	DecideActionSlide   DecideAction = "slide"
	DecideActionDone    DecideAction = "done"
)

type DecideSource string

const (
	DecideSourceJev       DecideSource = "jev"
	DecideSourceNavigator DecideSource = "navigator"
)

type PressKey string

const (
	PressKeyEnter      PressKey = "Enter"
	PressKeyEscape     PressKey = "Escape"
	PressKeyTab        PressKey = "Tab"
	PressKeyArrowDown  PressKey = "ArrowDown"
	PressKeyArrowUp    PressKey = "ArrowUp"
	PressKeyArrowLeft  PressKey = "ArrowLeft"
	PressKeyArrowRight PressKey = "ArrowRight"
)

type TrustedInputResult string

const (
	TrustedInputResultDone        TrustedInputResult = "done"
	TrustedInputResultCancelled   TrustedInputResult = "cancelled"
	TrustedInputResultUnavailable TrustedInputResult = "unavailable"
	TrustedInputResultBlocked     TrustedInputResult = "blocked"
	TrustedInputResultFailed      TrustedInputResult = "failed"
)

type FollowUpKind string

const (
	FollowUpKindEnding FollowUpKind = "ending"
	FollowUpKindLookup FollowUpKind = "lookup"
)

type PanelPartKind string

const (
	PanelPartKindHeading     PanelPartKind = "heading"
	PanelPartKindParagraph   PanelPartKind = "paragraph"
	PanelPartKindList        PanelPartKind = "list"
	PanelPartKindPoints      PanelPartKind = "points"
	PanelPartKindItems       PanelPartKind = "items"
	PanelPartKindGallery     PanelPartKind = "gallery"
	PanelPartKindTable       PanelPartKind = "table"
	PanelPartKindChart       PanelPartKind = "chart"
	PanelPartKindMetric      PanelPartKind = "metric"
	PanelPartKindSteps       PanelPartKind = "steps"
	PanelPartKindCallout     PanelPartKind = "callout"
	PanelPartKindChoices     PanelPartKind = "choices"
	PanelPartKindSuggestions PanelPartKind = "suggestions"
)

type ChartKind string

const (
	ChartKindBar  ChartKind = "bar"
	ChartKindLine ChartKind = "line"
)

type CalloutTone string

const (
	CalloutToneTip     CalloutTone = "tip"
	CalloutToneNote    CalloutTone = "note"
	CalloutToneWarning CalloutTone = "warning"
)

type StepStatus string

const (
	StepStatusDone    StepStatus = "done"
	StepStatusActive  StepStatus = "active"
	StepStatusPending StepStatus = "pending"
)

type TableFilterOp string

const (
	TableFilterOpEquals   TableFilterOp = "equals"
	TableFilterOpContains TableFilterOp = "contains"
	TableFilterOpAbove    TableFilterOp = "above"
	TableFilterOpBelow    TableFilterOp = "below"
)

type MemoryKind string

const (
	MemoryKindAboutMe    MemoryKind = "about_me"
	MemoryKindPreference MemoryKind = "preference"
	MemoryKindContact    MemoryKind = "contact"
	MemoryKindItem       MemoryKind = "item"
	MemoryKindSnippet    MemoryKind = "snippet"
	MemoryKindLink       MemoryKind = "link"
	MemoryKindNote       MemoryKind = "note"
)

type PlanName string

const (
	PlanNameFree PlanName = "free"
	PlanNamePlus PlanName = "plus"
	PlanNamePro  PlanName = "pro"
)

type Device string

const (
	DeviceMac      Device = "mac"
	DeviceWindows  Device = "windows"
	DeviceLinux    Device = "linux"
	DeviceChromeOS Device = "chromeos"
)

type Shortcut string

const (
	ShortcutTalk  Shortcut = "talk"
	ShortcutPoint Shortcut = "point"
	ShortcutPanel Shortcut = "panel"
	ShortcutClose Shortcut = "close"
)
