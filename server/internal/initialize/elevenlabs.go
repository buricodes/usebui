package initialize

import (
	"os"

	"server-bui/global"
	"server-bui/internal/service/elevenlabs"
)

func ElevenLabs() *elevenlabs.Client {
	return elevenlabs.New(
		os.Getenv("ELEVENLABS_API_KEY"),
		os.Getenv("USE_ELEVENLABS") == "true",
		global.Config.ElevenLabs,
		global.Config.STT.ElevenLabs,
	)
}
