package memory

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"unicode"

	"github.com/jackc/pgx/v5"

	"server-bui/internal/models"
	"server-bui/internal/repo"
	"server-bui/internal/service/ai"
)

const (
	listLimit       = 200
	alwaysLimit     = 20
	searchLimit     = 10
	maxQueryWords   = 12
	minQueryLetters = 3
)

var fillerWords = map[string]bool{
	"the": true, "this": true, "that": true, "than": true, "and": true, "for": true, "with": true, "are": true,
	"was": true, "you": true, "your": true, "can": true, "what": true, "how": true, "why": true, "where": true,
	"from": true, "have": true, "has": true, "been": true, "about": true, "into": true, "then": true, "them": true,
	"they": true, "these": true, "those": true, "one": true, "any": true, "all": true, "not": true, "but": true,
	"its": true, "our": true, "out": true, "please": true, "just": true, "like": true, "some": true, "will": true,
}

var alwaysRecalled = []string{string(models.MemoryKindAboutMe), string(models.MemoryKindPreference)}

type Service struct {
	queries *repo.Queries
	writer  *ai.TextModel
}

func NewService(queries *repo.Queries, writer *ai.TextModel) *Service {
	return &Service{queries: queries, writer: writer}
}

func toModel(row repo.Memory) models.Memory {
	memory := models.Memory{
		ID:          row.ID,
		Kind:        models.MemoryKind(row.Kind),
		Personal:    row.Personal,
		Title:       row.Title,
		Content:     row.Content,
		Keywords:    strings.Fields(row.Keywords),
		SourceURL:   row.SourceUrl,
		SourceTitle: row.SourceTitle,
		CreatedAt:   row.CreatedAt.Time,
		UpdatedAt:   row.UpdatedAt.Time,
	}
	_ = json.Unmarshal(row.Data, &memory.Data)
	return memory
}

func toModels(rows []repo.Memory) []models.Memory {
	out := make([]models.Memory, len(rows))
	for i, row := range rows {
		out[i] = toModel(row)
	}
	return out
}

func (s *Service) List(ctx context.Context, userID int64) ([]models.Memory, error) {
	rows, err := s.queries.ListMemories(ctx, repo.ListMemoriesParams{UserID: userID, Limit: listLimit})
	return toModels(rows), err
}

func (s *Service) Delete(ctx context.Context, userID, id int64) (bool, error) {
	removed, err := s.queries.DeleteMemory(ctx, repo.DeleteMemoryParams{ID: id, UserID: userID})
	return removed > 0, err
}

func (s *Service) ForgetTitled(ctx context.Context, userID int64, title string) (int, error) {
	memories, err := s.List(ctx, userID)
	if err != nil {
		return 0, err
	}
	removed := 0
	for _, memory := range memories {
		if !strings.EqualFold(strings.TrimSpace(memory.Title), strings.TrimSpace(title)) {
			continue
		}
		ok, err := s.Delete(ctx, userID, memory.ID)
		if err != nil {
			return removed, err
		}
		if ok {
			removed++
		}
	}
	return removed, nil
}

func dataJSON(data map[string]string) []byte {
	if len(data) == 0 {
		return []byte("{}")
	}
	encoded, err := json.Marshal(data)
	if err != nil {
		return []byte("{}")
	}
	return encoded
}

func (s *Service) saveOne(ctx context.Context, userID int64, draft models.MemoryDraft, source models.MemorySource) (models.Memory, error) {
	keywords := strings.ToLower(strings.Join(draft.Keywords, " "))
	existing, err := s.queries.FindMemoryByTitle(ctx, repo.FindMemoryByTitleParams{UserID: userID, Kind: string(draft.Kind), Title: draft.Title})
	if err == nil {
		row, err := s.queries.UpdateMemory(ctx, repo.UpdateMemoryParams{
			ID: existing.ID, UserID: userID, Personal: draft.Personal, Title: draft.Title, Content: draft.Content,
			Data: dataJSON(draft.Data), Keywords: keywords, SourceUrl: source.URL, SourceTitle: source.Title,
		})
		return toModel(row), err
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return models.Memory{}, err
	}
	row, err := s.queries.CreateMemory(ctx, repo.CreateMemoryParams{
		UserID: userID, Kind: string(draft.Kind), Personal: draft.Personal, Title: draft.Title, Content: draft.Content,
		Data: dataJSON(draft.Data), Keywords: keywords, SourceUrl: source.URL, SourceTitle: source.Title,
	})
	return toModel(row), err
}

func (s *Service) Save(ctx context.Context, userID int64, drafts []models.MemoryDraft, source models.MemorySource) ([]models.Memory, error) {
	saved := make([]models.Memory, 0, len(drafts))
	for _, draft := range drafts {
		memory, err := s.saveOne(ctx, userID, draft, source)
		if err != nil {
			return saved, err
		}
		saved = append(saved, memory)
	}
	return saved, nil
}

func SearchQuery(text string) string {
	seen := map[string]bool{}
	var words []string
	for _, word := range strings.FieldsFunc(strings.ToLower(text), func(r rune) bool { return !unicode.IsLetter(r) && !unicode.IsDigit(r) }) {
		if len([]rune(word)) < minQueryLetters || fillerWords[word] || seen[word] || len(words) >= maxQueryWords {
			continue
		}
		seen[word] = true
		words = append(words, word)
	}
	return strings.Join(words, " | ")
}

func (s *Service) Recall(ctx context.Context, userID int64, text string) ([]models.Memory, error) {
	always, err := s.queries.ListMemoriesOfKinds(ctx, repo.ListMemoriesOfKindsParams{UserID: userID, Kinds: alwaysRecalled, Limit: alwaysLimit})
	if err != nil {
		return nil, err
	}
	recalled := toModels(always)
	if query := SearchQuery(text); query != "" {
		found, err := s.queries.SearchMemories(ctx, repo.SearchMemoriesParams{UserID: userID, SkipKinds: alwaysRecalled, Query: query, Limit: searchLimit})
		if err != nil {
			return recalled, err
		}
		recalled = append(recalled, toModels(found)...)
	}
	ids := make([]int64, len(recalled))
	for i, memory := range recalled {
		ids[i] = memory.ID
	}
	if len(ids) > 0 {
		_ = s.queries.TouchMemories(ctx, repo.TouchMemoriesParams{UserID: userID, Ids: ids})
	}
	return recalled, nil
}
