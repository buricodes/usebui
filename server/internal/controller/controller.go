package controller

import "server-bui/internal/service"

type Container struct {
	*AnnotateController
	*AvailabilityController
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

func NewContainer(services *service.Container) *Container {
	return &Container{
		AnnotateController:      NewAnnotateController(services.AnnotateService, services.TTSService),
		AvailabilityController:  NewAvailabilityController(services.AIService, services.TTSService, services.SttService),
		CompletionController:    NewCompletionController(services.AIService),
		DecideController:        NewDecideController(services.JevService),
		HealthController:        NewHealthController(),
		JobController:           NewJobController(services.JobService),
		PaymentController:       NewPaymentController(services.PaymentService),
		SpeechController:        NewSpeechController(services.TTSService),
		TranscriptionController: NewTranscriptionController(services.SttService),
		TurnController:          NewTurnController(services.AIService, services.AcknowledgmentService, services.TTSService, services.SttService, services.JobService),
		WebhookController:       NewWebhookController(services.UserService, services.PaymentService),
	}
}
