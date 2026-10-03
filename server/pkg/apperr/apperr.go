package apperr

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"
	"strings"
)

type Reason string

const (
	ReasonUnauthorized        Reason = "unauthorized"
	ReasonInvalidRequest      Reason = "invalid_request"
	ReasonNotFound            Reason = "not_found"
	ReasonConflict            Reason = "conflict"
	ReasonTooLarge            Reason = "too_large"
	ReasonOutOfCredits        Reason = "out_of_credits"
	ReasonRateLimited         Reason = "rate_limited"
	ReasonUpstreamAuth        Reason = "upstream_auth"
	ReasonBusy                Reason = "busy"
	ReasonTimeout             Reason = "timeout"
	ReasonUpstreamUnavailable Reason = "upstream_unavailable"
	ReasonCancelled           Reason = "cancelled"
	ReasonInternal            Reason = "internal"
)

var (
	ErrBusy           = errors.New("busy")
	ErrInvalidRequest = errors.New("invalid request")
	ErrUnavailable    = errors.New("unavailable")
)

const (
	ProviderElevenLabs = "elevenlabs"
	ProviderAnthropic  = "anthropic"
	ProviderOpenRouter = "openrouter"
)

type UpstreamError struct {
	Provider string
	Status   int
	Body     string
	Err      error
}

func (e *UpstreamError) Error() string {
	if e.Err != nil {
		return fmt.Sprintf("%s: %v", e.Provider, e.Err)
	}
	return fmt.Sprintf("%s request failed with %d: %s", e.Provider, e.Status, e.Body)
}

func (e *UpstreamError) Unwrap() error { return e.Err }

func Upstream(provider string, status int, body string) error {
	return &UpstreamError{Provider: provider, Status: status, Body: body}
}

func Transport(provider string, err error) error {
	return &UpstreamError{Provider: provider, Err: err}
}

type Info struct {
	Reason    Reason `json:"reason"`
	Provider  string `json:"provider,omitempty"`
	Retryable bool   `json:"retryable"`
	Detail    string `json:"detail,omitempty"`
}

type Error struct {
	Info
	Status  int
	Message string
}

func Classify(err error) *Error {
	var upstream *UpstreamError
	switch {
	case errors.As(err, &upstream):
		return classifyUpstream(upstream)
	case errors.Is(err, context.Canceled):
		return build(ReasonCancelled, "", "request cancelled")
	case errors.Is(err, context.DeadlineExceeded):
		return build(ReasonTimeout, "", "deadline exceeded")
	case errors.Is(err, ErrBusy):
		return build(ReasonBusy, "", err.Error())
	case errors.Is(err, ErrInvalidRequest):
		return build(ReasonInvalidRequest, "", err.Error())
	case errors.Is(err, ErrUnavailable):
		return build(ReasonUpstreamUnavailable, "", err.Error())
	}
	return build(ReasonInternal, "", "")
}

func FromStatus(status int, detail string) *Error {
	return build(reasonForStatus(status), "", detail)
}

func classifyUpstream(e *UpstreamError) *Error {
	if e.Err != nil {
		var netErr net.Error
		switch {
		case errors.Is(e.Err, context.Canceled):
			return build(ReasonCancelled, e.Provider, "request cancelled")
		case errors.Is(e.Err, context.DeadlineExceeded), errors.As(e.Err, &netErr) && netErr.Timeout():
			return build(ReasonTimeout, e.Provider, e.Provider+" timed out")
		}
		return build(ReasonUpstreamUnavailable, e.Provider, e.Provider+" unreachable")
	}

	body := strings.ToLower(e.Body)
	detail := fmt.Sprintf("%s returned %d", e.Provider, e.Status)
	if code := upstreamCode(body); code != "" {
		detail += " (" + code + ")"
	}

	switch {
	case e.Status == http.StatusPaymentRequired,
		strings.Contains(body, "quota_exceeded"),
		strings.Contains(body, "credit balance"),
		strings.Contains(body, "insufficient credits"),
		strings.Contains(body, "more credits"):
		return build(ReasonOutOfCredits, e.Provider, detail)
	case e.Status == http.StatusUnauthorized, e.Status == http.StatusForbidden:
		return build(ReasonUpstreamAuth, e.Provider, detail)
	case e.Status == http.StatusTooManyRequests:
		return build(ReasonRateLimited, e.Provider, detail)
	case e.Status == 529, strings.Contains(body, "overloaded"):
		return build(ReasonBusy, e.Provider, detail)
	case e.Status == http.StatusRequestTimeout, e.Status == http.StatusGatewayTimeout:
		return build(ReasonTimeout, e.Provider, detail)
	case e.Status >= 500:
		return build(ReasonUpstreamUnavailable, e.Provider, detail)
	}
	return build(ReasonInternal, e.Provider, detail)
}

func upstreamCode(body string) string {
	for _, code := range []string{"quota_exceeded", "rate_limit_error", "overloaded_error", "authentication_error", "permission_error", "invalid_api_key"} {
		if strings.Contains(body, code) {
			return code
		}
	}
	return ""
}

func reasonForStatus(status int) Reason {
	switch status {
	case http.StatusUnauthorized:
		return ReasonUnauthorized
	case http.StatusNotFound:
		return ReasonNotFound
	case http.StatusConflict:
		return ReasonConflict
	case http.StatusRequestEntityTooLarge:
		return ReasonTooLarge
	case http.StatusTooManyRequests:
		return ReasonBusy
	case http.StatusServiceUnavailable:
		return ReasonUpstreamUnavailable
	}
	if status >= 400 && status < 500 {
		return ReasonInvalidRequest
	}
	return ReasonInternal
}

func build(reason Reason, provider, detail string) *Error {
	return &Error{
		Info: Info{
			Reason:    reason,
			Provider:  provider,
			Retryable: retryable(reason),
			Detail:    detail,
		},
		Status:  statusFor(reason),
		Message: messageFor(reason, provider),
	}
}

func retryable(reason Reason) bool {
	switch reason {
	case ReasonRateLimited, ReasonBusy, ReasonTimeout, ReasonUpstreamUnavailable, ReasonInternal:
		return true
	}
	return false
}

func statusFor(reason Reason) int {
	switch reason {
	case ReasonUnauthorized:
		return http.StatusUnauthorized
	case ReasonInvalidRequest:
		return http.StatusBadRequest
	case ReasonNotFound:
		return http.StatusNotFound
	case ReasonConflict:
		return http.StatusConflict
	case ReasonTooLarge:
		return http.StatusRequestEntityTooLarge
	case ReasonRateLimited, ReasonBusy:
		return http.StatusTooManyRequests
	case ReasonTimeout:
		return http.StatusGatewayTimeout
	case ReasonOutOfCredits, ReasonUpstreamAuth, ReasonUpstreamUnavailable:
		return http.StatusServiceUnavailable
	case ReasonCancelled:
		return 499
	}
	return http.StatusInternalServerError
}

func serviceName(provider string) (name, blocked string) {
	switch provider {
	case ProviderElevenLabs:
		return "My voice service", "listen or talk"
	case ProviderAnthropic:
		return "My thinking service", "think that through"
	case ProviderOpenRouter:
		return "The service I use to work through pages", "work on the page"
	}
	return "One of my services", "do that"
}

const lostVoiceLine = "I've lost my voice for now. Too much chatting, probably. Try me again in a bit?"

func Message(reason Reason) string {
	return messageFor(reason, "")
}

func messageFor(reason Reason, provider string) string {
	if provider == ProviderElevenLabs {
		switch reason {
		case ReasonOutOfCredits, ReasonUpstreamAuth, ReasonRateLimited, ReasonUpstreamUnavailable:
			return lostVoiceLine
		}
	}
	service, blocked := serviceName(provider)
	switch reason {
	case ReasonUnauthorized:
		return "You're signed out. Sign in to keep using Bui."
	case ReasonInvalidRequest:
		return "I couldn't make sense of that request. Mind trying again?"
	case ReasonNotFound:
		return "I couldn't find what I was looking for."
	case ReasonConflict:
		return "That isn't ready yet. Give it a moment."
	case ReasonTooLarge:
		return "That's too big for me to handle in one go."
	case ReasonOutOfCredits:
		return service + " has run out of credits, so I can't " + blocked + " right now."
	case ReasonUpstreamAuth:
		return service + " isn't accepting my key, so I can't " + blocked + " right now."
	case ReasonRateLimited:
		return service + " is getting too many requests. Give it a moment and try again."
	case ReasonBusy:
		return "I'm a little swamped right now. Give me a second and try again."
	case ReasonTimeout:
		return service + " took too long to respond. Mind trying again?"
	case ReasonUpstreamUnavailable:
		return service + " is down at the moment. Try again in a bit."
	case ReasonCancelled:
		return "That request was cancelled."
	}
	return "Something went wrong on my side. Mind trying that again?"
}
