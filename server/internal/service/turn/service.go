package turn

import (
	"context"
	"strings"
	"time"

	"server-bui/internal/models"
	"server-bui/internal/service/ai"
	"server-bui/internal/service/elevenlabs"
	"server-bui/internal/service/job"
	"server-bui/internal/service/memory"
	"server-bui/pkg/apperr"
)

type Emitter interface {
	Emit(event models.TurnEventName, payload any)
	Error(stage models.ErrorStage, err error) *apperr.Error
}

type Request struct {
	Start            time.Time
	UserID           int64
	Audio            []byte
	AudioContentType string
	Transcript       string
	ClientSttMs      string
	ContextRaw       string
	BrowserContext   models.BrowserContext
	HistorySummary   string
	RecentTurns      []models.ConversationTurn
	LastInteraction  *models.LastInteraction
	Gestures         []models.Gesture
	PendingReply     *models.PendingReply
	Activity         models.SpokenActivity
	PendingJobID     int64
	Proactive        bool
	FollowUp         *models.TaskFollowUp
	Panels           []models.KeptPanel
	Plan             models.PlanStatus
	Device           models.Device
}

type Service struct {
	ai         *ai.AIService
	ack        *ai.AcknowledgmentService
	elevenLabs *elevenlabs.Client
	jobs       *job.JobService
	memories   *memory.Service
}

func NewService(aiService *ai.AIService, ack *ai.AcknowledgmentService, elevenLabs *elevenlabs.Client, jobs *job.JobService, memories *memory.Service) *Service {
	return &Service{ai: aiService, ack: ack, elevenLabs: elevenLabs, jobs: jobs, memories: memories}
}

type run struct {
	*Service
	ctx        context.Context
	req        Request
	out        Emitter
	spoken     int
	pendingJob *models.PendingJobStatus
	recalled   []models.Memory
	web        string
	heardAt    time.Time
}

func (s *Service) Run(ctx context.Context, req Request, out Emitter) {
	r := &run{Service: s, ctx: ctx, req: req, out: out}

	transcript, ok := r.transcribe()
	if !ok {
		return
	}
	r.heardAt = time.Now()
	if !req.Proactive && strings.TrimSpace(transcript) == "" {
		r.nothingHeard()
		return
	}

	if r.speakEndingLine() {
		return
	}

	acks := r.startAcknowledgment(transcript)
	r.lookUpWeb()
	pendingJob := r.loadPendingJob()
	message, prefixLen := r.composePrompt(transcript, pendingJob)
	streamed := r.streamAndSpeak(message, prefixLen, acks)
	r.finish(transcript, streamed)
}

func (r *run) elapsedMs() int64 {
	return time.Since(r.req.Start).Milliseconds()
}

func (r *run) done(summary string) {
	r.out.Emit(models.TurnEventNameDone, models.DoneEvent{TotalSentences: r.spoken, Summary: summary, PendingJob: r.pendingJob})
}
