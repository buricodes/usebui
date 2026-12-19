package controller

import (
	"server-bui/global"
	"server-bui/internal/service"
)

type Container struct {
	*ActController
	*AgentsController
	*AnnotateController
	*HealthController
	*PanelController
	*MemoryController
	*PaymentController
	*PlanController
	*SpeechController
	*TraceController
	*TranscriptionController
	*WebhookController
}

func NewContainer(services *service.Container, clerkWebhookSecret string) *Container {
	return &Container{
		ActController:           NewActController(services.ActService, services.PlanService, global.Config.Act.LiteModel),
		AgentsController:        NewAgentsController(services.AgentsService, services.PlanService),
		AnnotateController:      NewAnnotateController(services.AnnotateService, services.Speaker),
		HealthController:        NewHealthController(),
		PanelController:         NewPanelController(services.PanelService),
		MemoryController:        NewMemoryController(services.MemoryService),
		PaymentController:       NewPaymentController(services.PaymentService, services.PlanService),
		PlanController:          NewPlanController(services.PlanService),
		SpeechController:        NewSpeechController(services.Speaker),
		TraceController:         NewTraceController(services.TraceService),
		TranscriptionController: NewTranscriptionController(services.Listener, services.ActService.PrepareForUser),
		WebhookController:       NewWebhookController(services.UserService, services.PaymentService, clerkWebhookSecret),
	}
}
