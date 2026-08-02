package initialize

import (
	"os"

	"server-bui/global"
	"server-bui/internal/service/tts"
)

func TTSService() *tts.Service {
	providers := map[string]tts.Provider{
		"kokoro":     tts.NewKokoroProvider(global.Config.Kokoro),
		"elevenlabs": tts.NewElevenLabsProvider(os.Getenv("ELEVENLABS_API_KEY"), global.Config.ElevenLabs),
	}

	defaultProvider := "kokoro"
	if os.Getenv("USE_ELEVENLABS") == "true" {
		defaultProvider = "elevenlabs"
	}

	return tts.NewService(providers, defaultProvider)
}
