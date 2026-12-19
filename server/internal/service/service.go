package service

import (
	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/internal/repo"
	"server-bui/internal/service/act"
	"server-bui/internal/service/agents"
	"server-bui/internal/service/ai"
	"server-bui/internal/service/memory"
	"server-bui/internal/service/panel"
	"server-bui/internal/service/payment_service"
	"server-bui/internal/service/payment_service/dodo"
	"server-bui/internal/service/plan"
	"server-bui/internal/service/speech"
	"server-bui/internal/service/trace"
	"server-bui/internal/service/user"

	"github.com/jackc/pgx/v5/pgxpool"
)

type Container struct {
	ActService      *act.Service
	AgentsService   *agents.Service
	AIService       *ai.AIService
	AnnotateService *ai.AnnotateService
	PanelService    *panel.Service
	MemoryService   *memory.Service
	Speaker         speech.Synthesizer
	Listener        speech.Listener
	UserService     *user.UserService
	PaymentService  *payment_service.PaymentService
	PlanService     *plan.Service
	TraceService    *trace.Service
}

type Deps struct {
	Queries      *repo.Queries
	Pool         *pgxpool.Pool
	AI           *ai.AIService
	Annotate     *ai.AnnotateService
	Act          *act.Service
	Agents       *agents.Service
	Speaker      speech.Synthesizer
	Listener     speech.Listener
	Dodo         dodo.Settings
	PlanProducts map[string]models.PlanName
}

func NewServiceContainer(d Deps) *Container {
	memories := memory.NewService(d.Queries, d.AI.Fast)
	if d.Act != nil {
		d.Act.UseMemories(memories)
		d.Act.UseHelpers(d.Agents)
	}
	plans := plan.NewService(d.Queries, d.PlanProducts, global.Config.Payments.Plans)
	if d.Agents != nil {
		d.Agents.UseAllowance(plans.HelperAllowance)
	}
	return &Container{
		ActService:      d.Act,
		AgentsService:   d.Agents,
		AIService:       d.AI,
		AnnotateService: d.Annotate,
		PanelService:    panel.NewService(d.AI.Panel, panel.WebLimitsFrom(global.Config.Panel)),
		MemoryService:   memories,
		TraceService:    trace.NewService(global.Config.Logging.Traces, global.Config.Logging.Dir),
		Speaker:         d.Speaker,
		Listener:        d.Listener,
		UserService:     user.NewUserService(d.Queries),
		PaymentService:  payment_service.NewPaymentService(d.Queries, dodo.NewDodoPaymentAdapter(d.Dodo), d.Pool, d.PlanProducts),
		PlanService:     plans,
	}
}
