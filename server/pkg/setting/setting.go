package setting

type ServerSettings struct {
	Port int `yaml:"port"`
}

type ClaudeSettings struct {
	Binary         string `yaml:"binary"`
	TimeoutSeconds int    `yaml:"timeoutSeconds"`
	MaxConcurrent  int    `yaml:"maxConcurrent"`
}

type AnthropicSettings struct {
	Model          string `yaml:"model"`
	FastModel      string `yaml:"fastModel"`
	Effort         string `yaml:"effort"`
	MaxTokens      int    `yaml:"maxTokens"`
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
	FillerDelaySeconds    int    `yaml:"fillerDelaySeconds"`
	DefaultAIProvider     string `yaml:"defaultAIProvider"`
	LargeContextWarnBytes int    `yaml:"largeContextWarnBytes"`
	JourneyBudgetChars    int    `yaml:"journeyBudgetChars"`
}

type AcknowledgmentSettings struct {
	MaxTokens      int `yaml:"maxTokens"`
	TimeoutSeconds int `yaml:"timeoutSeconds"`
	MaxConcurrent  int `yaml:"maxConcurrent"`
}

type JevSettings struct {
	Model          string `yaml:"model"`
	Trace          bool   `yaml:"trace"`
	TimeoutSeconds int    `yaml:"timeoutSeconds"`
	MaxConcurrent  int    `yaml:"maxConcurrent"`
}

type AnnotateSettings struct {
	Model             string `yaml:"model"`
	ExplainerModel    string `yaml:"explainerModel"`
	FrameModel        string `yaml:"frameModel"`
	Frames            bool   `yaml:"frames"`
	Freehand          bool   `yaml:"freehand"`
	ExplainerThinking bool   `yaml:"explainerThinking"`
	Effort            string `yaml:"effort"`
	DisableThinking   bool   `yaml:"disableThinking"`
	VerifyPlacement   bool   `yaml:"verifyPlacement"`
	MaxTokens         int    `yaml:"maxTokens"`
	TimeoutSeconds    int    `yaml:"timeoutSeconds"`
	MaxConcurrent     int    `yaml:"maxConcurrent"`
}

type LoggingSettings struct {
	Dir string `yaml:"dir"`
}

type Config struct {
	Server         ServerSettings         `yaml:"server"`
	Claude         ClaudeSettings         `yaml:"claude"`
	Anthropic      AnthropicSettings      `yaml:"anthropic"`
	ElevenLabs     ElevenLabsSettings     `yaml:"elevenlabs"`
	STT            STTSettings            `yaml:"stt"`
	DB             DBSettings             `yaml:"db"`
	Turn           TurnSettings           `yaml:"turn"`
	Acknowledgment AcknowledgmentSettings `yaml:"acknowledgment"`
	Jev            JevSettings            `yaml:"jev"`
	Annotate       AnnotateSettings       `yaml:"annotate"`
	Logging        LoggingSettings        `yaml:"logging"`
}
