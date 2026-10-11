package apperr

type Reason string

const (
	ReasonUnauthorized        Reason = "unauthorized"
	ReasonInvalidRequest      Reason = "invalid_request"
	ReasonNotFound            Reason = "not_found"
	ReasonConflict            Reason = "conflict"
	ReasonTooLarge            Reason = "too_large"
	ReasonOutOfCredits        Reason = "out_of_credits"
	ReasonLimitReached        Reason = "limit_reached"
	ReasonRateLimited         Reason = "rate_limited"
	ReasonUpstreamAuth        Reason = "upstream_auth"
	ReasonBusy                Reason = "busy"
	ReasonTimeout             Reason = "timeout"
	ReasonUpstreamUnavailable Reason = "upstream_unavailable"
	ReasonCancelled           Reason = "cancelled"
	ReasonInternal            Reason = "internal"
)

const (
	ProviderElevenLabs = "elevenlabs"
	ProviderAnthropic  = "anthropic"
	ProviderOpenRouter = "openrouter"
)

type Info struct {
	Reason    Reason `json:"reason"`
	Provider  string `json:"provider,omitempty"`
	Retryable bool   `json:"retryable"`
	Detail    string `json:"detail,omitempty"`
}
