package controller

import (
	"context"
	"encoding/base64"
	"time"

	"github.com/gin-gonic/gin"

	"server-bui/internal/service/elevenlabs"
)

func startSSE(c *gin.Context) {
	c.Writer.Header().Set("Content-Type", "text/event-stream")
	c.Writer.Header().Set("Cache-Control", "no-cache")
	c.Writer.Header().Set("Connection", "keep-alive")
}

func emitSSE(c *gin.Context, event string, payload any) {
	c.SSEvent(event, payload)
	c.Writer.Flush()
}

func synthesizeAudio(ctx context.Context, elevenLabs *elevenlabs.Client, text string) (mime, b64 string, ttsMs int64, err error) {
	started := time.Now()
	audio, mime, err := elevenLabs.Synthesize(ctx, text)
	ttsMs = time.Since(started).Milliseconds()
	if err != nil {
		return "", "", ttsMs, err
	}
	return mime, base64.StdEncoding.EncodeToString(audio), ttsMs, nil
}
