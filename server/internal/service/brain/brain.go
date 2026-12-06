package brain

import (
	"context"

	"server-bui/internal/service/anthropic"
)

type Call struct {
	UserID  int64
	System  string
	Content []anthropic.ContentBlock
	OnText  func(string)
}

type Result struct {
	Text         string
	FirstTokenMs int64
	ModelMs      int64
	InputTokens  int
	OutputTokens int
	Model        string
	CostUSD      float64
	Warm         bool
}

type Brain interface {
	Think(ctx context.Context, call Call) (Result, error)
	Name() string
}

type Preparer interface {
	Prepare(userID int64, system string)
	Close()
}
