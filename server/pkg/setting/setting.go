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
	FillerDelaySeconds    int `yaml:"fillerDelaySeconds"`
	LargeContextWarnBytes int `yaml:"largeContextWarnBytes"`
	JourneyBudgetChars    int `yaml:"journeyBudgetChars"`
}

type AcknowledgmentSettings struct {
	MaxTokens      int `yaml:"maxTokens"`
	HoldMs         int `yaml:"holdMs"`
	TimeoutSeconds int `yaml:"timeoutSeconds"`
	MaxConcurrent  int `yaml:"maxConcurrent"`
}

type JevSettings struct {
	Model          string `yaml:"model"`
	Trace          bool   `yaml:"-"`
	TimeoutSeconds int    `yaml:"timeoutSeconds"`
	MaxConcurrent  int    `yaml:"maxConcurrent"`
}

type NavigatorSettings struct {
	AnthropicSettings `yaml:",inline"`
	Mode              string `yaml:"mode"`
}

const (
	NavigatorOff    = "off"
	NavigatorAlways = "always"
)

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

type LoggingSettings struct {
	Dir         string `yaml:"dir"`
	UserContent bool   `yaml:"-"`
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
	App            AppSettings            `yaml:"-"`
	Server         ServerSettings         `yaml:"server"`
	Anthropic      AnthropicSettings      `yaml:"anthropic"`
	ElevenLabs     ElevenLabsSettings     `yaml:"elevenlabs"`
	STT            STTSettings            `yaml:"stt"`
	DB             DBSettings             `yaml:"db"`
	Turn           TurnSettings           `yaml:"turn"`
	Acknowledgment AcknowledgmentSettings `yaml:"acknowledgment"`
	Jev            JevSettings            `yaml:"jev"`
	Navigator      NavigatorSettings      `yaml:"navigator"`
	Annotate       AnnotateSettings       `yaml:"annotate"`
	Panel          PanelSettings          `yaml:"panel"`
	Logging        LoggingSettings        `yaml:"logging"`
	Payments       PaymentsSettings       `yaml:"payments"`
}
