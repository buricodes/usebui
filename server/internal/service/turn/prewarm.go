package turn

import (
	"context"
	"sync"
	"time"

	"server-bui/global"
	"server-bui/internal/prompt"
)

const prewarmEvery = 4*time.Minute + 30*time.Second

var (
	prewarmMu   sync.Mutex
	lastPrewarm time.Time
)

func (s *Service) PrewarmTurnPrompt() {
	prewarmMu.Lock()
	if time.Since(lastPrewarm) < prewarmEvery {
		prewarmMu.Unlock()
		return
	}
	lastPrewarm = time.Now()
	prewarmMu.Unlock()

	go func() {
		started := time.Now()
		err := s.ai.Turn.Prewarm(context.Background(), prompt.TurnActionSystemInstruction, prompt.TurnActionResponseSchema)
		if err != nil {
			global.Logger.Warn("turn prompt prewarm failed", "error", err.Error())
			return
		}
		global.Logger.Info("turn prompt prewarmed", "ms", time.Since(started).Milliseconds())
	}()
}
