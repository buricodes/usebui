package models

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

type ErrorStage string

const (
	ErrorStageLLM ErrorStage = "llm"
	ErrorStageTTS ErrorStage = "tts"
)

type TurnEventName string

const (
	TurnEventNameError TurnEventName = "error"
)

type ActEventName string

const (
	ActEventNameStep  ActEventName = "act.step"
	ActEventNameAudio ActEventName = "act.audio"
	ActEventNameError ActEventName = "act.error"
	ActEventNameEnd   ActEventName = "act.end"
)

type AudioFormat string

const (
	AudioFormatPCM16 AudioFormat = "pcm16"
)

type ActKind string

const (
	ActKindSay        ActKind = "say"
	ActKindPoint      ActKind = "point"
	ActKindClick      ActKind = "click"
	ActKindFill       ActKind = "fill"
	ActKindPress      ActKind = "press"
	ActKindScroll     ActKind = "scroll"
	ActKindOpen       ActKind = "open"
	ActKindWait       ActKind = "wait"
	ActKindDrag       ActKind = "drag"
	ActKindHover      ActKind = "hover"
	ActKindType       ActKind = "type"
	ActKindPaste      ActKind = "paste"
	ActKindBack       ActKind = "back"
	ActKindForward    ActKind = "forward"
	ActKindTarget     ActKind = "target"
	ActKindNewTab     ActKind = "newtab"
	ActKindSwitchTab  ActKind = "switchtab"
	ActKindCloseTab   ActKind = "closetab"
	ActKindHelper     ActKind = "helper"
	ActKindTell       ActKind = "tell"
	ActKindStopHelper ActKind = "stophelper"
	ActKindHandOff    ActKind = "handoff"
	ActKindDraw       ActKind = "draw"
	ActKindNext       ActKind = "next"
	ActKindDone       ActKind = "done"
)

type ActShape string

const (
	ActShapeUnderline ActShape = "underline"
	ActShapeHighlight ActShape = "highlight"
	ActShapeBox       ActShape = "box"
	ActShapeArrow     ActShape = "arrow"
	ActShapeNote      ActShape = "note"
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

type AgentStatus string

const (
	AgentStatusRunning   AgentStatus = "running"
	AgentStatusWaiting   AgentStatus = "waiting"
	AgentStatusDone      AgentStatus = "done"
	AgentStatusFailed    AgentStatus = "failed"
	AgentStatusCancelled AgentStatus = "cancelled"
)

type AgentDepth string

const (
	AgentDepthQuick   AgentDepth = "quick"
	AgentDepthCompare AgentDepth = "compare"
	AgentDepthDeep    AgentDepth = "deep"
)

type AgentStepStatus string

const (
	AgentStepStatusPending    AgentStepStatus = "pending"
	AgentStepStatusInProgress AgentStepStatus = "in_progress"
	AgentStepStatusCompleted  AgentStepStatus = "completed"
)

type AgentEventKind string

const (
	AgentEventKindPlan     AgentEventKind = "plan"
	AgentEventKindProgress AgentEventKind = "progress"
	AgentEventKindQuestion AgentEventKind = "question"
	AgentEventKindAnswer   AgentEventKind = "answer"
	AgentEventKindStatus   AgentEventKind = "status"
	AgentEventKindError    AgentEventKind = "error"
	AgentEventKindBrowser  AgentEventKind = "browser"
)

type AgentEventName string

const AgentEventNameEvent AgentEventName = "agent.event"

type AgentBrowserOp string

const (
	AgentBrowserOpOpen       AgentBrowserOp = "open"
	AgentBrowserOpTabs       AgentBrowserOp = "tabs"
	AgentBrowserOpSnapshot   AgentBrowserOp = "snapshot"
	AgentBrowserOpClick      AgentBrowserOp = "click"
	AgentBrowserOpFill       AgentBrowserOp = "fill"
	AgentBrowserOpPress      AgentBrowserOp = "press"
	AgentBrowserOpType       AgentBrowserOp = "type"
	AgentBrowserOpPaste      AgentBrowserOp = "paste"
	AgentBrowserOpScroll     AgentBrowserOp = "scroll"
	AgentBrowserOpBack       AgentBrowserOp = "back"
	AgentBrowserOpBatch      AgentBrowserOp = "batch"
	AgentBrowserOpWaitFor    AgentBrowserOp = "wait_for"
	AgentBrowserOpScreenshot AgentBrowserOp = "screenshot"
	AgentBrowserOpKeep       AgentBrowserOp = "keep"
	AgentBrowserOpClose      AgentBrowserOp = "close"
)
