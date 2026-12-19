package deepgram

import (
	"context"
	"encoding/json"
	"fmt"
	"net/url"
	"strings"

	"server-bui/pkg/apperr"
	"server-bui/pkg/slots"
)

const listenLanguage = "en"

type grantResponse struct {
	AccessToken string `json:"access_token"`
}

type listenResponse struct {
	Results struct {
		Channels []struct {
			Alternatives []struct {
				Transcript string `json:"transcript"`
			} `json:"alternatives"`
		} `json:"channels"`
	} `json:"results"`
}

func (r listenResponse) transcript() string {
	for _, channel := range r.Results.Channels {
		for _, alternative := range channel.Alternatives {
			return strings.TrimSpace(alternative.Transcript)
		}
	}
	return ""
}

func (c *Client) ListenModel() string { return c.listenModel }

func (c *Client) RealtimeToken(ctx context.Context) (string, error) {
	payload, err := json.Marshal(map[string]int{"ttl_seconds": c.tokenSeconds})
	if err != nil {
		return "", fmt.Errorf("deepgram: encoding grant request: %w", err)
	}
	var grant grantResponse
	status, err := c.listenCall(ctx, c.baseURL+"/v1/auth/grant", "application/json", payload, &grant)
	if err != nil {
		return "", err
	}
	if grant.AccessToken == "" {
		return "", apperr.Upstream(apperr.ProviderDeepgram, status, "grant response had no token")
	}
	return grant.AccessToken, nil
}

func (c *Client) Transcribe(ctx context.Context, audio []byte, contentType string) (string, error) {
	query := url.Values{"model": {c.listenModel}, "language": {listenLanguage}, "smart_format": {"true"}}
	var result listenResponse
	if _, err := c.listenCall(ctx, c.baseURL+"/v1/listen?"+query.Encode(), contentType, audio, &result); err != nil {
		return "", err
	}
	return result.transcript(), nil
}

func (c *Client) listenCall(ctx context.Context, url, contentType string, body []byte, into any) (int, error) {
	if c.apiKey == "" {
		return 0, ErrNoKey
	}
	release, err := slots.Acquire(ctx, c.listen.sem)
	if err != nil {
		return 0, err
	}
	defer release()

	timeoutCtx, cancel := context.WithTimeout(ctx, c.listen.timeout)
	defer cancel()

	resp, err := c.post(timeoutCtx, url, contentType, body)
	if err != nil {
		return 0, err
	}
	defer resp.Body.Close()
	if err := json.NewDecoder(resp.Body).Decode(into); err != nil {
		return resp.StatusCode, fmt.Errorf("deepgram: parsing response: %w", err)
	}
	return resp.StatusCode, nil
}
