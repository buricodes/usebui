package service

import (
	"server-bui/internal/repo"
	"server-bui/internal/service/ai"
	"server-bui/internal/service/job"
	"server-bui/internal/service/payment_service"
	"server-bui/internal/service/payment_service/dodo"
	"server-bui/internal/service/stt"
	"server-bui/internal/service/tts"
	"server-bui/internal/service/user"

	"github.com/jackc/pgx/v5/pgxpool"
)

type Container struct {
	AIService             *ai.AIService
	AcknowledgmentService *ai.AcknowledgmentService
	AnnotateService       *ai.AnnotateService
	JevService            *ai.JevService
	JobService            *job.JobService
	SttService            *stt.STTService
	TTSService            *tts.TTSService
	UserService           *user.UserService
	PaymentService        *payment_service.PaymentService
}

func NewServiceContainer(q *repo.Queries, aiProviders map[string]ai.Provider, ackService *ai.AcknowledgmentService, annotateService *ai.AnnotateService, jevService *ai.JevService, ttsProviders map[string]tts.Provider, sttProviders map[string]stt.Provider, pool *pgxpool.Pool) *Container {
	aiSvc := ai.NewService(aiProviders)
	dodoAdapter := dodo.NewDodoPaymentAdapter()
	return &Container{
		AIService:             aiSvc,
		AcknowledgmentService: ackService,
		AnnotateService:       annotateService,
		JevService:            jevService,
		JobService:            job.NewJobService(q, aiSvc),
		SttService:            stt.NewService(sttProviders, "elevenlabs"),
		TTSService:            tts.NewService(ttsProviders, "elevenlabs"),
		UserService:           user.NewUserService(q),
		PaymentService:        payment_service.NewPaymentService(q, dodoAdapter, pool),
	}
}
