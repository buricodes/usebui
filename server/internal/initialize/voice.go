package initialize

import (
	"os"

	"server-bui/global"
	"server-bui/internal/service/speech"
	"server-bui/pkg/apperr"
)

type voice interface {
	speech.Synthesizer
	speech.Listener
}

func Voice() voice {
	if os.Getenv("VOICE_PROVIDER") == apperr.ProviderElevenLabs {
		global.Logger.Info("voice: elevenlabs")
		return ElevenLabs()
	}
	return Deepgram()
}
