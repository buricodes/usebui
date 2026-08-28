package routers

import (
	"github.com/gin-gonic/gin"

	"server-bui/internal/controller"
	"server-bui/internal/middlewares"
	"server-bui/internal/service/ai"
	"server-bui/internal/service/job"
	"server-bui/internal/service/stt"
	"server-bui/internal/service/tts"
	"server-bui/internal/service/user"
)

func New(aiService *ai.Service, ttsService *tts.Service, sttService *stt.Service, userService *user.Service, jobService *job.Service) *gin.Engine {
	router := gin.New()
	router.Use(gin.Recovery(), middlewares.RequestLogger())

	router.GET("/", func(c *gin.Context) {
		c.JSON(200, gin.H{"message": "server-bui is running"})
	})

	health := controller.NewHealthController()
	completion := controller.NewCompletionController(aiService)
	speech := controller.NewSpeechController(ttsService)
	transcription := controller.NewTranscriptionController(sttService)
	availability := controller.NewAvailabilityController(aiService, ttsService, sttService)
	turn := controller.NewTurnController(aiService, ttsService, sttService, jobService)
	webhook := controller.NewWebhookController(userService)
	jobController := controller.NewJobController(jobService)

	clerkAuth := middlewares.ClerkAuth(userService)

	v1 := router.Group("/api/v1")
	{
		v1.GET("/health", health.Health)
		v1.POST("/complete", clerkAuth, completion.Complete)
		v1.GET("/availability", availability.Availability)
		v1.POST("/speech", speech.Synthesize)
		// Deliberately outside clerkAuth: this is what the client calls when
		// clerkAuth just rejected it, see SpeechController.UnauthenticatedNotice.
		v1.GET("/speech/unauthenticated-notice", speech.UnauthenticatedNotice)
		v1.POST("/transcribe", transcription.Transcribe)
		v1.POST("/turn", clerkAuth, turn.Turn)
		v1.GET("/jobs/:id", clerkAuth, jobController.GetStatus)
		v1.POST("/jobs/:id/deliver", clerkAuth, jobController.Deliver)
		v1.POST("/webhooks/clerk", webhook.ClerkWebhook)
	}

	return router
}
