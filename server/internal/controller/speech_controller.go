package controller

import (
	"errors"
	"net/http"
	"sync"

	"github.com/gin-gonic/gin"

	"server-bui/internal/models"
	"server-bui/internal/service/tts"
	"server-bui/pkg/response"
)

const NotAuthenticatedNotice = "Looks like you're not logged in, mind signing back in?"

type SpeechController struct {
	service *tts.TTSService

	notAuthMu    sync.Mutex
	notAuthAudio []byte
	notAuthType  string
}

func NewSpeechController(service *tts.TTSService) *SpeechController {
	return &SpeechController{service: service}
}

func (sc *SpeechController) Synthesize(c *gin.Context) {
	var req models.SpeechRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, http.StatusBadRequest, "invalid request body")
		return
	}

	audio, contentType, err := sc.service.Synthesize(c.Request.Context(), req.Provider, req.Text, req.Voice)
	if err != nil {
		status := http.StatusInternalServerError
		if errors.Is(err, tts.ErrUnknownProvider) {
			status = http.StatusBadRequest
		}
		response.Fail(c, status, err.Error())
		return
	}

	c.Data(http.StatusOK, contentType, audio)
}

// Deliberately not behind clerkAuth, and takes no input: only ever serves
// audio for the one fixed NotAuthenticatedNotice string, cached after first synthesis.
func (sc *SpeechController) UnauthenticatedNotice(c *gin.Context) {
	sc.notAuthMu.Lock()
	audio, contentType := sc.notAuthAudio, sc.notAuthType
	sc.notAuthMu.Unlock()

	if audio == nil {
		var err error
		audio, contentType, err = sc.service.Synthesize(c.Request.Context(), "", NotAuthenticatedNotice, "")
		if err != nil {
			response.Fail(c, http.StatusInternalServerError, "could not synthesize notice")
			return
		}
		sc.notAuthMu.Lock()
		sc.notAuthAudio, sc.notAuthType = audio, contentType
		sc.notAuthMu.Unlock()
	}

	c.Data(http.StatusOK, contentType, audio)
}
