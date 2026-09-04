package models

type LabeledElement struct {
	Label    string `json:"label"`
	Selected bool   `json:"selected,omitempty"`
	Current  bool   `json:"current,omitempty"`
}

type InputInfo struct {
	Type        string `json:"type"`
	Label       string `json:"label"`
	Placeholder string `json:"placeholder,omitempty"`
	Required    bool   `json:"required"`
}

type FormInfo struct {
	Name       string `json:"name,omitempty"`
	InputCount int    `json:"inputCount"`
}

type FocusedElementInfo struct {
	Type        string `json:"type"`
	Label       string `json:"label,omitempty"`
	Placeholder string `json:"placeholder,omitempty"`
	Value       string `json:"value,omitempty"`
}

type ActiveDialog struct {
	Label    string           `json:"label"`
	Headings []string         `json:"headings"`
	Buttons  []LabeledElement `json:"buttons"`
	Links    []LabeledElement `json:"links"`
	Inputs   []InputInfo      `json:"inputs"`
}

type PageInfo struct {
	Headings []string         `json:"headings"`
	Buttons  []LabeledElement `json:"buttons"`
	Links    []LabeledElement `json:"links"`
	Inputs   []InputInfo      `json:"inputs"`
	Forms    []FormInfo       `json:"forms"`
}

type ViewportInfo struct {
	ScrollY float64 `json:"scrollY"`
	Width   float64 `json:"width"`
	Height  float64 `json:"height"`
}

type BrowserContext struct {
	URL            string              `json:"url"`
	Title          string              `json:"title"`
	Page           PageInfo            `json:"page"`
	Viewport       ViewportInfo        `json:"viewport"`
	Selection      string              `json:"selection,omitempty"`
	PrimaryContent string              `json:"primaryContent,omitempty"`
	FocusedElement *FocusedElementInfo `json:"focusedElement,omitempty"`
	Dialogs        []string            `json:"dialogs"`
	ActiveDialog   *ActiveDialog       `json:"activeDialog,omitempty"`
	Timestamp      int64               `json:"timestamp"`
}

type ContextVerification struct {
	URLChanged            bool  `json:"urlChanged"`
	TitleChanged          bool  `json:"titleChanged"`
	FocusedElementChanged bool  `json:"focusedElementChanged"`
	DialogsChanged        bool  `json:"dialogsChanged"`
	ContextChanged        bool  `json:"contextChanged"`
	FieldValueConfirmed   *bool `json:"fieldValueConfirmed,omitempty"`
	FilledCount           *int  `json:"filledCount,omitempty"`
	TargetFound           *bool `json:"targetFound,omitempty"`
}

type ObservationEvent struct {
	Type  string `json:"type"`
	Label string `json:"label,omitempty"`
	Count int    `json:"count,omitempty"`
}

type BuiActionInput struct {
	Type   string `json:"type"`
	Target string `json:"target,omitempty"`
	Value  string `json:"value,omitempty"`
	Query  string `json:"query,omitempty"`
	Text   string `json:"text,omitempty"`
}

type LastInteraction struct {
	UserRequest  string              `json:"userRequest"`
	Action       BuiActionInput      `json:"action"`
	Verification ContextVerification `json:"verification"`
	Events       []ObservationEvent  `json:"events"`
}

type ConversationTurn struct {
	User string `json:"user"`
	Bui  string `json:"bui"`
}

type TeachContext struct {
	Steps        []TeachStep `json:"steps"`
	CurrentIndex int         `json:"currentIndex"`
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
