package initialize

import (
	"os"

	"server-bui/global"
	"server-bui/internal/service/deepgram"
)

func Deepgram() *deepgram.Client {
	key := os.Getenv("DEEPGRAM_KEY")
	if key == "" {
		global.Logger.Warn("DEEPGRAM_KEY is not set: Bui can neither speak nor listen")
	}
	voice := deepgram.New(key, global.Config.Deepgram)
	global.Logger.Info("voice: deepgram", "speech", voice.SpeechModel(), "listen", voice.ListenModel())
	return voice
}
