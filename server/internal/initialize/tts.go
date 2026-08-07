package initialize

import (
	"os"

	"server-bui/global"
	"server-bui/internal/service/tts"
)

func TTSService() *tts.Service {
	providers := map[string]tts.Provider{
		"elevenlabs": tts.NewElevenLabsProvider(os.Getenv("ELEVENLABS_API_KEY"), global.Config.ElevenLabs),
	}

	return tts.NewService(providers, "elevenlabs")
}
