package models

type ActRequest struct {
	Context     BrowserContext     `json:"context"`
	SessionID   string             `json:"sessionId" binding:"required,max=80"`
	Transcript  string             `json:"transcript,omitempty" binding:"max=8000"`
	Goal        string             `json:"goal,omitempty" binding:"max=2000"`
	Steer       string             `json:"steer,omitempty" binding:"max=4000"`
	Round       int                `json:"round" binding:"min=0"`
	Done        []string           `json:"done,omitempty" binding:"max=60,dive,max=400"`
	LastResult  string             `json:"lastResult,omitempty" binding:"max=4000"`
	Screenshot  string             `json:"screenshot,omitempty" binding:"max=3000000"`
	ShotWidth   int                `json:"shotWidth,omitempty"`
	ShotHeight  int                `json:"shotHeight,omitempty"`
	RecentTurns []ConversationTurn `json:"recentTurns,omitempty" binding:"max=8"`
	Tabs        []ActTab           `json:"tabs,omitempty" binding:"max=40,dive"`
	Gestures    []Gesture          `json:"gestures,omitempty" binding:"max=4"`
	Activity    *SpokenActivity    `json:"activity,omitempty"`
	Device      Device             `json:"device,omitempty"`
	StreamAudio bool               `json:"streamAudio,omitempty"`
}

type SpokenActivity struct {
	PageChanges []PageChange  `json:"pageChanges,omitempty" binding:"max=60"`
	Journey     []JourneyPage `json:"journey,omitempty" binding:"max=12"`
}

type ActStep struct {
	Index int     `json:"index"`
	Kind  ActKind `json:"kind"`
	Text  string  `json:"text,omitempty"`
	Ref   string  `json:"ref,omitempty"`
	Value string  `json:"value,omitempty"`
	Key   string  `json:"key,omitempty"`
	URL   string  `json:"url,omitempty"`
	Dy    int     `json:"dy,omitempty"`
	X     float64 `json:"x,omitempty"`
	Y     float64 `json:"y,omitempty"`
	ToRef string  `json:"toRef,omitempty"`
	ToX   float64 `json:"toX,omitempty"`
	ToY   float64 `json:"toY,omitempty"`
	Count int     `json:"count,omitempty"`
	Right bool    `json:"right,omitempty"`
	TabID int     `json:"tabId,omitempty"`
}

type ActTab struct {
	ID     int    `json:"id"`
	Title  string `json:"title" binding:"max=300"`
	URL    string `json:"url" binding:"max=2000"`
	Active bool   `json:"active,omitempty"`
}

type ActAudio struct {
	Index      int         `json:"index"`
	B64        string      `json:"b64"`
	Format     AudioFormat `json:"format,omitempty"`
	SampleRate int         `json:"sampleRate,omitempty"`
	Part       int         `json:"part,omitempty"`
	Last       bool        `json:"last,omitempty"`
}

type ActEnd struct {
	Next         bool   `json:"next"`
	Goal         string `json:"goal,omitempty"`
	Summary      string `json:"summary,omitempty"`
	Steps        int    `json:"steps"`
	FirstTokenMs int64  `json:"firstTokenMs"`
	TotalMs      int64  `json:"totalMs"`
}

type ActError struct {
	Stage   ErrorStage `json:"stage"`
	Message string     `json:"message"`
}
