package setting

type ServerSettings struct {
	Port int `yaml:"port"`
}

type ClaudeSettings struct {
	Binary         string `yaml:"binary"`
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

type DBSettings struct {
	MaxConns int32 `yaml:"maxConns"`
}

type TurnSettings struct {
	FillerDelaySeconds int `yaml:"fillerDelaySeconds"`
}

type LoggingSettings struct {
	Dir string `yaml:"dir"`
}

type Config struct {
	Server     ServerSettings     `yaml:"server"`
	Claude     ClaudeSettings     `yaml:"claude"`
	ElevenLabs ElevenLabsSettings `yaml:"elevenlabs"`
	STT        STTSettings        `yaml:"stt"`
	DB         DBSettings         `yaml:"db"`
	Turn       TurnSettings       `yaml:"turn"`
	Logging    LoggingSettings    `yaml:"logging"`
}
