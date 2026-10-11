package service

import (
	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/internal/repo"
	"server-bui/internal/service/ai"
	"server-bui/internal/service/elevenlabs"
	"server-bui/internal/service/job"
	"server-bui/internal/service/memory"
	"server-bui/internal/service/panel"
	"server-bui/internal/service/payment_service"
	"server-bui/internal/service/payment_service/dodo"
	"server-bui/internal/service/plan"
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
	PlanService           *plan.Service
	TurnService           *turn.Service
}

type Deps struct {
	Queries      *repo.Queries
	Pool         *pgxpool.Pool
	AI           *ai.AIService
	Ack          *ai.AcknowledgmentService
	Annotate     *ai.AnnotateService
	Jev          *ai.JevService
	ElevenLabs   *elevenlabs.Client
	Dodo         dodo.Settings
	PlanProducts map[string]models.PlanName
}

func NewServiceContainer(d Deps) *Container {
	jobService := job.NewJobService(d.Queries, d.AI)
	memoryService := memory.NewService(d.Queries, d.AI.Fast)
	return &Container{
		AIService:             d.AI,
		AcknowledgmentService: d.Ack,
		AnnotateService:       d.Annotate,
		JevService:            d.Jev,
		JobService:            jobService,
		PanelService:          panel.NewService(d.AI.Panel, panel.WebLimitsFrom(global.Config.Panel)),
		MemoryService:         memoryService,
		TurnService:           turn.NewService(d.AI, d.Ack, d.ElevenLabs, jobService, memoryService),
		ElevenLabs:            d.ElevenLabs,
		UserService:           user.NewUserService(d.Queries),
		PaymentService:        payment_service.NewPaymentService(d.Queries, dodo.NewDodoPaymentAdapter(d.Dodo), d.Pool),
		PlanService:           plan.NewService(d.Queries, d.PlanProducts, global.Config.Payments.Plans),
	}
}
