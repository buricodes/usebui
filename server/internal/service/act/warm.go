package act

import (
	"context"

	"server-bui/internal/prompt"
	"server-bui/internal/service/brain"
	"server-bui/internal/service/speech"
)

func (s *Service) PrepareForUser(userID int64) {
	if warmer, ok := s.speaker.(speech.Warmer); ok {
		warmer.Warm()
	}
	s.prepare(context.Background(), userID)
}

func (s *Service) Close() {
	if preparer, ok := s.brain.(brain.Preparer); ok {
		preparer.Close()
	}
}

func (s *Service) prepare(ctx context.Context, userID int64) {
	if ctx.Err() != nil {
		return
	}
	if preparer, ok := s.brain.(brain.Preparer); ok {
		preparer.Prepare(userID, prompt.ActSystemInstruction)
	}
}
