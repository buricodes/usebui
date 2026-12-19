package controller

import (
	"fmt"
	"net/http"
	"sync"

	"github.com/gin-gonic/gin"

	"server-bui/internal/models"
	"server-bui/internal/service/speech"
	"server-bui/pkg/apperr"
	"server-bui/pkg/response"
)

var spokenNotices = map[string]string{
	"signed-out": apperr.Message(apperr.ReasonUnauthorized),
}

type noticeAudio struct {
	audio       []byte
	contentType string
}

type SpeechController struct {
	service speech.Synthesizer

	noticesMu sync.Mutex
	notices   map[string]noticeAudio
}

func NewSpeechController(service speech.Synthesizer) *SpeechController {
	return &SpeechController{service: service, notices: map[string]noticeAudio{}}
}

func (sc *SpeechController) Synthesize(c *gin.Context) {
	var req models.SpeechRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, http.StatusBadRequest, "invalid request body")
		return
	}

	if streamer, ok := sc.service.(speech.PCMStreamer); ok && req.Stream {
		streamSpeech(c, streamer, req.Text)
		return
	}

	audio, contentType, err := sc.service.Synthesize(c.Request.Context(), req.Text)
	if err != nil {
		failWith(c, "speech", err)
		return
	}

	c.Data(http.StatusOK, contentType, audio)
}

func streamSpeech(c *gin.Context, streamer speech.PCMStreamer, text string) {
	started := false
	err := streamer.StreamPCM(c.Request.Context(), text, func(pcm []byte) {
		if !started {
			started = true
			c.Header("Content-Type", fmt.Sprintf("audio/l16;rate=%d", streamer.SampleRate()))
			c.Status(http.StatusOK)
		}
		_, _ = c.Writer.Write(pcm)
		c.Writer.Flush()
	})
	if err != nil && !started {
		failWith(c, "speech", err)
	}
}

func (sc *SpeechController) Notice(c *gin.Context) {
	reason := c.Param("reason")
	text, known := spokenNotices[reason]
	if !known {
		response.Fail(c, http.StatusNotFound, "unknown notice")
		return
	}

	sc.noticesMu.Lock()
	cached, ok := sc.notices[reason]
	if !ok {
		audio, contentType, err := sc.service.Synthesize(c.Request.Context(), text)
		if err != nil {
			sc.noticesMu.Unlock()
			failWith(c, "speech-notice", err)
			return
		}
		cached = noticeAudio{audio: audio, contentType: contentType}
		sc.notices[reason] = cached
	}
	sc.noticesMu.Unlock()

	c.Data(http.StatusOK, cached.contentType, cached.audio)
}
