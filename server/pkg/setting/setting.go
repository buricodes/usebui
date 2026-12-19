package setting

type AppSettings struct {
	Env string `yaml:"-"`
}

func (a AppSettings) IsDevelopment() bool {
	return a.Env == EnvDevelopment
}

const (
	EnvDevelopment = "development"
	EnvProduction  = "production"
)

type ServerSettings struct {
	Port int `yaml:"port"`
}

type AnthropicSettings struct {
	Model           string `yaml:"model"`
	FastModel       string `yaml:"fastModel"`
	Effort          string `yaml:"effort"`
	DisableThinking bool   `yaml:"disableThinking"`
	CacheTTL        string `yaml:"cacheTtl"`
	MaxTokens       int    `yaml:"maxTokens"`
	TimeoutSeconds  int    `yaml:"timeoutSeconds"`
	MaxConcurrent   int    `yaml:"maxConcurrent"`
}

type ElevenLabsSettings struct {
	DefaultVoiceID string `yaml:"defaultVoiceId"`
	ModelID        string `yaml:"modelId"`
	TimeoutSeconds int    `yaml:"timeoutSeconds"`
	MaxConcurrent  int    `yaml:"maxConcurrent"`
}

type DeepgramSettings struct {
	Model          string  `yaml:"model"`
	Speed          float64 `yaml:"speed"`
	Expressivity   float64 `yaml:"expressivity"`
	ListenModel    string  `yaml:"listenModel"`
	TokenSeconds   int     `yaml:"tokenSeconds"`
	TimeoutSeconds int     `yaml:"timeoutSeconds"`
	MaxConcurrent  int     `yaml:"maxConcurrent"`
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
	SaveFixtures      bool   `yaml:"-"`
}

type ActSettings struct {
	Brain           string `yaml:"brain"`
	Model           string `yaml:"model"`
	LiteModel       string `yaml:"liteModel"`
	CacheTTL        string `yaml:"cacheTtl"`
	Effort          string `yaml:"effort"`
	ClaudePath      string `yaml:"claudePath"`
	ClaudeConfigDir string `yaml:"claudeConfigDir"`
	MaxRounds       int    `yaml:"maxRounds"`
	MaxTokens       int    `yaml:"maxTokens"`
	TTSModel        string `yaml:"ttsModel"`
	TTSConcurrency  int    `yaml:"ttsConcurrency"`
	TimeoutSeconds  int    `yaml:"timeoutSeconds"`
	MaxConcurrent   int    `yaml:"maxConcurrent"`
}

const (
	ActBrainClaudeCLI = "claude-cli"
	ActBrainAPI       = "api"
)

type AgentsSettings struct {
	Model             string `yaml:"model"`
	Effort            string `yaml:"effort"`
	MaxTokens         int    `yaml:"maxTokens"`
	MaxSteps          int    `yaml:"maxSteps"`
	WallMinutes       int    `yaml:"wallMinutes"`
	WebSearches       int    `yaml:"webSearches"`
	WebFetches        int    `yaml:"webFetches"`
	WebFetchTokens    int    `yaml:"webFetchTokens"`
	AnswerWaitMinutes int    `yaml:"answerWaitMinutes"`
	MaxRunning        int    `yaml:"maxRunning"`
	TimeoutSeconds    int    `yaml:"timeoutSeconds"`

	Depths     map[string]AgentDepthSettings `yaml:"depths"`
	Researcher AgentDepthSettings            `yaml:"researcher"`
}

type AgentDepthSettings struct {
	Model       string `yaml:"model"`
	Effort      string `yaml:"effort"`
	MaxTokens   int    `yaml:"maxTokens"`
	MaxSteps    int    `yaml:"maxSteps"`
	WallMinutes int    `yaml:"wallMinutes"`
	WebSearches int    `yaml:"webSearches"`
	WebFetches  int    `yaml:"webFetches"`
	Researchers int    `yaml:"researchers"`
}

type LoggingSettings struct {
	Dir         string `yaml:"dir"`
	UserContent bool   `yaml:"-"`
	Traces      bool   `yaml:"-"`
}

type PanelSettings struct {
	AnthropicSettings `yaml:",inline"`
	WebSearches       int  `yaml:"webSearches"`
	WebFetches        int  `yaml:"webFetches"`
	WebFetchTokens    int  `yaml:"webFetchTokens"`
	SaveFixtures      bool `yaml:"-"`
}

type PlanAllowance struct {
	Questions   int `yaml:"questions"`
	PerDay      int `yaml:"perDay"`
	FullQuality int `yaml:"fullQuality"`
}

type PlanAllowances struct {
	Free PlanAllowance `yaml:"free"`
	Plus PlanAllowance `yaml:"plus"`
	Pro  PlanAllowance `yaml:"pro"`
}

type PaymentsSettings struct {
	ReturnURL string         `yaml:"returnUrl"`
	Plans     PlanAllowances `yaml:"plans"`
}

type Config struct {
	App        AppSettings        `yaml:"-"`
	Server     ServerSettings     `yaml:"server"`
	Anthropic  AnthropicSettings  `yaml:"anthropic"`
	ElevenLabs ElevenLabsSettings `yaml:"elevenlabs"`
	Deepgram   DeepgramSettings   `yaml:"deepgram"`
	STT        STTSettings        `yaml:"stt"`
	DB         DBSettings         `yaml:"db"`
	Annotate   AnnotateSettings   `yaml:"annotate"`
	Panel      PanelSettings      `yaml:"panel"`
	Act        ActSettings        `yaml:"act"`
	Agents     AgentsSettings     `yaml:"agents"`
	Logging    LoggingSettings    `yaml:"logging"`
	Payments   PaymentsSettings   `yaml:"payments"`
}
