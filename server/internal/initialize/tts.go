package initialize

import (
	"os"

	"server-bui/global"
	"server-bui/internal/service/tts"
)

func TTSProviders() map[string]tts.Provider{
	return map[string]tts.Provider{
		"elevenlabs": tts.NewElevenLabsProvider(os.Getenv("ELEVENLABS_API_KEY"), global.Config.ElevenLabs),
	}
}
