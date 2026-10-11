package controller

import "server-bui/internal/service"

type Container struct {
	*AnnotateController
	*CompletionController
	*DecideController
	*HealthController
	*JobController
	*PanelController
	*MemoryController
	*PaymentController
	*PlanController
	*SpeechController
	*TranscriptionController
	*TurnController
	*WebhookController
}

func NewContainer(services *service.Container, clerkWebhookSecret string) *Container {
	return &Container{
		AnnotateController:      NewAnnotateController(services.AnnotateService, services.ElevenLabs),
		CompletionController:    NewCompletionController(services.AIService),
		DecideController:        NewDecideController(services.JevService),
		HealthController:        NewHealthController(),
		JobController:           NewJobController(services.JobService),
		PanelController:         NewPanelController(services.PanelService),
		MemoryController:        NewMemoryController(services.MemoryService),
		PaymentController:       NewPaymentController(services.PaymentService, services.PlanService),
		PlanController:          NewPlanController(services.PlanService),
		SpeechController:        NewSpeechController(services.ElevenLabs),
		TranscriptionController: NewTranscriptionController(services.ElevenLabs, services.TurnService.PrewarmTurnPrompt),
		TurnController:          NewTurnController(services.TurnService, services.PlanService, services.AIService.Fast.Model()),
		WebhookController:       NewWebhookController(services.UserService, services.PaymentService, clerkWebhookSecret),
	}
}
