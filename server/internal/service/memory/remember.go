package memory

import (
	"context"
	"fmt"
	"strings"

	"server-bui/internal/models"
	"server-bui/internal/prompt"
	"server-bui/pkg/jsonutil"
)

const maxDraftsPerRequest = 8

type writtenMemory struct {
	models.MemoryDraft
	Data []struct {
		Name  string `json:"name"`
		Value string `json:"value"`
	} `json:"data"`
}

var memoryKinds = map[models.MemoryKind]bool{
	models.MemoryKindAboutMe: true, models.MemoryKindPreference: true, models.MemoryKindContact: true,
	models.MemoryKindItem: true, models.MemoryKindSnippet: true, models.MemoryKindLink: true, models.MemoryKindNote: true,
}

func draftsFrom(written []writtenMemory) []models.MemoryDraft {
	drafts := make([]models.MemoryDraft, 0, len(written))
	for _, entry := range written {
		draft := entry.MemoryDraft
		draft.Title = strings.TrimSpace(draft.Title)
		if !memoryKinds[draft.Kind] || draft.Title == "" || len(drafts) == maxDraftsPerRequest {
			continue
		}
		draft.Data = map[string]string{}
		for _, field := range entry.Data {
			if strings.TrimSpace(field.Name) != "" && strings.TrimSpace(field.Value) != "" {
				draft.Data[field.Name] = field.Value
			}
		}
		drafts = append(drafts, draft)
	}
	return drafts
}

func (s *Service) Remember(ctx context.Context, userID int64, in prompt.MemoryWriterInput) ([]models.Memory, error) {
	if s.writer == nil {
		return nil, fmt.Errorf("memory writer is not configured")
	}
	out, err := s.writer.Complete(ctx, prompt.MemoryWriterInstruction, prompt.ComposeMemoryWriterMessage(in), 0, prompt.MemoryWriterSchema, nil)
	if err != nil {
		return nil, err
	}
	var parsed struct {
		Memories []writtenMemory `json:"memories"`
	}
	if err := jsonutil.DecodeLenient(out, &parsed); err != nil {
		return nil, fmt.Errorf("memory writer returned unreadable JSON: %w", err)
	}
	drafts := draftsFrom(parsed.Memories)
	if len(drafts) == 0 {
		return nil, fmt.Errorf("memory writer returned nothing to save")
	}
	if drafts = withoutSecrets(drafts); len(drafts) == 0 {
		return nil, ErrOnlySecrets
	}
	return s.Save(ctx, userID, drafts, in.Page)
}
