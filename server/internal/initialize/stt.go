package initialize

import (
	"os"

	"server-bui/global"
	"server-bui/internal/service/stt"
)

func STTProviders() map[string]stt.Provider {
	enabled := os.Getenv("USE_ELEVENLABS") == "true"

	return map[string]stt.Provider{
		"elevenlabs": stt.NewElevenLabsSTTProvider(os.Getenv("ELEVENLABS_API_KEY"), enabled, global.Config.STT.ElevenLabs),
	}
}
