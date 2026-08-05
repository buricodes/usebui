package initialize

import (
	"os"

	"server-bui/global"
	"server-bui/internal/service/stt"
)

func STTService() *stt.Service {
	enabled := os.Getenv("USE_ELEVENLABS") == "true"

	providers := map[string]stt.Provider{
		"elevenlabs": stt.NewElevenLabsSTTProvider(os.Getenv("ELEVENLABS_API_KEY"), enabled, global.Config.STT.ElevenLabs),
	}

	return stt.NewService(providers, "elevenlabs")
}
