package setting

type ServerSettings struct {
	Port int `yaml:"port"`
}

type ClaudeSettings struct {
	Binary         string `yaml:"binary"`
	TimeoutSeconds int    `yaml:"timeoutSeconds"`
	MaxConcurrent  int    `yaml:"maxConcurrent"`
}

type OllamaSettings struct {
	BaseURL        string `yaml:"baseUrl"`
	Model          string `yaml:"model"`
	TimeoutSeconds int    `yaml:"timeoutSeconds"`
	MaxConcurrent  int    `yaml:"maxConcurrent"`
}

type KokoroSettings struct {
	BaseURL        string `yaml:"baseUrl"`
	DefaultVoice   string `yaml:"defaultVoice"`
	ResponseFormat string `yaml:"responseFormat"`
	TimeoutSeconds int    `yaml:"timeoutSeconds"`
	MaxConcurrent  int    `yaml:"maxConcurrent"`
}

type ElevenLabsSettings struct {
	DefaultVoiceID string `yaml:"defaultVoiceId"`
	ModelID        string `yaml:"modelId"`
	TimeoutSeconds int    `yaml:"timeoutSeconds"`
	MaxConcurrent  int    `yaml:"maxConcurrent"`
}

type STTElevenLabsSettings struct {
	ModelID        string `yaml:"modelId"`
	TimeoutSeconds int    `yaml:"timeoutSeconds"`
	MaxConcurrent  int    `yaml:"maxConcurrent"`
}

type STTSettings struct {
	ElevenLabs STTElevenLabsSettings `yaml:"elevenlabs"`
}

type Config struct {
	Server     ServerSettings     `yaml:"server"`
	Claude     ClaudeSettings     `yaml:"claude"`
	Ollama     OllamaSettings     `yaml:"ollama"`
	Kokoro     KokoroSettings     `yaml:"kokoro"`
	ElevenLabs ElevenLabsSettings `yaml:"elevenlabs"`
	STT        STTSettings        `yaml:"stt"`
}
