package controller

import "server-bui/internal/service"

type Container struct {
	*AvailabilityController
	*CompletionController
	*HealthController
	*JobController
	*PaymentController
	*sentenceTracker
	*SpeechController
	*TranscriptionController
	*TurnController
	*WebhookController
}

func NewContainer(services *service.Container) *Container {
	ch := make(chan string)
	return &Container{
		AvailabilityController:  NewAvailabilityController(services.AIService, services.TTSService, services.SttService),
		CompletionController:    NewCompletionController(services.AIService),
		HealthController:        NewHealthController(),
		JobController:           NewJobController(services.JobService),
		PaymentController:       NewPaymentController(services.PaymentService),
		sentenceTracker:         newSentenceTracker(ch),
		SpeechController:        NewSpeechController(services.TTSService),
		TranscriptionController: NewTranscriptionController(services.SttService),
		TurnController:          NewTurnController(services.AIService, services.TTSService, services.SttService, services.JobService),
		WebhookController:       NewWebhookController(services.UserService, services.PaymentService),
	}
}
