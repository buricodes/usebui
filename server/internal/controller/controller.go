package controller

import "server-bui/internal/service"

type Container struct {
	*AnnotateController
	*CompletionController
	*DecideController
	*HealthController
	*JobController
	*PaymentController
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
		PaymentController:       NewPaymentController(services.PaymentService),
		SpeechController:        NewSpeechController(services.ElevenLabs),
		TranscriptionController: NewTranscriptionController(services.ElevenLabs),
		TurnController:          NewTurnController(services.AIService, services.AcknowledgmentService, services.ElevenLabs, services.JobService),
		WebhookController:       NewWebhookController(services.UserService, services.PaymentService, clerkWebhookSecret),
	}
}
