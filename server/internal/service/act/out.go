package act

import (
	"context"
	"sync"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/pkg/apperr"
	"server-bui/pkg/slots"
)

type Emitter interface {
	Emit(event models.ActEventName, payload any)
}

type Speaker interface {
	SynthesizeBase64(ctx context.Context, text string) (mime, b64 string, ttsMs int64, err error)
}

type serialOut struct {
	mu  sync.Mutex
	out Emitter
}

func (s *serialOut) Emit(event models.ActEventName, payload any) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.out.Emit(event, payload)
}

type voice struct {
	ctx     context.Context
	speaker Speaker
	slots   chan struct{}
	out     *serialOut
	wg      sync.WaitGroup
}

func newVoice(ctx context.Context, speaker Speaker, concurrency int, out *serialOut) *voice {
	return &voice{ctx: ctx, speaker: speaker, slots: make(chan struct{}, concurrency), out: out}
}

func (v *voice) speak(index int, text string) {
	if v.speaker == nil {
		return
	}
	v.wg.Add(1)
	go func() {
		defer v.wg.Done()
		release, err := slots.Acquire(v.ctx, v.slots)
		if err != nil {
			return
		}
		defer release()
		_, b64, ttsMs, err := v.speaker.SynthesizeBase64(v.ctx, text)
		global.Logger.Info("act tts", "index", index, "ttsMs", ttsMs)
		if err != nil {
			v.failed(err)
			return
		}
		v.out.Emit(models.ActEventNameAudio, models.ActAudio{Index: index, B64: b64})
	}()
}

func (v *voice) failed(err error) {
	if v.ctx.Err() != nil {
		return
	}
	global.Logger.Warn("act tts failed", "error", err.Error())
	v.out.Emit(models.ActEventNameError, models.ActError{Stage: models.ErrorStageTTS, Message: classified(err)})
}

func (v *voice) wait() {
	v.wg.Wait()
}

func classified(err error) string {
	return apperr.Classify(err).Message
}
