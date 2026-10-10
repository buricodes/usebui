package service

import (
	"server-bui/global"
	"server-bui/internal/repo"
	"server-bui/internal/service/ai"
	"server-bui/internal/service/elevenlabs"
	"server-bui/internal/service/job"
	"server-bui/internal/service/memory"
	"server-bui/internal/service/panel"
	"server-bui/internal/service/payment_service"
	"server-bui/internal/service/payment_service/dodo"
	"server-bui/internal/service/turn"
	"server-bui/internal/service/user"

	"github.com/jackc/pgx/v5/pgxpool"
)

type Container struct {
	AIService             *ai.AIService
	AcknowledgmentService *ai.AcknowledgmentService
	AnnotateService       *ai.AnnotateService
	JevService            *ai.JevService
	JobService            *job.JobService
	PanelService          *panel.Service
	MemoryService         *memory.Service
	ElevenLabs            *elevenlabs.Client
	UserService           *user.UserService
	PaymentService        *payment_service.PaymentService
	TurnService           *turn.Service
}

func NewServiceContainer(q *repo.Queries, aiService *ai.AIService, ackService *ai.AcknowledgmentService, annotateService *ai.AnnotateService, jevService *ai.JevService, elevenLabs *elevenlabs.Client, pool *pgxpool.Pool) *Container {
	dodoAdapter := dodo.NewDodoPaymentAdapter()
	jobService := job.NewJobService(q, aiService)
	memoryService := memory.NewService(q, aiService.Fast)
	return &Container{
		AIService:             aiService,
		AcknowledgmentService: ackService,
		AnnotateService:       annotateService,
		JevService:            jevService,
		JobService:            jobService,
		PanelService:          panel.NewService(aiService.Panel, panel.WebLimitsFrom(global.Config.Panel)),
		MemoryService:         memoryService,
		TurnService:           turn.NewService(aiService, ackService, elevenLabs, jobService, memoryService),
		ElevenLabs:            elevenLabs,
		UserService:           user.NewUserService(q),
		PaymentService:        payment_service.NewPaymentService(q, dodoAdapter, pool),
	}
}
