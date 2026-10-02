package models

type ContextNode struct {
	Role        string        `json:"role"`
	Name        string        `json:"name,omitempty"`
	Ref         string        `json:"ref,omitempty"`
	Placeholder string        `json:"placeholder,omitempty"`
	Value       string        `json:"value,omitempty"`
	Required    bool          `json:"required,omitempty"`
	Selected    bool          `json:"selected,omitempty"`
	Current     bool          `json:"current,omitempty"`
	Checked     bool          `json:"checked,omitempty"`
	Pressed     bool          `json:"pressed,omitempty"`
	Expanded    bool          `json:"expanded,omitempty"`
	Disabled    bool          `json:"disabled,omitempty"`
	Children    []ContextNode `json:"children,omitempty"`
}

type FocusedElementInfo struct {
	Type        string `json:"type"`
	Label       string `json:"label,omitempty"`
	Placeholder string `json:"placeholder,omitempty"`
	Value       string `json:"value,omitempty"`
}

type ViewportInfo struct {
	ScrollY float64 `json:"scrollY"`
	Width   float64 `json:"width"`
	Height  float64 `json:"height"`
}

type BrowserContext struct {
	URL            string              `json:"url"`
	Title          string              `json:"title"`
	Viewport       ViewportInfo        `json:"viewport"`
	Selection      string              `json:"selection,omitempty"`
	PrimaryContent string              `json:"primaryContent,omitempty"`
	FocusedElement *FocusedElementInfo `json:"focusedElement,omitempty"`
	Media          []MediaSurface      `json:"media,omitempty"`
	Tree           ContextNode         `json:"tree"`
	Timestamp      int64               `json:"timestamp"`
}

type MediaSurface struct {
	Kind     string `json:"kind"`
	Share    int    `json:"share"`
	Label    string `json:"label,omitempty"`
	Paused   *bool  `json:"paused,omitempty"`
	Time     *int   `json:"time,omitempty"`
	Duration *int   `json:"duration,omitempty"`
}

type ContextVerification struct {
	URLChanged            bool  `json:"urlChanged"`
	TitleChanged          bool  `json:"titleChanged"`
	FocusedElementChanged bool  `json:"focusedElementChanged"`
	DialogsChanged        bool  `json:"dialogsChanged"`
	ContextChanged        bool  `json:"contextChanged"`
	FieldValueConfirmed   *bool `json:"fieldValueConfirmed,omitempty"`
	TargetFound           *bool `json:"targetFound,omitempty"`
}

type ObservationEvent struct {
	Type  string `json:"type"`
	Label string `json:"label,omitempty"`
}

type BuiActionInput struct {
	Type   string `json:"type"`
	Target string `json:"target,omitempty"`
	Value  string `json:"value,omitempty"`
	Query  string `json:"query,omitempty"`
	Text   string `json:"text,omitempty"`
}

type LastInteraction struct {
	UserRequest    string              `json:"userRequest"`
	Action         BuiActionInput      `json:"action"`
	Verification   ContextVerification `json:"verification"`
	Events         []ObservationEvent  `json:"events"`
	ContextChanges []string            `json:"contextChanges,omitempty"`
	Tripwires      []string            `json:"tripwires,omitempty"`
	Expected       string              `json:"expected,omitempty"`
	Steps          []string            `json:"steps,omitempty"`
	Outcome        string              `json:"outcome,omitempty"`
}

type ConversationTurn struct {
	User string   `json:"user"`
	Bui  string   `json:"bui"`
	Page string   `json:"page"`
	Did  []string `json:"did,omitempty"`
}

type PendingReply struct {
	UnspokenText   string `json:"unspokenText"`
	ExpectedPage   string `json:"expectedPage"`
	LandingMatched bool   `json:"landingMatched"`
}

type PendingJob struct {
	AgentName string
	Status    string
	Result    string
	Error     string
}
